'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { getLeads } from '@/lib/storage';
import { seedLeadsIfEmpty } from '@/lib/seed-data';
import { LEADS_CHANGED_EVENT } from '@/lib/lead-events';
import type { Lead } from '@/types/lead';

// Seed once per session
let seeded = false;
function ensureSeeded() {
  if (seeded) return;
  seeded = true;
  seedLeadsIfEmpty();
}

// Snapshot cache — only re-reads from storage when leads change
let cachedLeads: Lead[] | null = null;

function getSnapshot(): Lead[] {
  if (cachedLeads === null) {
    ensureSeeded();
    cachedLeads = getLeads();
  }
  return cachedLeads;
}

const EMPTY: Lead[] = [];
function getServerSnapshot(): Lead[] {
  return EMPTY;
}

function invalidateCache() {
  cachedLeads = null;
}

// Invalidate on every change event
if (typeof window !== 'undefined') {
  window.addEventListener(LEADS_CHANGED_EVENT, invalidateCache);
}

export function useLeads(): Lead[] {
  const subscribe = useCallback((onStoreChange: () => void) => {
    window.addEventListener(LEADS_CHANGED_EVENT, onStoreChange);
    return () => window.removeEventListener(LEADS_CHANGED_EVENT, onStoreChange);
  }, []);

  const leads = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Ensure seed runs on first client render
  useEffect(() => {
    ensureSeeded();
  }, []);

  return leads;
}
