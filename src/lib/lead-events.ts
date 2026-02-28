export const LEADS_CHANGED_EVENT = 'b2b:leads-changed';

export function emitLeadsChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LEADS_CHANGED_EVENT));
}
