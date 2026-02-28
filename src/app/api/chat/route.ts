import { NextRequest } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM_PROMPT, TOOLS, executeTool } from '@/agents/lead-agent';
import type { FileAttachment, ToolContext } from '@/agents/lead-agent';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_TURNS = 10;
const MODEL = 'claude-sonnet-4-6';
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      'ANTHROPIC_API_KEY is not set. Add it to .env.local to enable the AI assistant.',
    );
  }
  return new Anthropic({ apiKey });
}

function errorResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') ?? '';

  let userMessage = '';
  const files: FileAttachment[] = [];
  let history: { role: string; content: string }[] = [];

  if (contentType.includes('multipart/form-data')) {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not parse form data';
      return errorResponse(`Failed to read upload: ${msg}`, 400);
    }

    userMessage = (formData.get('message') as string) ?? '';

    // Parse conversation history
    const historyRaw = formData.get('history') as string | null;
    if (historyRaw) {
      try {
        history = JSON.parse(historyRaw);
      } catch {
        // Non-fatal — proceed without history
      }
    }

    const file = formData.get('file') as File | null;
    if (file) {
      if (file.size > MAX_FILE_SIZE) {
        return errorResponse(
          `File "${file.name}" is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum size is ${MAX_FILE_SIZE / 1024 / 1024} MB.`,
          400,
        );
      }

      try {
        const content = await file.text();
        if (!content.trim()) {
          return errorResponse(`File "${file.name}" appears to be empty.`, 400);
        }
        files.push({
          name: file.name,
          content,
          mimeType: file.type || 'text/plain',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown read error';
        return errorResponse(`Failed to read file "${file.name}": ${msg}`, 400);
      }
    }
  } else {
    try {
      const body = await req.json();
      userMessage = body.message ?? '';
      history = Array.isArray(body.history) ? body.history : [];
    } catch {
      return errorResponse('Invalid request body.', 400);
    }
  }

  // Build the user message — include file content so Claude can see it
  let userContent = userMessage || '';
  if (files.length > 0) {
    const fileBlock = files
      .map(
        (f) =>
          `<file name="${f.name}" type="${f.mimeType}">\n${f.content}\n</file>`,
      )
      .join('\n\n');
    userContent = userContent
      ? `${userContent}\n\n${fileBlock}`
      : `Please extract leads from this file:\n\n${fileBlock}`;
  }

  if (!userContent.trim()) {
    return errorResponse(
      "I didn't receive a message or file. Please type a message or upload a CSV file.",
      400,
    );
  }

  // --- Streaming agentic loop ---

  const stream = new ReadableStream({
    async start(controller) {
      const encode = (text: string) =>
        controller.enqueue(new TextEncoder().encode(text));

      let client: Anthropic;
      try {
        client = getClient();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Configuration error';
        encode(msg);
        controller.close();
        return;
      }

      const ctx: ToolContext = { files, savedLeads: [] };

      // Build full message history: previous conversation + current message
      const messages: Anthropic.MessageParam[] = [];

      // Add conversation history (text-only, no tool calls)
      for (const msg of history) {
        if (msg.role === 'user' || msg.role === 'assistant') {
          if (msg.content && msg.content.trim()) {
            messages.push({
              role: msg.role as 'user' | 'assistant',
              content: msg.content,
            });
          }
        }
      }

      // Ensure conversation alternates correctly — deduplicate consecutive same-role messages
      const cleaned: Anthropic.MessageParam[] = [];
      for (const msg of messages) {
        const last = cleaned[cleaned.length - 1];
        if (last && last.role === msg.role) {
          // Merge consecutive same-role messages
          last.content = `${last.content}\n\n${msg.content}`;
        } else {
          cleaned.push({ ...msg });
        }
      }

      // Add current user message
      const lastCleaned = cleaned[cleaned.length - 1];
      if (lastCleaned && lastCleaned.role === 'user') {
        // Merge into existing last user message
        lastCleaned.content = `${lastCleaned.content}\n\n${userContent}`;
      } else {
        cleaned.push({ role: 'user', content: userContent });
      }

      try {
        for (let turn = 0; turn < MAX_TURNS; turn++) {
          const response = await client.messages.create({
            model: MODEL,
            max_tokens: 4096,
            system: SYSTEM_PROMPT,
            tools: TOOLS,
            messages: cleaned,
            stream: true,
          });

          const contentBlocks: Anthropic.ContentBlock[] = [];
          let currentBlock: Partial<Anthropic.ContentBlock> | null = null;
          let stopReason: string | null = null;

          for await (const event of response) {
            switch (event.type) {
              case 'content_block_start':
                currentBlock = event.content_block;
                break;

              case 'content_block_delta':
                if (event.delta.type === 'text_delta') {
                  encode(event.delta.text);
                  if (currentBlock && 'text' in currentBlock) {
                    (currentBlock as { text: string }).text += event.delta.text;
                  }
                } else if (event.delta.type === 'input_json_delta') {
                  if (currentBlock && 'input' in currentBlock) {
                    const block = currentBlock as { input: string; _rawJson?: string };
                    block._rawJson = (block._rawJson ?? '') + event.delta.partial_json;
                  }
                }
                break;

              case 'content_block_stop':
                if (currentBlock) {
                  if (currentBlock.type === 'tool_use') {
                    const block = currentBlock as Anthropic.ToolUseBlock & { _rawJson?: string };
                    if (block._rawJson) {
                      try {
                        block.input = JSON.parse(block._rawJson);
                      } catch {
                        block.input = {};
                      }
                      delete block._rawJson;
                    }
                  }
                  contentBlocks.push(currentBlock as Anthropic.ContentBlock);
                  currentBlock = null;
                }
                break;

              case 'message_delta':
                stopReason = event.delta.stop_reason;
                break;
            }
          }

          // Add assistant response to conversation
          cleaned.push({ role: 'assistant', content: contentBlocks });

          if (stopReason !== 'tool_use') break;

          // Execute tool calls
          const toolResults: Anthropic.ToolResultBlockParam[] = [];
          for (const block of contentBlocks) {
            if (block.type === 'tool_use') {
              const result = executeTool(
                block.name,
                block.input as Record<string, unknown>,
                ctx,
              );
              toolResults.push({
                type: 'tool_result',
                tool_use_id: block.id,
                content: result,
              });
            }
          }

          if (toolResults.length > 0) {
            cleaned.push({ role: 'user', content: toolResults });
          }
        }

        // Emit leads data for client persistence
        if (ctx.savedLeads.length > 0) {
          const leadsJson = JSON.stringify({
            type: 'leads',
            data: ctx.savedLeads,
          });
          encode(`\n__LEADS_DATA__${leadsJson}__END_LEADS_DATA__`);
        }
      } catch (err) {
        let msg = err instanceof Error ? err.message : 'Unknown error';

        if (msg.includes('401') || msg.includes('authentication')) {
          msg = 'API key is invalid or expired. Check your ANTHROPIC_API_KEY in .env.local.';
        } else if (msg.includes('429') || msg.includes('rate')) {
          msg = 'Rate limit reached. Please wait a moment and try again.';
        } else if (msg.includes('Could not process') || msg.includes('too large')) {
          msg = `The file may be too large for processing. Try a smaller file or split it into parts.\n\nOriginal error: ${msg}`;
        }

        encode(`\n\nSorry, I encountered an error: ${msg}`);
      }

      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
      'Cache-Control': 'no-cache',
    },
  });
}
