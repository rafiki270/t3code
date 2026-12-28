import type { ThreadListCursor } from "@t3tools/client-runtime/thread-list-cursor";
import { useSyncExternalStore } from "react";
import { View } from "react-native";

/** Outlines the row the keyboard is on, without moving the row's contents. */
export function ThreadListCursorRing(props: {
  readonly cursor: ThreadListCursor;
  readonly rowKey: string;
}) {
  const { cursor, rowKey } = props;
  const isCurrent = () => cursor.getSnapshot() === rowKey;
  if (!useSyncExternalStore(cursor.subscribe, isCurrent, isCurrent)) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute inset-x-1 inset-y-0.5 rounded-xl border-2 border-primary"
    />
  );
}
