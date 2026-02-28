'use client';

import { useCallback, useEffect, useState } from 'react';
import ChatMessages from '@/components/chat/ChatMessages';
import ChatInput from '@/components/chat/ChatInput';
import { loadChat, saveChat, clearChat, type ChatMessage } from '@/lib/chat-storage';
import { createLead } from '@/lib/storage';
import { initEnrichmentProviders } from '@/lib/enrichment-providers';
import { enqueueEnrichmentForLeads, processQueue } from '@/lib/enrichment-queue';
import type { Lead } from '@/types/lead';

// Re-export Message type for ChatMessages compatibility
export type { ChatMessage as Message } from '@/lib/chat-storage';

let msgCounter = 0;
function nextId(): string {
  return `msg-${Date.now()}-${++msgCounter}`;
}

const LEADS_DATA_RE = /__LEADS_DATA__([\s\S]*?)__END_LEADS_DATA__/;

/** Trim conversation history to fit in context — keep last N messages. */
const MAX_HISTORY_MESSAGES = 30;

function trimHistory(messages: ChatMessage[]): { role: string; content: string }[] {
  const recent = messages.slice(-MAX_HISTORY_MESSAGES);
  return recent.map((m) => ({ role: m.role, content: m.content }));
}

export default function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Load persisted chat on mount
  useEffect(() => {
    const saved = loadChat();
    if (saved.length > 0) {
      setMessages(saved);
    }
    setLoaded(true);
  }, []);

  // Persist whenever messages change (skip initial empty state)
  useEffect(() => {
    if (!loaded) return;
    saveChat(messages);
  }, [messages, loaded]);

  const appendChunk = useCallback((id: string, chunk: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, content: m.content + chunk } : m)),
    );
  }, []);

  const handleSend = useCallback(
    async (text: string, file: File | null) => {
      if (!text && !file) return;

      const userContent = file
        ? text
          ? `${text} [${file.name}]`
          : `Uploading file: ${file.name}`
        : text;

      const userMsg: ChatMessage = {
        id: nextId(),
        role: 'user',
        content: userContent,
        timestamp: new Date().toISOString(),
      };
      const assistantId = nextId();
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        timestamp: new Date().toISOString(),
      };

      // Get current messages for history BEFORE adding the new ones
      const currentMessages = [...messages, userMsg];

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setIsStreaming(true);

      try {
        const body = new FormData();
        if (text) body.append('message', text);
        if (file) body.append('file', file);

        // Send conversation history for server-side context
        const history = trimHistory(currentMessages.slice(0, -1)); // exclude current msg (sent separately)
        body.append('history', JSON.stringify(history));

        const res = await fetch('/api/chat', { method: 'POST', body });

        if (!res.ok) {
          // Try to get a useful error message from the response body
          let errorDetail = '';
          try {
            const errorBody = await res.text();
            errorDetail = errorBody.slice(0, 500);
          } catch {
            errorDetail = `HTTP ${res.status}`;
          }
          throw new Error(errorDetail || `Server error (${res.status})`);
        }

        if (!res.body) {
          throw new Error('No response body received from server.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullContent = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          fullContent += chunk;
          appendChunk(assistantId, chunk);
        }

        // Extract and persist leads if the response contained structured data
        const match = LEADS_DATA_RE.exec(fullContent);
        if (match) {
          const cleanContent = fullContent.replace(LEADS_DATA_RE, '').trimEnd();
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: cleanContent } : m)),
          );

          try {
            const payload = JSON.parse(match[1]) as { type: string; data: Lead[] };
            if (payload.type === 'leads' && Array.isArray(payload.data)) {
              const newLeadIds: string[] = [];
              for (const lead of payload.data) {
                const { id: _id, createdAt: _ca, updatedAt: _ua, ...input } = lead;
                const created = createLead(input);
                newLeadIds.push(created.id);
              }
              if (newLeadIds.length > 0) {
                initEnrichmentProviders();
                enqueueEnrichmentForLeads(newLeadIds);
                processQueue().catch(() => {});
              }
            }
          } catch {
            // Non-fatal: structured data parse error
          }
        }
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Unknown error';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: `Something went wrong:\n\n${errorMsg}` }
              : m,
          ),
        );
      } finally {
        setIsStreaming(false);
      }
    },
    [appendChunk, messages],
  );

  function handleNewChat() {
    clearChat();
    setMessages([]);
  }

  return (
    <div className="flex h-screen flex-col bg-white dark:bg-zinc-950">
      <header className="flex shrink-0 items-center gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white text-sm font-bold">
          AI
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Lead Assistant</p>
          <p className="text-xs text-zinc-500">Upload files to extract and manage leads</p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={handleNewChat}
            disabled={isStreaming}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 transition-colors disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            New chat
          </button>
        )}
      </header>

      <ChatMessages messages={messages} isStreaming={isStreaming} />

      <ChatInput onSend={handleSend} disabled={isStreaming} />
    </div>
  );
}
