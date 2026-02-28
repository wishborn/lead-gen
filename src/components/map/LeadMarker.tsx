'use client';

import { Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import Link from 'next/link';
import type { Lead, LeadStatus } from '@/types/lead';

const STATUS_COLORS: Record<LeadStatus, string> = {
  new: '#3b82f6',       // blue
  contacted: '#eab308', // yellow
  qualified: '#a855f7', // purple
  converted: '#22c55e', // green
  lost: '#ef4444',      // red
};

function createColoredIcon(status: LeadStatus): L.DivIcon {
  const color = STATUS_COLORS[status];
  return L.divIcon({
    className: '',
    html: `<div style="
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background-color: ${color};
      border: 2px solid white;
      box-shadow: 0 1px 4px rgba(0,0,0,0.4);
    "></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    popupAnchor: [0, -12],
  });
}

interface LeadMarkerProps {
  lead: Lead;
}

export default function LeadMarker({ lead }: LeadMarkerProps) {
  if (lead.lat === null || lead.lng === null) return null;

  const icon = createColoredIcon(lead.status);
  const fullName = `${lead.firstName} ${lead.lastName}`.trim();

  return (
    <Marker position={[lead.lat, lead.lng]} icon={icon}>
      <Popup>
        <div className="min-w-[160px] space-y-1 text-sm">
          <div className="font-semibold">{fullName || '(No name)'}</div>
          {lead.company && <div className="text-gray-600">{lead.company}</div>}
          <div>
            <span
              className="inline-block rounded px-1.5 py-0.5 text-xs font-medium text-white"
              style={{ backgroundColor: STATUS_COLORS[lead.status] }}
            >
              {lead.status}
            </span>
          </div>
          {lead.phone && (
            <div>
              <a href={`tel:${lead.phone}`} className="text-blue-600 hover:underline">
                {lead.phone}
              </a>
            </div>
          )}
          <div className="pt-1">
            <Link
              href={`/leads/${lead.id}`}
              className="text-blue-600 hover:underline text-xs"
            >
              View lead &rarr;
            </Link>
          </div>
        </div>
      </Popup>
    </Marker>
  );
}
