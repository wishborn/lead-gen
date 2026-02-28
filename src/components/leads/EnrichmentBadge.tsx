import type { Lead } from '@/types/lead';

const config: Record<string, { label: string; className: string }> = {
  pending: {
    label: 'Researching...',
    className: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  },
  enriching: {
    label: 'Researching...',
    className: 'bg-blue-100 text-blue-700 animate-pulse dark:bg-blue-900/30 dark:text-blue-400',
  },
  complete: {
    label: 'Researched',
    className: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  },
  failed: {
    label: 'Research failed',
    className: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  },
};

export default function EnrichmentBadge({ status }: { status: Lead['enrichmentStatus'] }) {
  if (!status) return null;
  const c = config[status];
  if (!c) return null;

  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${c.className}`}>
      {c.label}
    </span>
  );
}
