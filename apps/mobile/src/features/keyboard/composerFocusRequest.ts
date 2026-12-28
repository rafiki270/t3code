let requestedThreadKey: string | null = null;
const listeners = new Set<() => void>();

function set(threadKey: string | null) {
  if (requestedThreadKey === threadKey) return;
  requestedThreadKey = threadKey;
  for (const listener of listeners) listener();
}

/** A thread opened from a hardware keyboard takes typing at once, so its composer gets focus. */
export function requestComposerFocus(threadKey: string): void {
  set(threadKey);
}

export function finishComposerFocusRequest(threadKey: string): void {
  if (requestedThreadKey === threadKey) set(null);
}

export function composerFocusRequest(): string | null {
  return requestedThreadKey;
}

export function subscribeComposerFocusRequest(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
