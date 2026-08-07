<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    eyebrow?: string
    title?: string
    meta?: string
    open?: boolean
    collapsible?: boolean
    collapseEdge?: 'left' | 'right' | 'bottom'
    railLabel?: string
    headerClass?: string
    /** When false, the slot owns scrolling (table, graph, activity log). */
    scrollBody?: boolean
  }>(),
  {
    open: true,
    collapsible: true,
    collapseEdge: 'left',
    scrollBody: true,
  },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const headerRef = ref<HTMLElement | null>(null)
const railRef = ref<HTMLButtonElement | null>(null)

const collapseIcon = computed(() => {
  switch (props.collapseEdge) {
    case 'left':
      return 'i-lucide-panel-left-close'
    case 'right':
      return 'i-lucide-panel-right-close'
    case 'bottom':
      return 'i-lucide-panel-bottom-close'
  }
})

const expandIcon = computed(() => {
  switch (props.collapseEdge) {
    case 'left':
      return 'i-lucide-panel-left-open'
    case 'right':
      return 'i-lucide-panel-right-open'
    case 'bottom':
      return 'i-lucide-panel-bottom-open'
  }
})

const headerLabel = computed(() => props.title ?? props.eyebrow ?? 'Panel')
const railText = computed(() => props.railLabel ?? headerLabel.value)

function setOpen(next: boolean) {
  emit('update:open', next)
  nextTick(() => {
    if (next) {
      headerRef.value?.querySelector<HTMLElement>('[data-panel-collapse]')?.focus()
    } else {
      railRef.value?.focus()
    }
  })
}

function toggle() {
  setOpen(!props.open)
}
</script>

<template>
  <div class="flex min-h-0 h-full w-full overflow-hidden">
    <!-- Collapsed rail — vertical (left/right panels) -->
    <button
      v-if="!open && collapseEdge !== 'bottom'"
      ref="railRef"
      type="button"
      class="shrink-0 flex flex-col items-center justify-start gap-2 w-8 h-full py-3 border-default hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :class="collapseEdge === 'left' ? 'border-r' : 'border-l'"
      :aria-label="`Show ${headerLabel}`"
      @click="setOpen(true)"
    >
      <UIcon :name="expandIcon" class="size-4 shrink-0" aria-hidden="true" />
      <span
        class="text-[10px] text-muted uppercase tracking-wide [writing-mode:vertical-rl] rotate-180 truncate max-h-48"
        aria-hidden="true"
      >
        {{ railText }}
      </span>
    </button>

    <!-- Collapsed rail — horizontal (bottom panels) -->
    <button
      v-else-if="!open && collapseEdge === 'bottom'"
      ref="railRef"
      type="button"
      class="shrink-0 flex items-center justify-center gap-2 h-8 w-full border-t border-default hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :aria-label="`Show ${headerLabel}`"
      @click="setOpen(true)"
    >
      <UIcon :name="expandIcon" class="size-4 shrink-0" aria-hidden="true" />
      <span class="text-[10px] text-muted uppercase tracking-wide truncate" aria-hidden="true">
        {{ railText }}
      </span>
    </button>

    <template v-else>
      <div class="flex flex-col min-h-0 h-full w-full min-w-0">
        <header
          ref="headerRef"
          class="shrink-0 flex items-center gap-2 border-b border-default px-4 py-2.5"
          :class="headerClass"
        >
          <div class="min-w-0 flex-1">
            <slot name="eyebrow">
              <p v-if="eyebrow" class="text-xs font-semibold uppercase tracking-wide text-muted">
                {{ eyebrow }}
              </p>
            </slot>
            <div v-if="title || meta" class="flex items-baseline gap-2 min-w-0">
              <h2 v-if="title" class="text-sm font-semibold truncate">{{ title }}</h2>
              <span v-if="meta" class="text-xs text-muted shrink-0">{{ meta }}</span>
            </div>
          </div>

          <div v-if="$slots.toolbar" class="flex items-center gap-2 shrink-0">
            <slot name="toolbar" />
          </div>

          <UButton
            v-if="collapsible"
            data-panel-collapse
            size="xs"
            variant="ghost"
            color="neutral"
            class="text-muted hover:text-default"
            :icon="collapseIcon"
            :aria-label="`Hide ${headerLabel}`"
            @click="toggle"
          />
        </header>

        <div
          class="flex-1 min-h-0"
          :class="scrollBody ? 'overflow-y-auto' : 'overflow-hidden'"
        >
          <slot />
        </div>
      </div>
    </template>
  </div>
</template>
