'use client';

import { useState, useCallback } from 'react';
import { MapContainer, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { Lead, LeadStatus } from '@/types/lead';
import type { StartingPoint } from '@/lib/starting-point';
import LeadMarker from './LeadMarker';
import AreaSelect from './AreaSelect';
import MapControls from './MapControls';
import RoutePolyline from './RoutePolyline';

const ALL_STATUSES = new Set<LeadStatus>(['new', 'contacted', 'qualified', 'converted', 'lost']);

interface LeadMapProps {
  leads: Lead[];
  center: [number, number];
  route?: Lead[] | null;
  startingPoint?: StartingPoint;
}

export default function LeadMap({ leads, center, route, startingPoint }: LeadMapProps) {
  const [activeStatuses, setActiveStatuses] = useState<Set<LeadStatus>>(new Set(ALL_STATUSES));
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null);

  function toggleStatus(status: LeadStatus) {
    setActiveStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(status)) {
        next.delete(status);
      } else {
        next.add(status);
      }
      return next;
    });
  }

  const handleSelectionChange = useCallback((ids: Set<string> | null) => {
    setSelectedIds(ids);
  }, []);

  const visibleLeads = leads.filter((lead) => {
    if (!activeStatuses.has(lead.status)) return false;
    if (selectedIds !== null && !selectedIds.has(lead.id)) return false;
    return lead.lat !== null && lead.lng !== null;
  });

  return (
    <div className="relative w-full h-full">
      <MapControls activeStatuses={activeStatuses} onToggle={toggleStatus} />
      <MapContainer
        center={center}
        zoom={10}
        className="w-full h-full"
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {visibleLeads.map((lead) => (
          <LeadMarker key={lead.id} lead={lead} />
        ))}
        <AreaSelect
          leads={leads}
          activeStatuses={activeStatuses}
          onSelectionChange={handleSelectionChange}
        />
        {route && startingPoint && (
          <RoutePolyline route={route} startingPoint={startingPoint} />
        )}
      </MapContainer>
    </div>
  );
}
