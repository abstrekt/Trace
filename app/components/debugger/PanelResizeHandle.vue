<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    direction: 'horizontal' | 'vertical'
    label: string
    /** Centered grip inside a panel — no full-width separator bar. */
    inline?: boolean
  }>(),
  { inline: false },
)

const emit = defineEmits<{
  resize: [delta: number]
  reset: []
}>()

function onPointerDown(event: PointerEvent) {
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  let last = props.direction === 'horizontal' ? event.clientX : event.clientY
  document.body.style.userSelect = 'none'

  function onMove(moveEvent: PointerEvent) {
    const current =
      props.direction === 'horizontal' ? moveEvent.clientX : moveEvent.clientY
    const delta = current - last
    last = current
    if (delta !== 0) emit('resize', delta)
  }

  function onUp() {
    document.body.style.userSelect = ''
    target.removeEventListener('pointermove', onMove)
    target.removeEventListener('pointerup', onUp)
    target.removeEventListener('pointercancel', onUp)
  }

  target.addEventListener('pointermove', onMove)
  target.addEventListener('pointerup', onUp)
  target.addEventListener('pointercancel', onUp)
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
      :class="inline && direction === 'vertical' ? 'size-3.5' : 'size-5'"
      class="text-muted pointer-events-none"
      aria-hidden="true"
    />
  </div>
</template>
