'use client';

import { useEffect } from 'react';
import { initEnrichmentProviders } from '@/lib/enrichment-providers';
import { getPendingCount, processQueue } from '@/lib/enrichment-queue';
import { LEADS_CHANGED_EVENT } from '@/lib/lead-events';

function tryProcess() {
  initEnrichmentProviders();
  if (getPendingCount() > 0) {
    processQueue().catch(() => {
      // Non-fatal: queue will retry on next trigger
    });
  }
}

export default function EnrichmentInitializer() {
  useEffect(() => {
    // Process on mount
    tryProcess();

    // Re-check whenever leads change (new leads added, status updates, etc.)
    function onLeadsChanged() {
      // Small delay to let the enqueueing finish before we check
      setTimeout(tryProcess, 100);
    }

    window.addEventListener(LEADS_CHANGED_EVENT, onLeadsChanged);
    return () => window.removeEventListener(LEADS_CHANGED_EVENT, onLeadsChanged);
  }, []);

  return null;
}
