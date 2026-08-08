import type { GraphNode } from "./graph";

/** Whether any live node has moved off its computed layout position. */
export function layoutDrifted(
  live: { id: string; position: { x: number; y: number } }[],
  baseline: Map<string, { x: number; y: number }>,
): boolean {
  for (const node of live) {
    const pos = baseline.get(node.id);
    if (!pos) continue;
    if (node.position.x !== pos.x || node.position.y !== pos.y) return true;
  }
  return false;
}

/** Keyboard traversal order — top to bottom, then left to right. */
export function orderGraphNodes(nodes: GraphNode[]): GraphNode[] {
  return [...nodes].sort(
    (a, b) => a.position.y - b.position.y || a.position.x - b.position.x,
  );
}

export type GraphNavDirection = "prev" | "next" | "home" | "end";

/**
 * Next node id for arrow-key navigation over the execution graph.
 *
 * `prev` / `next` walk the global y-then-x order. `home` / `end` jump within
 * the current vendor lane only.
 */
export function graphNavTarget(
  nodes: GraphNode[],
  currentId: string | null,
  direction: GraphNavDirection,
): string | null {
  const ordered = orderGraphNodes(nodes);
  if (ordered.length === 0) return null;

  const currentIndex = currentId
    ? ordered.findIndex((n) => n.id === currentId)
    : -1;
  const current = currentId ? ordered.find((n) => n.id === currentId) : null;
  const vendorId = current?.data.event.vendorId;

  if (direction === "prev") {
    if (currentIndex <= 0) return ordered[0]!.id;
    return ordered[currentIndex - 1]!.id;
  }

  if (direction === "next") {
    if (currentIndex < 0) return ordered[0]!.id;
    if (currentIndex >= ordered.length - 1)
      return ordered[ordered.length - 1]!.id;
    return ordered[currentIndex + 1]!.id;
  }

  if (!vendorId) return currentId;

  const lane = ordered.filter((n) => n.data.event.vendorId === vendorId);
  if (lane.length === 0) return currentId;

  if (direction === "home") return lane[0]!.id;
  return lane[lane.length - 1]!.id;
}
