<script setup lang="ts">
const props = defineProps<{
  direction: "horizontal" | "vertical";
  label: string;
}>();

const emit = defineEmits<{
  resize: [delta: number];
  reset: [];
}>();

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
    document.body.style.userSelect = "";
    target.removeEventListener("pointermove", onMove);
    target.removeEventListener("pointerup", onUp);
    target.removeEventListener("pointercancel", onUp);
  }

  target.addEventListener("pointermove", onMove);
  target.addEventListener("pointerup", onUp);
  target.addEventListener("pointercancel", onUp);
}
</script>

<template>
  <div
    class="hidden lg:flex shrink-0 items-center justify-center touch-none select-none rounded-full hover:bg-elevated active:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    :class="
      direction === 'horizontal'
        ? 'w-3 cursor-col-resize self-stretch mx-0.5 my-0'
        : 'h-3 cursor-row-resize w-full mx-2 my-0'
    "
    role="separator"
    :aria-orientation="direction === 'horizontal' ? 'vertical' : 'horizontal'"
    :aria-label="label"
    tabindex="0"
    @pointerdown="onPointerDown"
    @dblclick="emit('reset')"
  >
    <UIcon
      :name="
        direction === 'horizontal'
          ? 'i-lucide-grip-vertical'
          : 'i-lucide-grip-horizontal'
      "
      class="size-5 text-muted pointer-events-none"
      aria-hidden="true"
    />
  </div>
</template>
