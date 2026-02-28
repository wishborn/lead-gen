'use client';

import { useEffect, useRef, useState } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Lead, LeadStatus } from '@/types/lead';

interface AreaSelectProps {
  leads: Lead[];
  activeStatuses: Set<LeadStatus>;
  onSelectionChange: (selectedIds: Set<string> | null) => void;
}

export default function AreaSelect({ leads, activeStatuses, onSelectionChange }: AreaSelectProps) {
  const map = useMap();
  const [active, setActive] = useState(false);
  const [selectionCount, setSelectionCount] = useState<number | null>(null);
  const rectangleRef = useRef<L.Rectangle | null>(null);
  const startLatLngRef = useRef<L.LatLng | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (!active) return;

    const container = map.getContainer();
    container.style.cursor = 'crosshair';

    function onMouseDown(e: MouseEvent) {
      if (e.button !== 0) return;
      drawingRef.current = true;
      const latlng = map.mouseEventToLatLng(e);
      startLatLngRef.current = latlng;

      if (rectangleRef.current) {
        rectangleRef.current.remove();
        rectangleRef.current = null;
      }

      map.dragging.disable();
      e.preventDefault();
    }

    function onMouseMove(e: MouseEvent) {
      if (!drawingRef.current || !startLatLngRef.current) return;
      const latlng = map.mouseEventToLatLng(e);
      const bounds = L.latLngBounds(startLatLngRef.current, latlng);

      if (rectangleRef.current) {
        rectangleRef.current.setBounds(bounds);
      } else {
        rectangleRef.current = L.rectangle(bounds, {
          color: '#6366f1',
          weight: 2,
          fillColor: '#6366f1',
          fillOpacity: 0.1,
          dashArray: '6 4',
        }).addTo(map);
      }
    }

    function onMouseUp(e: MouseEvent) {
      if (!drawingRef.current || !startLatLngRef.current) return;
      drawingRef.current = false;
      map.dragging.enable();

      const latlng = map.mouseEventToLatLng(e);
      const bounds = L.latLngBounds(startLatLngRef.current, latlng);

      const visibleLeads = leads.filter((l) => activeStatuses.has(l.status));
      const inside = visibleLeads.filter(
        (l) => l.lat !== null && l.lng !== null && bounds.contains([l.lat as number, l.lng as number])
      );
      const selectedIds = new Set(inside.map((l) => l.id));
      setSelectionCount(inside.length);
      onSelectionChange(selectedIds);
      setActive(false);
    }

    container.addEventListener('mousedown', onMouseDown);
    container.addEventListener('mousemove', onMouseMove);
    container.addEventListener('mouseup', onMouseUp);

    return () => {
      container.style.cursor = '';
      container.removeEventListener('mousedown', onMouseDown);
      container.removeEventListener('mousemove', onMouseMove);
      container.removeEventListener('mouseup', onMouseUp);
      map.dragging.enable();
    };
  }, [active, map, leads, activeStatuses, onSelectionChange]);

  function clearSelection() {
    if (rectangleRef.current) {
      rectangleRef.current.remove();
      rectangleRef.current = null;
    }
    setSelectionCount(null);
    onSelectionChange(null);
  }

  return (
    <div className="leaflet-bottom leaflet-right" style={{ pointerEvents: 'auto' }}>
      <div className="leaflet-control flex flex-col items-end gap-2 mb-4 mr-4">
        {selectionCount !== null && (
          <div className="bg-white rounded-md shadow px-3 py-1.5 text-sm font-medium text-zinc-800 border border-zinc-200">
            {selectionCount} lead{selectionCount !== 1 ? 's' : ''} in area
          </div>
        )}
        <div className="flex gap-2">
          {selectionCount !== null && (
            <button
              onClick={clearSelection}
              className="bg-white rounded-md shadow px-3 py-1.5 text-xs font-medium text-zinc-600 border border-zinc-200 hover:bg-zinc-50 transition-colors"
            >
              Clear Selection
            </button>
          )}
          <button
            onClick={() => {
              if (active) {
                setActive(false);
              } else {
                clearSelection();
                setActive(true);
              }
            }}
            className={[
              'rounded-md shadow px-3 py-1.5 text-xs font-medium border transition-colors',
              active
                ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50',
            ].join(' ')}
          >
            {active ? 'Cancel' : 'Select Area'}
          </button>
        </div>
      </div>
    </div>
  );
}
