'use client';

import { useState } from 'react';
import type { Lead } from '@/types/lead';
import { getStartingPoint, setStartingPoint, type StartingPoint } from '@/lib/starting-point';
import { optimizeRoute, routeTotalDistance } from '@/lib/route-optimizer';

const KM_TO_MILES = 0.621371;

interface RoutePanelProps {
  leads: Lead[];
  onRouteChange: (route: Lead[] | null) => void;
}

export default function RoutePanel({ leads, onRouteChange }: RoutePanelProps) {
  const [startingPoint, setStartingPointState] = useState<StartingPoint>(getStartingPoint);
  const [editingStart, setEditingStart] = useState(false);
  const [startLabel, setStartLabel] = useState(startingPoint.label);
  const [startLat, setStartLat] = useState(startingPoint.lat.toString());
  const [startLng, setStartLng] = useState(startingPoint.lng.toString());
  const [route, setRoute] = useState<Lead[] | null>(null);
  const [totalDistance, setTotalDistance] = useState(0);

  const geocodedLeads = leads.filter((l) => l.lat !== null && l.lng !== null);

  function handleSaveStartingPoint() {
    const lat = parseFloat(startLat);
    const lng = parseFloat(startLng);
    if (isNaN(lat) || isNaN(lng)) return;

    const point: StartingPoint = { lat, lng, label: startLabel || 'Custom' };
    setStartingPoint(point);
    setStartingPointState(point);
    setEditingStart(false);
  }

  function handleOptimize() {
    if (geocodedLeads.length === 0) return;
    const optimized = optimizeRoute(startingPoint, geocodedLeads);
    const dist = routeTotalDistance(startingPoint, optimized);
    setRoute(optimized);
    setTotalDistance(dist);
    onRouteChange(optimized);
  }

  function handleClearRoute() {
    setRoute(null);
    setTotalDistance(0);
    onRouteChange(null);
  }

  function handleUseMapCenter() {
    // Use average of geocoded leads as starting point
    if (geocodedLeads.length === 0) return;
    const avgLat = geocodedLeads.reduce((s, l) => s + l.lat!, 0) / geocodedLeads.length;
    const avgLng = geocodedLeads.reduce((s, l) => s + l.lng!, 0) / geocodedLeads.length;
    const point: StartingPoint = {
      lat: Math.round(avgLat * 10000) / 10000,
      lng: Math.round(avgLng * 10000) / 10000,
      label: 'Lead Center',
    };
    setStartingPoint(point);
    setStartingPointState(point);
    setStartLat(point.lat.toString());
    setStartLng(point.lng.toString());
    setStartLabel(point.label);
  }

  return (
    <div className="absolute top-4 left-4 z-[1000] bg-white rounded-lg shadow-md border border-zinc-200 p-4 w-64">
      <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-3">
        Route Optimizer
      </div>

      {/* Starting point */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-zinc-500">Starting Point</span>
          <button
            onClick={() => setEditingStart(!editingStart)}
            className="text-xs text-blue-600 hover:text-blue-700"
          >
            {editingStart ? 'Cancel' : 'Edit'}
          </button>
        </div>
        {editingStart ? (
          <div className="space-y-1.5">
            <input
              value={startLabel}
              onChange={(e) => setStartLabel(e.target.value)}
              placeholder="Label"
              className="w-full rounded border border-zinc-300 px-2 py-1 text-xs"
            />
            <div className="flex gap-1">
              <input
                value={startLat}
                onChange={(e) => setStartLat(e.target.value)}
                placeholder="Lat"
                className="w-1/2 rounded border border-zinc-300 px-2 py-1 text-xs"
              />
              <input
                value={startLng}
                onChange={(e) => setStartLng(e.target.value)}
                placeholder="Lng"
                className="w-1/2 rounded border border-zinc-300 px-2 py-1 text-xs"
              />
            </div>
            <div className="flex gap-1">
              <button
                onClick={handleSaveStartingPoint}
                className="flex-1 rounded bg-blue-600 px-2 py-1 text-xs text-white hover:bg-blue-700"
              >
                Save
              </button>
              <button
                onClick={handleUseMapCenter}
                className="flex-1 rounded border border-zinc-300 px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-50"
              >
                Use Center
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-zinc-700 truncate" title={`${startingPoint.lat}, ${startingPoint.lng}`}>
            {startingPoint.label}
          </p>
        )}
      </div>

      {/* Optimize button */}
      <button
        onClick={handleOptimize}
        disabled={geocodedLeads.length === 0}
        className="w-full rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-zinc-300 disabled:text-zinc-500 transition-colors"
      >
        Optimize Route ({geocodedLeads.length} stops)
      </button>

      {/* Route summary */}
      {route && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-700">Route Active</span>
            <button
              onClick={handleClearRoute}
              className="text-xs text-red-500 hover:text-red-600"
            >
              Clear
            </button>
          </div>
          <div className="text-xs text-zinc-500">
            {route.length} stops &middot; {(totalDistance * KM_TO_MILES).toFixed(1)} mi total
          </div>
          <div className="max-h-48 overflow-auto space-y-1">
            {route.map((lead, i) => (
              <div key={lead.id} className="flex items-center gap-2 text-xs">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold">
                  {i + 1}
                </span>
                <span className="truncate text-zinc-700">
                  {lead.firstName} {lead.lastName}
                  {lead.company && <span className="text-zinc-400 ml-1">({lead.company})</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
