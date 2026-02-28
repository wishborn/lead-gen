import { geocodeProvider } from './geocode';
import { googlePlacesProvider } from './google-places';
import { webSearchProvider } from './web-search';
import { websiteFetchProvider } from './website-fetch';
import { apolloProvider } from './apollo';
import { floridaSosProvider } from './florida-sos';
import { synthesisProvider } from './synthesis';
import { registerProvider } from '@/lib/enrichment-queue';

let initialized = false;

export function initEnrichmentProviders(): void {
  if (initialized) return;
  initialized = true;
  registerProvider(geocodeProvider);
  registerProvider(googlePlacesProvider);
  registerProvider(webSearchProvider);
  registerProvider(websiteFetchProvider);
  registerProvider(apolloProvider);
  registerProvider(floridaSosProvider);
  registerProvider(synthesisProvider);
}
