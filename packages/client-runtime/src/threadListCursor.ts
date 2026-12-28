export type ThreadListCursorMove = "next" | "previous" | "pageDown" | "pageUp";

/** The row a keyboard moves through a thread list, before Return opens it. */
export interface ThreadListCursor {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => string | null;
  readonly set: (key: string | null) => void;
}

/** A store, so moving the cursor renders the two rows it touches and not the whole list. */
export function createThreadListCursor(): ThreadListCursor {
  const listeners = new Set<() => void>();
  let current: string | null = null;
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => current,
    set: (key) => {
      if (key === current) return;
      current = key;
      for (const listener of listeners) listener();
    },
  };
}

/** Stops at either end. Without a row to start from, enters the list at the end it moves from. */
export function moveThreadListCursor(
  keys: ReadonlyArray<string>,
  from: string | null,
  move: ThreadListCursorMove,
  pageSize: number,
): string | null {
  const last = keys.length - 1;
  if (last < 0) return null;
  const forward = move === "next" || move === "pageDown";
  const index = from === null ? -1 : keys.indexOf(from);
  if (index < 0) return keys[forward ? 0 : last] ?? null;
  const rows = move === "next" || move === "previous" ? 1 : Math.max(1, pageSize);
  return keys[Math.min(last, Math.max(0, index + (forward ? rows : -rows)))] ?? null;
}
