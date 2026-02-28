import type { Lead, CreateLeadInput, UpdateLeadInput } from '@/types/lead';
import { emitLeadsChanged } from '@/lib/lead-events';

const STORAGE_KEY = 'b2b_leads';

function generateId(): string {
  return `lead_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function now(): string {
  return new Date().toISOString();
}

function readAll(): Lead[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Lead[]) : [];
  } catch {
    return [];
  }
}

function writeAll(leads: Lead[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
}

export function getLeads(): Lead[] {
  return readAll();
}

export function getLead(id: string): Lead | undefined {
  return readAll().find((l) => l.id === id);
}

export function createLead(input: CreateLeadInput): Lead {
  const lead: Lead = {
    ...input,
    id: generateId(),
    createdAt: now(),
    updatedAt: now(),
  };
  const leads = readAll();
  leads.push(lead);
  writeAll(leads);
  emitLeadsChanged();
  return lead;
}

export function updateLead(id: string, input: UpdateLeadInput): Lead | undefined {
  const leads = readAll();
  const index = leads.findIndex((l) => l.id === id);
  if (index === -1) return undefined;
  const updated: Lead = { ...leads[index], ...input, updatedAt: now() };
  leads[index] = updated;
  writeAll(leads);
  emitLeadsChanged();
  return updated;
}

export function deleteLead(id: string): boolean {
  const leads = readAll();
  const filtered = leads.filter((l) => l.id !== id);
  if (filtered.length === leads.length) return false;
  writeAll(filtered);
  emitLeadsChanged();
  return true;
}

export function deleteLeads(ids: string[]): number {
  if (ids.length === 0) return 0;
  const idSet = new Set(ids);
  const leads = readAll();
  const filtered = leads.filter((l) => !idSet.has(l.id));
  const removed = leads.length - filtered.length;
  if (removed === 0) return 0;
  writeAll(filtered);
  emitLeadsChanged();
  return removed;
}
