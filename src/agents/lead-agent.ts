import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { extractLeadsFromFile } from './lead-extractor';
import type { Lead } from '@/types/lead';

// ---------------------------------------------------------------------------
// System prompt
// ---------------------------------------------------------------------------

export const SYSTEM_PROMPT = `You are a B2B lead management assistant for field sales teams. You help sales reps extract, organize, and manage their lead contacts.

## What you can do
- **Extract leads from files** — When a user uploads a CSV file, use the parse_file tool to extract structured lead records. Then use save_leads to persist them.
- **Answer questions** — Help with lead management, sales workflows, and using the app (leads list, map view, route optimization).
- **Manage leads** — Provide advice on lead qualification, prioritization, and follow-up strategies.

## Workflow for file uploads
1. When file content is provided, call parse_file to extract leads from it.
2. Review the extraction result. Summarize what you found — number of leads, detected columns, any parsing notes.
3. Call save_leads with the extracted lead data to persist them.
4. Give a brief preview of the first few leads (name, company, contact info).
5. Mention that the leads are now visible in the Leads section and will be enriched automatically (contact research + geocoding).

## Style
- Be concise and professional.
- Use markdown formatting (bold, bullets) for readability.
- When previewing leads, show at most 3–5 records with bullet points.
- Don't repeat back raw file data.`;

// ---------------------------------------------------------------------------
// Tool definitions (Anthropic API format)
// ---------------------------------------------------------------------------

const LeadSchema = z.object({
  firstName: z.string().describe('First name'),
  lastName: z.string().describe('Last name'),
  company: z.string().describe('Company name'),
  email: z.string().describe('Email address'),
  phone: z.string().describe('Phone number'),
  address: z.string().describe('Street address'),
  city: z.string().describe('City'),
  state: z.string().describe('State abbreviation'),
  zip: z.string().describe('ZIP code'),
  notes: z.string().describe('Notes about this lead'),
});

export const TOOLS: Anthropic.Tool[] = [
  {
    name: 'parse_file',
    description:
      'Parse an uploaded file (CSV) and extract structured lead records. Returns extracted leads and a summary of the parsing. Always call this when the user uploads a file.',
    input_schema: {
      type: 'object' as const,
      properties: {
        file_index: {
          type: 'number',
          description: 'Index of the file to parse (0-based). Use 0 for the first/only file.',
        },
      },
      required: ['file_index'],
    },
  },
  {
    name: 'save_leads',
    description:
      'Save extracted lead records so they appear in the Leads section. Call this after parse_file to persist the extracted leads. Pass the leads array from the parse_file result.',
    input_schema: {
      type: 'object' as const,
      properties: {
        leads: {
          type: 'array',
          description: 'Array of lead records to save',
          items: {
            type: 'object',
            properties: {
              firstName: { type: 'string' },
              lastName: { type: 'string' },
              company: { type: 'string' },
              email: { type: 'string' },
              phone: { type: 'string' },
              address: { type: 'string' },
              city: { type: 'string' },
              state: { type: 'string' },
              zip: { type: 'string' },
              notes: { type: 'string' },
            },
            required: ['firstName', 'lastName'],
          },
        },
      },
      required: ['leads'],
    },
  },
];

// Keep zod schema exported for potential future validation
export { LeadSchema };

// ---------------------------------------------------------------------------
// Tool execution
// ---------------------------------------------------------------------------

export interface FileAttachment {
  name: string;
  content: string;
  mimeType: string;
}

export interface ToolContext {
  files: FileAttachment[];
  savedLeads: Lead[];
}

export function executeTool(
  toolName: string,
  toolInput: Record<string, unknown>,
  ctx: ToolContext,
): string {
  switch (toolName) {
    case 'parse_file': {
      const idx = (toolInput.file_index as number) ?? 0;
      const file = ctx.files[idx];
      if (!file) {
        return JSON.stringify({ error: `No file at index ${idx}. ${ctx.files.length} file(s) available.` });
      }
      const { leads, summary } = extractLeadsFromFile(file.content, file.name, file.mimeType);
      return JSON.stringify({ summary, lead_count: leads.length, leads });
    }

    case 'save_leads': {
      const inputLeads = toolInput.leads as Record<string, string>[];
      if (!Array.isArray(inputLeads) || inputLeads.length === 0) {
        return JSON.stringify({ error: 'No leads provided.' });
      }

      // Convert to Lead-shaped objects for the client to persist
      const leadsToSave: Lead[] = inputLeads.map((l, i) => ({
        id: `pending_${Date.now()}_${i}`,
        firstName: l.firstName ?? '',
        lastName: l.lastName ?? '',
        company: l.company ?? '',
        email: l.email ?? '',
        phone: l.phone ?? '',
        address: l.address ?? '',
        city: l.city ?? '',
        state: l.state ?? '',
        zip: l.zip ?? '',
        lat: null,
        lng: null,
        status: 'new' as const,
        score: 50,
        sourceFile: ctx.files[0]?.name ?? 'chat-upload',
        notes: l.notes ?? '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }));

      ctx.savedLeads.push(...leadsToSave);

      return JSON.stringify({
        saved: leadsToSave.length,
        message: `${leadsToSave.length} leads saved. They will appear in the Leads section and be enriched automatically (contact research + geocoding).`,
      });
    }

    default:
      return JSON.stringify({ error: `Unknown tool: ${toolName}` });
  }
}
