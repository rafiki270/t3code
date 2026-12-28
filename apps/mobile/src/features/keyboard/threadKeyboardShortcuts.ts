import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  createThreadJumpHints,
  threadJumpHintLabels,
} from "@t3tools/client-runtime/thread-jump-hints";
import {
  createThreadListCursor,
  moveThreadListCursor,
  type ThreadListCursor,
  type ThreadListCursorMove,
} from "@t3tools/client-runtime/thread-list-cursor";
import { THREAD_JUMP_KEYBINDING_COMMANDS } from "@t3tools/contracts/keybindings";
import type { LegendListRef } from "@legendapp/list/react-native";
import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

import type { PendingNewTask } from "../../state/pending-new-tasks-model";
import { scopedThreadKey } from "../../lib/scopedEntities";
import type { ThreadListRowItem } from "../threads/threadList";
import { requestComposerFocus } from "./composerFocusRequest";
import {
  useHardwareKeyboardCommand,
  type HardwareKeyboardCommand,
} from "./hardwareKeyboardCommands";

type ThreadShortcutListItem = ThreadListRowItem | { readonly type: "list-show-more" };
type ThreadJumpListItem = Extract<ThreadShortcutListItem, { type: "list-thread" | "list-pending" }>;

export const threadJumpHints = createThreadJumpHints();

export function threadJumpIndex(command: HardwareKeyboardCommand) {
  return THREAD_JUMP_KEYBINDING_COMMANDS.findIndex((candidate) => candidate === command);
}

function threadJumpItems(items: ReadonlyArray<ThreadShortcutListItem>) {
  return items.filter(
    (item): item is ThreadJumpListItem =>
      item.type === "list-thread" || item.type === "list-pending",
  );
}

export function threadJumpTarget(
  items: ReadonlyArray<ThreadShortcutListItem>,
  command: HardwareKeyboardCommand,
) {
  const index = threadJumpIndex(command);
  if (index < 0) return null;
  const jumpItems = threadJumpItems(items);
  const key = threadJumpHints.order(jumpItems.map((item) => item.key))[index];
  return jumpItems.find((item) => item.key === key) ?? null;
}

/**
 * Opens the row a thread jump shortcut names, and returns each row's hint by key while the jump
 * modifier is held, or null.
 */
export function useThreadJumpShortcuts(
  items: ReadonlyArray<ThreadShortcutListItem>,
  listVisible: boolean,
  onSelectThread: (thread: EnvironmentThreadShell) => void,
  onSelectPendingTask: (pendingTask: PendingNewTask) => void,
): ReadonlyMap<string, string> | null {
  const jumpToThread = (command: HardwareKeyboardCommand) => {
    const target = threadJumpTarget(items, command);
    if (!target) return false;
    if (target.type === "list-thread") onSelectThread(target.item.thread);
    else onSelectPendingTask(target.pendingTask);
    return true;
  };
  useHardwareKeyboardCommand(THREAD_JUMP_KEYBINDING_COMMANDS, jumpToThread);
  const hintsVisible = useSyncExternalStore(
    threadJumpHints.subscribe,
    threadJumpHints.getSnapshot,
    threadJumpHints.getSnapshot,
  );
  // A thread can cover the active list and still accept jumps. Only a visible list sets the badges.
  if (!listVisible || !hintsVisible) return null;
  return threadJumpHintLabels(
    threadJumpHints.order(threadJumpItems(items).map((item) => item.key)),
    process.env.EXPO_OS === "ios" ? "ios" : "android",
  );
}

const THREAD_LIST_CURSOR_MOVES = {
  listNext: "next",
  listPrevious: "previous",
  listPageDown: "pageDown",
  listPageUp: "pageUp",
} as const satisfies Partial<Record<HardwareKeyboardCommand, ThreadListCursorMove>>;
const THREAD_LIST_CURSOR_COMMANDS = [
  "listNext",
  "listPrevious",
  "listPageDown",
  "listPageUp",
  "listOpen",
] as const;
const NO_COMMANDS: ReadonlyArray<HardwareKeyboardCommand> = [];

/**
 * Arrow and page keys move a cursor through the list's threads and Return opens the one under it.
 * Native key capture leaves these keys alone while a text field has focus.
 */
export function useThreadListKeyboardCursor(input: {
  /** The rows as the list shows them, so an index here is an index in the list. */
  readonly items: ReadonlyArray<
    | ThreadListRowItem
    | { readonly type: "list-show-more" | "list-shelf-spacer"; readonly key: string }
  >;
  readonly active: boolean;
  /** The thread open beside the list, where the cursor starts. */
  readonly selectedThreadKey: string | null;
  readonly listRef: RefObject<LegendListRef | null>;
  readonly topInset: number;
  readonly bottomInset: number;
  readonly onSelectThread: (thread: EnvironmentThreadShell) => void;
  readonly onSelectPendingTask: (pendingTask: PendingNewTask) => void;
}): ThreadListCursor {
  const { items, listRef, selectedThreadKey } = input;
  const [cursor] = useState(createThreadListCursor);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a thread opening beside the list is where the cursor, a store outside React, starts from next
  useEffect(() => {
    if (selectedThreadKey !== null) cursor.set(null);
  }, [cursor, selectedThreadKey]);

  const moveOrOpen = (command: HardwareKeyboardCommand) => {
    const rows = items.filter(
      (item): item is ThreadJumpListItem =>
        item.type === "list-thread" || item.type === "list-pending",
    );
    const threadKeyOf = (row: ThreadJumpListItem) =>
      row.type === "list-thread"
        ? scopedThreadKey(row.item.thread.environmentId, row.item.thread.id)
        : null;
    const current =
      rows.find((row) => row.key === cursor.getSnapshot()) ??
      rows.find((row) => selectedThreadKey !== null && threadKeyOf(row) === selectedThreadKey);
    if (command === "listOpen") {
      if (!current) return false;
      const threadKey = threadKeyOf(current);
      if (threadKey !== null) requestComposerFocus(threadKey);
      if (current.type === "list-thread") input.onSelectThread(current.item.thread);
      else input.onSelectPendingTask(current.pendingTask);
      return true;
    }
    if (!(command in THREAD_LIST_CURSOR_MOVES)) return false;
    const state = listRef.current?.getState();
    const next = moveThreadListCursor(
      rows.map((row) => row.key),
      current?.key ?? null,
      THREAD_LIST_CURSOR_MOVES[command as keyof typeof THREAD_LIST_CURSOR_MOVES],
      state ? state.end - state.start - 1 : 1,
    );
    if (next === null) return false;
    cursor.set(next);
    void listRef.current?.scrollIndexIntoView({
      index: items.findIndex((item) => item.key === next),
      // Held keys repeat faster than a scroll animation finishes.
      animated: false,
      viewportMargin: { start: input.topInset, end: input.bottomInset },
    });
    return true;
  };
  useHardwareKeyboardCommand(input.active ? THREAD_LIST_CURSOR_COMMANDS : NO_COMMANDS, moveOrOpen);
  return cursor;
}
