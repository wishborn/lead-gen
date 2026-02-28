'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useLeads } from '@/lib/use-leads';
import { deleteLeads } from '@/lib/storage';
import { initEnrichmentProviders } from '@/lib/enrichment-providers';
import { resetAllEnrichment, retryFailedEnrichment, clearQueue, processQueue } from '@/lib/enrichment-queue';
import { scoreLead } from '@/lib/lead-scorer';
import { getStartingPoint } from '@/lib/starting-point';
import StatusBadge from '@/components/leads/StatusBadge';
import type { LeadStatus } from '@/types/lead';

type SortBy = 'createdAt' | 'score' | 'name';
type StatusFilter = 'all' | LeadStatus;

export default function LeadsPage() {
  const router = useRouter();
  const leads = useLeads();
  const origin = useMemo(() => getStartingPoint(), []);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortBy>('createdAt');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const filtered = leads
    .filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const fullName = `${lead.firstName} ${lead.lastName}`.toLowerCase();
        if (
          !fullName.includes(q) &&
          !lead.company.toLowerCase().includes(q) &&
          !lead.email.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'createdAt') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'score') {
        return scoreLead(b, origin) - scoreLead(a, origin);
      }
      const nameA = `${a.lastName} ${a.firstName}`.toLowerCase();
      const nameB = `${b.lastName} ${b.firstName}`.toLowerCase();
      return nameA < nameB ? -1 : nameA > nameB ? 1 : 0;
    });

  const allFilteredSelected = filtered.length > 0 && filtered.every((l) => selected.has(l.id));

  function toggleAll() {
    if (allFilteredSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((l) => l.id)));
    }
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleDeleteSelected() {
    if (selected.size === 0) return;
    deleteLeads([...selected]);
    setSelected(new Set());
  }

  function handleRetryEnrichment() {
    initEnrichmentProviders();
    retryFailedEnrichment();
    processQueue().catch(() => {});
  }

  function handleResetEnrichment() {
    initEnrichmentProviders();
    resetAllEnrichment();
    processQueue().catch(() => {});
  }

  function handleClearQueue() {
    clearQueue();
  }

  const failedCount = leads.filter((l) => l.enrichmentStatus === 'failed').length;
  const unresearchedCount = leads.filter((l) => !l.research && l.enrichmentStatus !== 'pending' && l.enrichmentStatus !== 'enriching').length;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-950">
      {/* Header */}
      <div className="flex items-center gap-3 px-8 py-6 border-b border-zinc-200 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Leads</h1>
        <span className="inline-flex items-center justify-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-sm font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          {filtered.length}
        </span>
        <div className="flex items-center gap-2 ml-auto">
          {failedCount > 0 && (
            <button
              onClick={handleRetryEnrichment}
              className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-700 hover:bg-amber-100 transition-colors dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-400 dark:hover:bg-amber-900/50"
            >
              Retry failed ({failedCount})
            </button>
          )}
          {unresearchedCount > 0 && (
            <button
              onClick={handleResetEnrichment}
              className="rounded-md border border-blue-300 bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-100 transition-colors dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-400 dark:hover:bg-blue-900/50"
            >
              Research all ({unresearchedCount})
            </button>
          )}
          <button
            onClick={handleResetEnrichment}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Refresh all research
          </button>
          <button
            onClick={handleClearQueue}
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Clear queue
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 px-8 py-4 border-b border-zinc-100 dark:border-zinc-800">
        <input
          type="text"
          placeholder="Search by name, company or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-48 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
        >
          <option value="all">All statuses</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="qualified">Qualified</option>
          <option value="converted">Converted</option>
          <option value="lost">Lost</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortBy)}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
        >
          <option value="createdAt">Newest first</option>
          <option value="score">Highest score</option>
          <option value="name">Name A-Z</option>
        </select>

        {/* Bulk action bar */}
        {selected.size > 0 && (
          <div className="flex items-center gap-3 ml-auto">
            <span className="text-sm text-zinc-500 dark:text-zinc-400">
              {selected.size} selected
            </span>
            <button
              onClick={handleDeleteSelected}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 transition-colors"
            >
              Delete
            </button>
            <button
              onClick={() => setSelected(new Set())}
              className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50 transition-colors dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto px-8 py-4">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-zinc-400 dark:text-zinc-500">
            <p className="text-sm">No leads match your filters.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs font-medium text-zinc-500 uppercase tracking-wider dark:border-zinc-800 dark:text-zinc-400">
                <th className="pb-3 pr-3 w-8">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleAll}
                    className="size-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 dark:border-zinc-600 dark:bg-zinc-800"
                  />
                </th>
                <th className="pb-3 pr-4">Name</th>
                <th className="pb-3 pr-4">Company</th>
                <th className="pb-3 pr-4">Status</th>
                <th className="pb-3 pr-4">Score</th>
                <th className="pb-3">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {filtered.map((lead) => (
                <tr
                  key={lead.id}
                  className={`cursor-pointer transition-colors ${
                    selected.has(lead.id)
                      ? 'bg-blue-50 dark:bg-blue-950/30'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <td className="py-3 pr-3 w-8">
                    <input
                      type="checkbox"
                      checked={selected.has(lead.id)}
                      onChange={() => toggleOne(lead.id)}
                      className="size-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 dark:border-zinc-600 dark:bg-zinc-800"
                    />
                  </td>
                  <td
                    className="py-3 pr-4 font-medium text-zinc-900 dark:text-zinc-100"
                    onClick={() => router.push(`/leads/${lead.id}`)}
                  >
                    {lead.firstName} {lead.lastName}
                  </td>
                  <td
                    className="py-3 pr-4 text-zinc-600 dark:text-zinc-400"
                    onClick={() => router.push(`/leads/${lead.id}`)}
                  >
                    {lead.company}
                  </td>
                  <td
                    className="py-3 pr-4"
                    onClick={() => router.push(`/leads/${lead.id}`)}
                  >
                    <StatusBadge status={lead.status} />
                  </td>
                  <td
                    className="py-3 pr-4 text-zinc-700 dark:text-zinc-300"
                    onClick={() => router.push(`/leads/${lead.id}`)}
                  >
                    {scoreLead(lead, origin)}
                  </td>
                  <td
                    className="py-3 text-zinc-600 dark:text-zinc-400"
                    onClick={() => router.push(`/leads/${lead.id}`)}
                  >
                    <div className="flex items-center gap-1.5">
                      {lead.lat !== null && lead.lng !== null ? (
                        <span className="text-green-600 dark:text-green-400" title={`${lead.lat}, ${lead.lng}`}>&#9679;</span>
                      ) : lead.enrichmentStatus === 'failed' ? (
                        <span className="text-red-400 dark:text-red-500" title="Geocode failed">&#9675;</span>
                      ) : lead.enrichmentStatus === 'pending' || lead.enrichmentStatus === 'enriching' ? (
                        <span className="text-amber-400 animate-pulse" title="Geocoding...">&#9675;</span>
                      ) : (
                        <span className="text-zinc-300 dark:text-zinc-600" title="No coordinates">&#9675;</span>
                      )}
                      <span>{lead.city}{lead.city && lead.state ? ', ' : ''}{lead.state}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
