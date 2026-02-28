'use client';

import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Lead, LeadStatus } from '@/types/lead';

const STATUS_COLORS: Record<LeadStatus, string> = {
  new: '#3b82f6',
  contacted: '#eab308',
  qualified: '#a855f7',
  converted: '#22c55e',
  lost: '#ef4444',
};

function createIcon(status: LeadStatus, size: number, primary?: boolean): L.DivIcon {
  const color = STATUS_COLORS[status];
  const border = primary ? '3px solid white' : '2px solid white';
  const shadow = primary ? '0 1px 6px rgba(0,0,0,0.5)' : '0 1px 3px rgba(0,0,0,0.3)';
  return L.divIcon({
    className: '',
    html: `<div style="
      width: ${size}px;
      height: ${size}px;
      border-radius: 50%;
      background-color: ${color};
      border: ${border};
      box-shadow: ${shadow};
    "></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

interface LeadMiniMapProps {
  lead: Lead;
  nearbyLeads?: Lead[];
}

export default function LeadMiniMap({ lead, nearbyLeads = [] }: LeadMiniMapProps) {
  if (lead.lat === null || lead.lng === null) return null;

  const center: [number, number] = [lead.lat, lead.lng];

  return (
    <div className="w-full h-64 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-700">
      <MapContainer
        center={center}
        zoom={13}
        className="w-full h-full"
        style={{ height: '100%', width: '100%' }}
        zoomControl={false}
        attributionControl={false}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {nearbyLeads
          .filter((l) => l.lat !== null && l.lng !== null)
          .map((l) => (
            <Marker
              key={l.id}
              position={[l.lat as number, l.lng as number]}
              icon={createIcon(l.status, 14)}
            />
          ))}
        <Marker position={center} icon={createIcon(lead.status, 24, true)} />
      </MapContainer>
    </div>
  );
}
