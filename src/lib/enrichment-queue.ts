import type { EnrichmentTask, EnrichmentProvider, EnrichmentType, ProviderResults } from '@/types/enrichment';
import type { Lead } from '@/types/lead';
import { getLead, getLeads, updateLead } from '@/lib/storage';

const QUEUE_KEY = 'b2b_enrichment_queue';
const RATE_LIMIT_MS = 1100; // Nominatim: max 1 req/sec
const MAX_PARALLEL = 3;

// --- Provider registry ---

const providers = new Map<EnrichmentType, EnrichmentProvider>();

export function registerProvider(provider: EnrichmentProvider): void {
  providers.set(provider.type, provider);
}

// --- Queue persistence ---

function readQueue(): EnrichmentTask[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as EnrichmentTask[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(tasks: EnrichmentTask[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(QUEUE_KEY, JSON.stringify(tasks));
}

function generateTaskId(): string {
  return `enr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

// --- Helpers ---

/** Check if all enrichment tasks for a lead are finished (complete, failed, or skipped). */
function resolveLeadStatus(leadId: string): 'pending' | 'enriching' | 'complete' | 'failed' {
  const queue = readQueue();
  const tasks = queue.filter((t) => t.leadId === leadId);
  if (tasks.length === 0) return 'complete';

  const pending = tasks.some((t) => t.status === 'pending');
  const processing = tasks.some((t) => t.status === 'processing');
  if (pending || processing) return 'enriching';

  const terminal = (s: string) => s === 'complete' || s === 'failed' || s === 'skipped';
  const allDone = tasks.every((t) => terminal(t.status));
  if (!allDone) return 'enriching';

  // If synthesis completed, the enrichment is successful — failed data providers
  // just mean less data was gathered, not that enrichment failed overall
  const synthesisTask = tasks.find((t) => t.type === 'synthesis');
  if (synthesisTask?.status === 'complete') return 'complete';

  // If there's no synthesis task, check if geocode at least succeeded
  const geocodeTask = tasks.find((t) => t.type === 'geocode');
  if (geocodeTask?.status === 'complete') {
    const nonGeocodeTasks = tasks.filter((t) => t.type !== 'geocode');
    if (nonGeocodeTasks.length === 0) return 'complete';
  }

  // Only show failed if the synthesis or all key tasks failed
  const anyFailed = tasks.some((t) => t.status === 'failed');
  if (anyFailed) return 'failed';

  return 'complete';
}

/** Check if a task's dependencies are all satisfied (complete or skipped). */
function depsReady(task: EnrichmentTask, queue: EnrichmentTask[]): boolean {
  if (!task.dependsOn || task.dependsOn.length === 0) return true;
  return task.dependsOn.every((depId) => {
    const dep = queue.find((t) => t.id === depId);
    return dep && (dep.status === 'complete' || dep.status === 'skipped' || dep.status === 'failed');
  });
}

/** Gather all completed provider results for a lead from the queue. */
export function gatherProviderResults(leadId: string): ProviderResults {
  const queue = readQueue();
  const results: ProviderResults = {};

  for (const task of queue) {
    if (task.leadId !== leadId || task.status !== 'complete' || !task.result) continue;

    if (task.type === 'geocode' && task.result.lat != null && task.result.lng != null) {
      results.geocode = { lat: task.result.lat, lng: task.result.lng };
    }
    // Provider-specific results are stored in task.result.__providerData
    const pd = (task.result as Record<string, unknown>).__providerData;
    if (pd) {
      if (task.type === 'google-places') results.googlePlaces = pd as ProviderResults['googlePlaces'];
      if (task.type === 'web-search') results.webSearch = pd as ProviderResults['webSearch'];
      if (task.type === 'website-fetch') results.websiteFetch = pd as ProviderResults['websiteFetch'];
      if (task.type === 'apollo') results.apollo = pd as ProviderResults['apollo'];
      if (task.type === 'florida-sos') results.floridaSos = pd as ProviderResults['floridaSos'];
    }
  }

  return results;
}

// --- Public API ---

export function enqueueTask(leadId: string, type: EnrichmentType, dependsOn?: string[]): EnrichmentTask | null {
  const queue = readQueue();

  // Deduplicate: skip if there's already a pending/processing task for this lead+type
  const existing = queue.find(
    (t) => t.leadId === leadId && t.type === type && (t.status === 'pending' || t.status === 'processing'),
  );
  if (existing) return null;

  const task: EnrichmentTask = {
    id: generateTaskId(),
    leadId,
    type,
    status: 'pending',
    attempts: 0,
    maxAttempts: 3,
    createdAt: new Date().toISOString(),
    lastAttemptAt: null,
    error: null,
    result: null,
    dependsOn,
  };

  queue.push(task);
  writeQueue(queue);
  return task;
}

export function enqueueEnrichmentForLeads(leadIds?: string[]): void {
  const leads = leadIds ? leadIds.map(getLead).filter(Boolean) as Lead[] : getLeads();

  for (const lead of leads) {
    let queued = false;
    const taskIds: Record<string, string> = {};

    // Phase 1: Independent providers (parallel)
    if (lead.lat === null || lead.lng === null) {
      const t = enqueueTask(lead.id, 'geocode');
      if (t) { queued = true; taskIds.geocode = t.id; }
    }

    // Only enqueue multi-source if not yet researched
    if (!lead.research) {
      const places = enqueueTask(lead.id, 'google-places');
      if (places) { queued = true; taskIds['google-places'] = places.id; }

      const serper = enqueueTask(lead.id, 'web-search');
      if (serper) { queued = true; taskIds['web-search'] = serper.id; }

      // Apollo: only if we have a contact name or company
      if (lead.firstName || lead.lastName || lead.company) {
        const apollo = enqueueTask(lead.id, 'apollo');
        if (apollo) { queued = true; taskIds.apollo = apollo.id; }
      }

      // Florida SOS: only for FL leads
      if (lead.state?.toUpperCase() === 'FL' && lead.company) {
        const sos = enqueueTask(lead.id, 'florida-sos');
        if (sos) { queued = true; taskIds['florida-sos'] = sos.id; }
      }

      // Phase 2: Website fetch depends on places/serper providing a URL
      const urlDeps = [taskIds['google-places'], taskIds['web-search']].filter(Boolean);
      if (urlDeps.length > 0) {
        const wf = enqueueTask(lead.id, 'website-fetch', urlDeps);
        if (wf) { queued = true; taskIds['website-fetch'] = wf.id; }
      }

      // Phase 3: Synthesis depends on all other tasks
      const allPriorIds = Object.values(taskIds).filter(Boolean);
      if (allPriorIds.length > 0) {
        const syn = enqueueTask(lead.id, 'synthesis', allPriorIds);
        if (syn) { queued = true; }
      }
    }

    if (queued) {
      updateLead(lead.id, { enrichmentStatus: 'pending' });
    }
  }
}

/** @deprecated Use enqueueEnrichmentForLeads instead */
export const enqueueGeocodingForLeads = enqueueEnrichmentForLeads;

let processing = false;
let processingStartedAt = 0;

// Research calls to Claude can take 15-20s each, so allow generous timeout
const STALE_TIMEOUT_MS = 120_000;

export async function processQueue(): Promise<void> {
  if (processing) {
    if (Date.now() - processingStartedAt > STALE_TIMEOUT_MS) {
      processing = false;
    } else {
      return;
    }
  }
  processing = true;
  processingStartedAt = Date.now();

  try {
    // Reset any tasks stuck in 'processing' (from interrupted runs)
    const initial = readQueue();
    let hasStuck = false;
    for (const task of initial) {
      if (task.status === 'processing') {
        task.status = 'pending';
        hasStuck = true;
      }
    }
    if (hasStuck) writeQueue(initial);

    while (true) {
      const queue = readQueue();

      // Find all ready tasks (pending + deps satisfied)
      const readyTasks = queue.filter((t) => t.status === 'pending' && depsReady(t, queue));
      if (readyTasks.length === 0) {
        // Check if there are still processing tasks — if so, wait
        const stillProcessing = queue.some((t) => t.status === 'processing');
        if (stillProcessing) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
        break;
      }

      // Execute up to MAX_PARALLEL tasks concurrently
      const batch = readyTasks.slice(0, MAX_PARALLEL);
      await Promise.all(batch.map((task) => executeTask(task)));

      // Rate-limit delay between batches
      await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_MS));
    }
  } finally {
    processing = false;
  }
}

async function executeTask(task: EnrichmentTask): Promise<void> {
  const provider = providers.get(task.type);
  if (!provider) {
    const queue = readQueue();
    const t = queue.find((q) => q.id === task.id);
    if (t) {
      t.status = 'failed';
      t.error = `No provider for type "${task.type}"`;
      writeQueue(queue);
      updateLead(t.leadId, { enrichmentStatus: resolveLeadStatus(t.leadId) });
    }
    return;
  }

  const lead = getLead(task.leadId);
  if (!lead) {
    const queue = readQueue();
    const t = queue.find((q) => q.id === task.id);
    if (t) {
      t.status = 'failed';
      t.error = 'Lead not found';
      writeQueue(queue);
    }
    return;
  }

  // Check conditional provider skip logic
  if (provider.conditional) {
    const missingRequired = provider.requiredFields.some((field) => {
      const val = lead[field];
      return val === null || val === undefined || val === '';
    });
    if (missingRequired) {
      const queue = readQueue();
      const t = queue.find((q) => q.id === task.id);
      if (t) {
        t.status = 'skipped';
        t.error = 'Skipped — required lead data not available';
        writeQueue(queue);
        updateLead(lead.id, { enrichmentStatus: resolveLeadStatus(lead.id) });
      }
      return;
    }
  }

  // Mark processing
  {
    const queue = readQueue();
    const t = queue.find((q) => q.id === task.id);
    if (t) {
      t.status = 'processing';
      t.attempts += 1;
      t.lastAttemptAt = new Date().toISOString();
      writeQueue(queue);
      updateLead(lead.id, { enrichmentStatus: 'enriching' });
    }
  }

  try {
    const priorResults = gatherProviderResults(lead.id);
    const result = await provider.execute(lead, priorResults);
    const queue = readQueue();
    const t = queue.find((q) => q.id === task.id);
    if (t) {
      t.status = 'complete';
      t.result = result;
      t.error = null;
      writeQueue(queue);

      // Apply result and resolve overall status
      const status = resolveLeadStatus(lead.id);
      // Don't spread __providerData onto the lead
      const { __providerData: _pd, ...leadUpdate } = result as Record<string, unknown>;
      updateLead(lead.id, { ...leadUpdate, enrichmentStatus: status } as Partial<Lead>);
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown error';
    const queue = readQueue();
    const t = queue.find((q) => q.id === task.id);
    if (t) {
      t.error = errorMsg;

      if (t.attempts >= t.maxAttempts) {
        t.status = 'failed';
        writeQueue(queue);
        updateLead(lead.id, { enrichmentStatus: resolveLeadStatus(lead.id) });
      } else {
        t.status = 'pending';
        writeQueue(queue);
      }
    }
  }
}

/** Wipe the queue and reset all lead enrichment statuses. */
export function clearQueue(): void {
  writeQueue([]);
  const leads = getLeads();
  for (const lead of leads) {
    if (lead.enrichmentStatus) {
      updateLead(lead.id, { enrichmentStatus: null });
    }
  }
}

export function getPendingCount(): number {
  return readQueue().filter((t) => t.status === 'pending' || t.status === 'processing').length;
}

/** Return a snapshot of all tasks in the queue. */
export function getQueueTasks(): EnrichmentTask[] {
  return readQueue();
}

/** Clear failed/skipped tasks and re-enqueue all missing enrichment for leads. */
export function retryFailedEnrichment(): void {
  const queue = readQueue();
  const cleaned = queue.filter((t) => t.status !== 'failed' && t.status !== 'skipped');
  writeQueue(cleaned);

  const leads = getLeads().filter(
    (l) => l.lat === null || l.lng === null || !l.research,
  );
  for (const lead of leads) {
    enqueueEnrichmentForLeads([lead.id]);
  }
}

/** Clear all enrichment for a single lead and re-enqueue from scratch. */
export function refreshLeadEnrichment(leadId: string): void {
  // Remove all tasks for this lead from the queue
  const queue = readQueue();
  const cleaned = queue.filter((t) => t.leadId !== leadId);
  writeQueue(cleaned);

  // Reset the lead's enrichment data
  updateLead(leadId, {
    enrichmentStatus: null,
    research: null,
    lat: null,
    lng: null,
  });

  // Re-enqueue both geocode + research
  enqueueEnrichmentForLeads([leadId]);
}

/** Retry failed enrichment for a single lead without clearing existing data. */
export function retryLeadEnrichment(leadId: string): void {
  // Remove failed tasks for this lead
  const queue = readQueue();
  const cleaned = queue.filter((t) => !(t.leadId === leadId && t.status === 'failed'));
  writeQueue(cleaned);

  // Re-enqueue whatever is still missing
  enqueueEnrichmentForLeads([leadId]);
}

/** Nuke all enrichment state and re-run from scratch for all leads. */
export function resetAllEnrichment(): void {
  // Clear the queue completely
  writeQueue([]);

  // Reset every lead's enrichment data
  const leads = getLeads();
  for (const lead of leads) {
    updateLead(lead.id, {
      enrichmentStatus: null,
      research: null,
      lat: null,
      lng: null,
    });
  }

  // Re-enqueue everything
  enqueueEnrichmentForLeads();
}
