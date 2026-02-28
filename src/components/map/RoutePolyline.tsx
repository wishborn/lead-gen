'use client';

import { Polyline, CircleMarker, Tooltip } from 'react-leaflet';
import type { Lead } from '@/types/lead';
import type { StartingPoint } from '@/lib/starting-point';

interface RoutePolylineProps {
  route: Lead[];
  startingPoint: StartingPoint;
}

export default function RoutePolyline({ route, startingPoint }: RoutePolylineProps) {
  const positions: [number, number][] = [
    [startingPoint.lat, startingPoint.lng],
    ...route
      .filter((l) => l.lat !== null && l.lng !== null)
      .map((l) => [l.lat!, l.lng!] as [number, number]),
  ];

  if (positions.length < 2) return null;

  return (
    <>
      <Polyline
        positions={positions}
        pathOptions={{
          color: '#2563eb',
          weight: 3,
          opacity: 0.7,
          dashArray: '8, 6',
        }}
      />
      {/* Starting point marker */}
      <CircleMarker
        center={[startingPoint.lat, startingPoint.lng]}
        radius={8}
        pathOptions={{
          color: '#ffffff',
          fillColor: '#16a34a',
          fillOpacity: 1,
          weight: 2,
        }}
      >
        <Tooltip permanent direction="top" offset={[0, -10]}>
          <span className="text-xs font-medium">Start</span>
        </Tooltip>
      </CircleMarker>
      {/* Numbered stop markers */}
      {route.map((lead, i) => {
        if (lead.lat === null || lead.lng === null) return null;
        return (
          <CircleMarker
            key={`route-${lead.id}`}
            center={[lead.lat, lead.lng]}
            radius={10}
            pathOptions={{
              color: '#ffffff',
              fillColor: '#2563eb',
              fillOpacity: 1,
              weight: 2,
            }}
          >
            <Tooltip permanent direction="center" offset={[0, 0]}>
              <span className="text-[10px] font-bold text-white">{i + 1}</span>
            </Tooltip>
          </CircleMarker>
        );
      })}
    </>
  );
}
