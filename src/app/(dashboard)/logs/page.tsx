'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getQueueTasks } from '@/lib/enrichment-queue';
import { getLead } from '@/lib/storage';
import { LEADS_CHANGED_EVENT } from '@/lib/lead-events';
import type { EnrichmentTask, EnrichmentStatus } from '@/types/enrichment';

interface TaskWithLead extends EnrichmentTask {
  leadName: string;
  leadCompany: string;
}

function enrichTasks(): TaskWithLead[] {
  return getQueueTasks().map((t) => {
    const lead = getLead(t.leadId);
    return {
      ...t,
      leadName: lead ? `${lead.firstName} ${lead.lastName}`.trim() : t.leadId,
      leadCompany: lead?.company ?? '',
    };
  });
}

const statusConfig: Record<EnrichmentStatus, { label: string; className: string }> = {
  pending: {
    label: 'Pending',
    className: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
  },
  processing: {
    label: 'Processing',
    className: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  },
  complete: {
    label: 'Complete',
    className: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  },
  failed: {
    label: 'Failed',
    className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  },
  skipped: {
    label: 'Skipped',
    className: 'bg-zinc-50 text-zinc-400 dark:bg-zinc-800/50 dark:text-zinc-500',
  },
};

const providerLabels: Record<string, string> = {
  geocode: 'Geocode',
  'google-places': 'Google Places',
  'web-search': 'Web Search',
  'website-fetch': 'Website Fetch',
  apollo: 'Apollo',
  'florida-sos': 'FL SOS',
  synthesis: 'AI Synthesis',
  research: 'Research',
};

type FilterStatus = 'all' | EnrichmentStatus;

export default function LogsPage() {
  const [tasks, setTasks] = useState<TaskWithLead[]>([]);
  const [filter, setFilter] = useState<FilterStatus>('all');

  useEffect(() => {
    function refresh() {
      setTasks(enrichTasks());
    }
    window.addEventListener(LEADS_CHANGED_EVENT, refresh);
    // Poll every 2s so we catch queue progress even without lead-change events
    const interval = setInterval(refresh, 2000);
    // Initial load via interval (avoids synchronous setState in effect body)
    const init = setTimeout(refresh, 0);
    return () => {
      window.removeEventListener(LEADS_CHANGED_EVENT, refresh);
      clearInterval(interval);
      clearTimeout(init);
    };
  }, []);

  const sorted = [...tasks].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const filtered = filter === 'all' ? sorted : sorted.filter((t) => t.status === filter);

  const counts = {
    all: tasks.length,
    pending: tasks.filter((t) => t.status === 'pending').length,
    processing: tasks.filter((t) => t.status === 'processing').length,
    complete: tasks.filter((t) => t.status === 'complete').length,
    failed: tasks.filter((t) => t.status === 'failed').length,
    skipped: tasks.filter((t) => t.status === 'skipped').length,
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-950">
      {/* Header */}
      <div className="flex items-center gap-3 px-8 py-6 border-b border-zinc-200 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Research Logs</h1>
        <span className="inline-flex items-center justify-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-sm font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          {filtered.length}
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 px-8 py-4 border-b border-zinc-100 dark:border-zinc-800">
        {(['all', 'failed', 'processing', 'pending', 'complete', 'skipped'] as FilterStatus[]).map((s) => {
          const active = filter === s;
          const count = counts[s];
          return (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={[
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                active
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800',
              ].join(' ')}
            >
              {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)} ({count})
            </button>
          );
        })}
      </div>

      {/* Task list */}
      <div className="flex-1 overflow-auto px-8 py-4">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-zinc-400 dark:text-zinc-500">
            <p className="text-sm">
              {tasks.length === 0
                ? 'No enrichment tasks have been run yet.'
                : 'No tasks match this filter.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((task) => {
              const sc = statusConfig[task.status];
              return (
                <div
                  key={task.id}
                  className={[
                    'rounded-lg border p-4',
                    task.status === 'failed'
                      ? 'border-red-200 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20'
                      : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900',
                  ].join(' ')}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${sc.className}`}>
                          {sc.label}
                        </span>
                        <span className="inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                          {providerLabels[task.type] || task.type}
                        </span>
                        <Link
                          href={`/leads/${task.leadId}`}
                          className="text-sm font-medium text-zinc-900 hover:text-blue-600 transition-colors dark:text-zinc-100 dark:hover:text-blue-400"
                        >
                          {task.leadName}
                        </Link>
                        {task.leadCompany && (
                          <span className="text-sm text-zinc-500 dark:text-zinc-400">
                            {task.leadCompany}
                          </span>
                        )}
                      </div>

                      {/* Error message */}
                      {task.error && (
                        <div className="mt-2 rounded-md bg-red-100 px-3 py-2 dark:bg-red-900/30">
                          <p className="text-sm font-mono text-red-800 dark:text-red-300 break-all">
                            {task.error}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Meta */}
                    <div className="shrink-0 text-right space-y-1">
                      <p className="text-xs text-zinc-400 dark:text-zinc-500">
                        {task.attempts}/{task.maxAttempts} attempts
                      </p>
                      {task.lastAttemptAt && (
                        <p className="text-xs text-zinc-400 dark:text-zinc-500">
                          {new Date(task.lastAttemptAt).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </p>
                      )}
                      <p className="text-xs text-zinc-300 dark:text-zinc-600 font-mono">
                        {task.id.slice(0, 16)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
