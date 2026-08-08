<script setup lang="ts">
/**
 * The divider between two panes, draggable *and* operable from the keyboard.
 *
 * It was `role="separator"` with `tabindex="0"` and no key handler and no
 * value — so a keyboard user could tab onto it, be told it was a separator,
 * and find that nothing moved it. A focusable separator is a widget: it owes
 * the reader arrow keys and a current value, or it should not take focus at
 * all. Both are here now, and the arrow keys emit the same screen-space delta
 * the pointer does, so the two paths can't disagree about which way is wider.
 */
const props = withDefaults(
  defineProps<{
    direction: "horizontal" | "vertical";
    label: string;
    /** Current size of the pane this divides, in px — `aria-valuenow`. */
    value: number;
    min: number;
    max: number;
    /** Centered grip inside a panel — no full-width separator bar. */
    inline?: boolean;
  }>(),
  { inline: false },
);

const emit = defineEmits<{
  resize: [delta: number];
  reset: [];
}>();

/** One press; four with Shift, for crossing the range without holding a key. */
const STEP = 16;
const COARSE_STEP = 64;

function releaseSelection() {
  document.body.style.userSelect = "";
}

function onPointerDown(event: PointerEvent) {
  const target = event.currentTarget as HTMLElement;
  target.setPointerCapture(event.pointerId);
  let last = props.direction === "horizontal" ? event.clientX : event.clientY;
  document.body.style.userSelect = "none";

  function onMove(moveEvent: PointerEvent) {
    const current =
      props.direction === "horizontal" ? moveEvent.clientX : moveEvent.clientY;
    const delta = current - last;
    last = current;
    if (delta !== 0) emit("resize", delta);
  }

  function onUp() {
    releaseSelection();
    target.removeEventListener("pointermove", onMove);
    target.removeEventListener("pointerup", onUp);
    target.removeEventListener("pointercancel", onUp);
  }

  target.addEventListener("pointermove", onMove);
  target.addEventListener("pointerup", onUp);
  target.addEventListener("pointercancel", onUp);
}

/** A drag interrupted by an unmount would otherwise leave the whole document
 *  unselectable, since only `pointerup` ever cleared it. */
onUnmounted(releaseSelection);

const DECREASE = props.direction === "horizontal" ? "ArrowLeft" : "ArrowUp";
const INCREASE = props.direction === "horizontal" ? "ArrowRight" : "ArrowDown";

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Home") {
    event.preventDefault();
    emit("reset");
    return;
  }

  const towards = event.key === DECREASE ? -1 : event.key === INCREASE ? 1 : 0;
  if (towards === 0) return;

  event.preventDefault();
  emit("resize", towards * (event.shiftKey ? COARSE_STEP : STEP));
}
</script>

<template>
  <div
    class="hidden lg:flex shrink-0 touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    :class="
      direction === 'horizontal'
        ? 'w-3 cursor-col-resize self-stretch items-center justify-center mx-0.5 my-0 rounded-full hover:bg-elevated active:bg-elevated'
        : inline
          ? 'relative z-10 h-4 w-full cursor-row-resize items-center justify-center bg-default shadow-[0_-1px_3px_0_rgba(0,0,0,0.06)] dark:shadow-[0_-1px_3px_0_rgba(0,0,0,0.25)] hover:bg-elevated active:bg-elevated'
          : 'h-3 cursor-row-resize w-full mx-2 my-0 items-center justify-center rounded-full hover:bg-elevated active:bg-elevated'
    "
    role="separator"
    :aria-orientation="direction === 'horizontal' ? 'vertical' : 'horizontal'"
    :aria-label="label"
    :aria-valuenow="Math.round(value)"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuetext="`${Math.round(value)} pixels`"
    tabindex="0"
    @pointerdown="onPointerDown"
    @keydown="onKeydown"
    @dblclick="emit('reset')"
  >
    <UIcon
      :name="
        direction === 'horizontal'
          ? 'i-lucide-grip-vertical'
          : 'i-lucide-grip-horizontal'
      "
      :class="inline && direction === 'vertical' ? 'size-3.5' : 'size-5'"
      class="text-muted pointer-events-none"
      aria-hidden="true"
    />
  </div>
</template>
