'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useLeads } from '@/lib/use-leads';
import { getStartingPoint } from '@/lib/starting-point';
import type { Lead } from '@/types/lead';

const LeadMap = dynamic(() => import('@/components/map/LeadMap'), { ssr: false });
const RoutePanel = dynamic(() => import('@/components/map/RoutePanel'), { ssr: false });

const US_CENTER: [number, number] = [39.8283, -98.5795];

function computeCenter(leads: Lead[]): [number, number] {
  const geo = leads.filter((l) => l.lat !== null && l.lng !== null);
  if (geo.length === 0) return US_CENTER;
  const avgLat = geo.reduce((sum, l) => sum + (l.lat as number), 0) / geo.length;
  const avgLng = geo.reduce((sum, l) => sum + (l.lng as number), 0) / geo.length;
  return [avgLat, avgLng];
}

export default function MapPage() {
  const leads = useLeads();
  const [route, setRoute] = useState<Lead[] | null>(null);
  const startingPoint = useMemo(() => getStartingPoint(), []);

  const center = useMemo(() => computeCenter(leads), [leads]);
  const plotted = leads.filter((l) => l.lat !== null && l.lng !== null).length;
  const geocodingCount = leads.filter((l) => l.enrichmentStatus === 'pending' || l.enrichmentStatus === 'enriching').length;

  return (
    <div className="flex flex-col h-screen">
      <div className="flex items-center justify-between px-6 py-3 border-b border-zinc-200 bg-white shrink-0 dark:border-zinc-800 dark:bg-zinc-900">
        <h1 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">Map View</h1>
        <span className="text-sm text-zinc-500 dark:text-zinc-400">
          {plotted} of {leads.length} leads plotted
          {geocodingCount > 0 && (
            <span className="ml-2 text-blue-600 dark:text-blue-400">({geocodingCount} geocoding...)</span>
          )}
        </span>
      </div>
      <div className="flex-1 min-h-0 relative">
        <RoutePanel leads={leads} onRouteChange={setRoute} />
        <LeadMap leads={leads} center={center} route={route} startingPoint={startingPoint} />
      </div>
    </div>
  );
}
