'use client';

import { startTransition, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { getLead, updateLead } from '@/lib/storage';
import { useLeads } from '@/lib/use-leads';
import { initEnrichmentProviders } from '@/lib/enrichment-providers';
import { enqueueEnrichmentForLeads, refreshLeadEnrichment, retryLeadEnrichment, processQueue } from '@/lib/enrichment-queue';
import { findNearbyLeads, formatDistance } from '@/lib/geo-utils';
import StatusBadge from '@/components/leads/StatusBadge';
import EnrichmentBadge from '@/components/leads/EnrichmentBadge';
import { LEADS_CHANGED_EVENT } from '@/lib/lead-events';
import type { Lead, LeadStatus } from '@/types/lead';

const LeadMiniMap = dynamic(() => import('@/components/map/LeadMiniMap'), { ssr: false });

const PIPELINE_STEPS: LeadStatus[] = ['new', 'contacted', 'qualified', 'converted'];

const stepColors: Record<LeadStatus, string> = {
  new: 'bg-blue-600 text-white border-blue-600',
  contacted: 'bg-yellow-500 text-white border-yellow-500',
  qualified: 'bg-purple-600 text-white border-purple-600',
  converted: 'bg-green-600 text-white border-green-600',
  lost: 'bg-red-600 text-white border-red-600',
};

const stepInactiveColors: Record<LeadStatus, string> = {
  new: 'border-blue-300 text-blue-400 dark:border-blue-700 dark:text-blue-500',
  contacted: 'border-yellow-300 text-yellow-500 dark:border-yellow-700 dark:text-yellow-500',
  qualified: 'border-purple-300 text-purple-400 dark:border-purple-700 dark:text-purple-500',
  converted: 'border-green-300 text-green-400 dark:border-green-700 dark:text-green-500',
  lost: 'border-red-300 text-red-400 dark:border-red-700 dark:text-red-500',
};

function InfoSection({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">{title}</h2>
        {action}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-28 shrink-0 text-xs text-zinc-400 dark:text-zinc-500">{label}</span>
      <span className="text-sm text-zinc-700 dark:text-zinc-300">{value ?? '—'}</span>
    </div>
  );
}

export default function LeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const allLeads = useLeads();
  const [lead, setLead] = useState<Lead | null>(null);
  const [notes, setNotes] = useState('');

  const nearby = useMemo(
    () => (lead ? findNearbyLeads(lead, allLeads, 5) : []),
    [lead, allLeads],
  );
  const nearbyForMap = useMemo(() => nearby.map((n) => n.lead), [nearby]);

  useEffect(() => {
    const found = getLead(id);
    if (!found) {
      router.push('/leads');
      return;
    }
    startTransition(() => {
      setLead(found);
      setNotes(found.notes);
    });
  }, [id, router]);

  useEffect(() => {
    function onChanged() {
      const updated = getLead(id);
      if (updated) {
        setLead(updated);
      }
    }
    window.addEventListener(LEADS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(LEADS_CHANGED_EVENT, onChanged);
  }, [id]);

  function handleStatusChange(status: LeadStatus) {
    if (!lead) return;
    const updated = updateLead(lead.id, { status });
    if (updated) setLead(updated);
  }

  function handleNotesBlur() {
    if (!lead) return;
    const updated = updateLead(lead.id, { notes });
    if (updated) setLead(updated);
  }

  function handleResearchNow() {
    if (!lead) return;
    initEnrichmentProviders();
    enqueueEnrichmentForLeads([lead.id]);
    processQueue().catch(() => {});
  }

  function handleRetryEnrichment() {
    if (!lead) return;
    initEnrichmentProviders();
    retryLeadEnrichment(lead.id);
    processQueue().catch(() => {});
  }

  function handleRefreshResearch() {
    if (!lead) return;
    initEnrichmentProviders();
    refreshLeadEnrichment(lead.id);
    processQueue().catch(() => {});
  }

  if (!lead) return null;

  const research = lead.research;
  const isEnriching = lead.enrichmentStatus === 'pending' || lead.enrichmentStatus === 'enriching';
  const isFailed = lead.enrichmentStatus === 'failed';

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-950">
      {/* Header */}
      <div className="flex items-center gap-4 px-8 py-6 border-b border-zinc-200 dark:border-zinc-800">
        <button
          onClick={() => router.push('/leads')}
          className="text-sm text-zinc-500 hover:text-zinc-900 transition-colors dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          &larr; Leads
        </button>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
            {lead.firstName} {lead.lastName}
          </h1>
          <StatusBadge status={lead.status} />
          <EnrichmentBadge status={lead.enrichmentStatus} />
        </div>
        {!isEnriching && (
          <div className="flex items-center gap-2 ml-auto">
            {isFailed ? (
              <button
                onClick={handleRetryEnrichment}
                className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-700 hover:bg-amber-100 transition-colors dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-400 dark:hover:bg-amber-900/50"
              >
                Retry enrichment
              </button>
            ) : !research ? (
              <button
                onClick={handleResearchNow}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
              >
                Research this lead
              </button>
            ) : (
              <button
                onClick={handleRefreshResearch}
                className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Refresh research
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto px-8 py-6 space-y-6">
        {/* AI Research — shown prominently when available */}
        {research && (
          <section className="rounded-lg border border-blue-200 bg-blue-50/50 p-5 dark:border-blue-800 dark:bg-blue-950/30">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  AI Research
                </h2>
                {research.confidence && (
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    research.confidence === 'high'
                      ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                      : research.confidence === 'medium'
                      ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                  }`}>
                    {research.confidence} confidence
                  </span>
                )}
              </div>
              <span className="text-xs text-blue-400 dark:text-blue-500">
                {new Date(research.researchedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>

            <div className="space-y-4">
              {/* Company overview */}
              <div>
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  {research.companyName || lead.company || 'Company'}
                  {research.industry && (
                    <span className="ml-2 text-xs font-normal text-blue-600 dark:text-blue-400">
                      {research.industry}
                    </span>
                  )}
                  {research.estimatedSize && (
                    <span className="ml-2 text-xs font-normal text-zinc-500 dark:text-zinc-400">
                      ({research.estimatedSize})
                    </span>
                  )}
                </p>
                {research.contactTitle && (
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Contact: {research.contactTitle}
                    {research.companySeniority && ` (${research.companySeniority})`}
                  </p>
                )}
                {research.googleRating != null && (
                  <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
                    {'★'.repeat(Math.round(research.googleRating))} {research.googleRating}/5
                    {research.googleReviewCount != null && ` (${research.googleReviewCount} reviews)`}
                    {research.businessCategory && ` · ${research.businessCategory}`}
                  </p>
                )}
                {research.businessHours && research.businessHours.length > 0 && (
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {research.businessHours[0]}
                    {research.businessHours.length > 1 && ` +${research.businessHours.length - 1} more`}
                  </p>
                )}
                {research.companyDescription && (
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    {research.companyDescription}
                  </p>
                )}
                {(research.verifiedWebsite || research.website) && (
                  <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">
                    {research.verifiedWebsite || research.website}
                    {research.verifiedPhone && ` · ${research.verifiedPhone}`}
                  </p>
                )}
              </div>

              {/* Business registration (FL SOS) */}
              {research.businessStatus && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Business Registration
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {research.businessStatus}
                    {research.companyType && ` · ${research.companyType}`}
                    {research.incorporationDate && ` · Since ${research.incorporationDate}`}
                  </p>
                  {research.officers && research.officers.length > 0 && (
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      Officers: {research.officers.map((o) => `${o.name} (${o.title})`).join(', ')}
                    </p>
                  )}
                </div>
              )}

              {/* Talking points */}
              {research.talkingPoints.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                    Talking Points
                  </h3>
                  <ul className="space-y-1.5">
                    {research.talkingPoints.map((point, i) => (
                      <li key={i} className="flex gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                        <span className="shrink-0 text-blue-500">&#8226;</span>
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Insights */}
              {research.insights && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                    Local Insights
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {research.insights}
                  </p>
                </div>
              )}

              {/* Sources */}
              {research.sources && research.sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-blue-200 dark:border-blue-800">
                  <span className="text-[10px] text-zinc-400 dark:text-zinc-500 uppercase tracking-wide">Sources:</span>
                  {research.sources.map((source) => (
                    <span
                      key={source}
                      className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                    >
                      {source}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Enriching indicator */}
        {isEnriching && !research && (
          <section className="rounded-lg border border-blue-200 bg-blue-50/50 p-5 dark:border-blue-800 dark:bg-blue-950/30">
            <div className="flex items-center gap-3">
              <div className="size-4 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
              <p className="text-sm text-blue-700 dark:text-blue-400">
                Researching this lead... This may take a few seconds.
              </p>
            </div>
          </section>
        )}

        {/* Status pipeline */}
        <section className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Status
          </h2>
          <div className="flex items-center gap-2 flex-wrap">
            {PIPELINE_STEPS.map((step, i) => {
              const isActive = lead.status === step;
              return (
                <div key={step} className="flex items-center gap-2">
                  <button
                    onClick={() => handleStatusChange(step)}
                    className={[
                      'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                      isActive ? stepColors[step] : `bg-white dark:bg-zinc-900 ${stepInactiveColors[step]} hover:bg-zinc-50 dark:hover:bg-zinc-800`,
                    ].join(' ')}
                  >
                    {step.charAt(0).toUpperCase() + step.slice(1)}
                  </button>
                  {i < PIPELINE_STEPS.length - 1 && (
                    <span className="text-zinc-300 text-sm dark:text-zinc-600">&rsaquo;</span>
                  )}
                </div>
              );
            })}
            <div className="ml-4 border-l border-zinc-200 pl-4 dark:border-zinc-700">
              <button
                onClick={() => handleStatusChange('lost')}
                className={[
                  'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                  lead.status === 'lost'
                    ? stepColors.lost
                    : `bg-white dark:bg-zinc-900 ${stepInactiveColors.lost} hover:bg-zinc-50 dark:hover:bg-zinc-800`,
                ].join(' ')}
              >
                Lost
              </button>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <InfoSection title="Contact">
            <InfoRow label="Name" value={`${lead.firstName} ${lead.lastName}`} />
            {research?.contactTitle && <InfoRow label="Title" value={research.contactTitle} />}
            <InfoRow label="Email" value={research?.contactEmail || lead.email} />
            <InfoRow label="Phone" value={research?.verifiedPhone || lead.phone} />
            {research?.contactLinkedIn && <InfoRow label="LinkedIn" value={research.contactLinkedIn} />}
          </InfoSection>

          <InfoSection title="Company">
            <InfoRow label="Company" value={research?.companyName || lead.company} />
            {research?.industry && <InfoRow label="Industry" value={research.industry} />}
            {research?.estimatedSize && <InfoRow label="Size" value={research.estimatedSize} />}
            {(research?.verifiedWebsite || research?.website) && <InfoRow label="Website" value={research.verifiedWebsite || research.website} />}
            {research?.companyLinkedIn && <InfoRow label="LinkedIn" value={research.companyLinkedIn} />}
            {research?.companyFunding && <InfoRow label="Funding" value={research.companyFunding} />}
          </InfoSection>

          <InfoSection title="Address">
            <InfoRow label="Street" value={lead.address} />
            <InfoRow label="City" value={lead.city} />
            <InfoRow label="State" value={lead.state} />
            <InfoRow label="ZIP" value={lead.zip} />
            {lead.lat !== null && lead.lng !== null && (
              <InfoRow label="Coordinates" value={`${lead.lat}, ${lead.lng}`} />
            )}
          </InfoSection>

          <InfoSection title="Lead Details">
            <InfoRow label="Score" value={lead.score} />
            <InfoRow label="Source File" value={lead.sourceFile} />
            <InfoRow
              label="Created"
              value={new Date(lead.createdAt).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            />
          </InfoSection>
        </div>

        {/* Map & Nearby Leads */}
        {lead.lat !== null && lead.lng !== null && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Mini map */}
            <section className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Location
              </h2>
              <LeadMiniMap lead={lead} nearbyLeads={nearbyForMap} />
            </section>

            {/* Nearby leads */}
            <section className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Nearby Leads
              </h2>
              {nearby.length === 0 ? (
                <p className="text-sm text-zinc-400 dark:text-zinc-500">
                  No other geocoded leads found.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {nearby.map(({ lead: nearbyLead, distanceMiles }) => (
                    <li key={nearbyLead.id}>
                      <Link
                        href={`/leads/${nearbyLead.id}`}
                        className="flex items-center justify-between py-2.5 group hover:bg-zinc-50 -mx-2 px-2 rounded transition-colors dark:hover:bg-zinc-800/50"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-zinc-900 truncate group-hover:text-blue-600 dark:text-zinc-100 dark:group-hover:text-blue-400">
                            {nearbyLead.firstName} {nearbyLead.lastName}
                          </p>
                          {nearbyLead.company && (
                            <p className="text-xs text-zinc-500 truncate dark:text-zinc-400">
                              {nearbyLead.company}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ml-3">
                          <StatusBadge status={nearbyLead.status} />
                          <span className="text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
                            {formatDistance(distanceMiles)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* Notes */}
        <section className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Notes
          </h2>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={handleNotesBlur}
            rows={5}
            placeholder="Add notes about this lead..."
            className="w-full rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-700 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 resize-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:placeholder:text-zinc-500"
          />
        </section>
      </div>
    </div>
  );
}
