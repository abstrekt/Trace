import type { Ref } from "vue";
import type { GraphNode } from "~~/shared/utils/graph";
import {
  graphNavTarget,
  type GraphNavDirection,
} from "~~/shared/utils/graphNav";

function directionForKey(key: string): GraphNavDirection | null {
  if (key === "ArrowUp" || key === "ArrowLeft") return "prev";
  if (key === "ArrowDown" || key === "ArrowRight") return "next";
  if (key === "Home") return "home";
  if (key === "End") return "end";
  return null;
}

/**
 * Arrow-key traversal over graph nodes when the canvas panel holds focus.
 */
export function useGraphKeyboardNav(options: {
  nodes: Ref<GraphNode[]>;
  selectedId: Ref<string | null>;
  onSelectId: (id: string) => void;
  containerRef: Ref<HTMLElement | null>;
}) {
  const { nodes, selectedId, onSelectId, containerRef } = options;

  /** Arrow keys are only ours while focus is inside the canvas — otherwise
   *  they belong to whatever the operator is actually in. */
  const graphFocused = ref(false);

  function onKeydown(event: KeyboardEvent) {
    if (!graphFocused.value) return;

    const direction = directionForKey(event.key);
    if (!direction) return;

    event.preventDefault();
    const nextId = graphNavTarget(nodes.value, selectedId.value, direction);
    if (nextId && nextId !== selectedId.value) onSelectId(nextId);
  }

  function onFocusIn() {
    graphFocused.value = true;
  }

  function onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && containerRef.value?.contains(next)) return;
    graphFocused.value = false;
  }

  onMounted(() => {
    window.addEventListener("keydown", onKeydown);
  });

  onUnmounted(() => {
    window.removeEventListener("keydown", onKeydown);
  });

  return { onFocusIn, onFocusOut };
}
