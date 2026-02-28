'use client';

import type { LeadStatus } from '@/types/lead';

const STATUSES: { value: LeadStatus; label: string; color: string }[] = [
  { value: 'new', label: 'New', color: '#3b82f6' },
  { value: 'contacted', label: 'Contacted', color: '#eab308' },
  { value: 'qualified', label: 'Qualified', color: '#a855f7' },
  { value: 'converted', label: 'Converted', color: '#22c55e' },
  { value: 'lost', label: 'Lost', color: '#ef4444' },
];

interface MapControlsProps {
  activeStatuses: Set<LeadStatus>;
  onToggle: (status: LeadStatus) => void;
}

export default function MapControls({ activeStatuses, onToggle }: MapControlsProps) {
  return (
    <div className="absolute top-4 right-4 z-[1000] bg-white rounded-lg shadow-md border border-zinc-200 p-3 min-w-[150px]">
      <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">
        Filter by Status
      </div>
      <div className="space-y-1.5">
        {STATUSES.map(({ value, label, color }) => (
          <label
            key={value}
            className="flex items-center gap-2 cursor-pointer select-none"
          >
            <input
              type="checkbox"
              checked={activeStatuses.has(value)}
              onChange={() => onToggle(value)}
              className="sr-only"
            />
            <span
              className="flex-shrink-0 w-4 h-4 rounded-full border-2 border-white shadow-sm"
              style={{ backgroundColor: color, outline: activeStatuses.has(value) ? `2px solid ${color}` : '2px solid transparent', outlineOffset: '1px' }}
            />
            <span className={`text-sm ${activeStatuses.has(value) ? 'text-zinc-800 font-medium' : 'text-zinc-400'}`}>
              {label}
            </span>
          </label>
        ))}
      </div>
      <div className="mt-3 pt-2 border-t border-zinc-100">
        <div className="text-xs font-semibold text-zinc-400 mb-1.5">Legend</div>
        {STATUSES.map(({ value, label, color }) => (
          <div key={value} className="flex items-center gap-2 mb-1">
            <span
              className="flex-shrink-0 w-3 h-3 rounded-full"
              style={{ backgroundColor: color }}
            />
            <span className="text-xs text-zinc-500">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
