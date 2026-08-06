<script setup lang="ts">
import { Handle, Position, useVueFlow } from '@vue-flow/core'
import type { GraphNode } from '~~/shared/utils/graph'

const props = defineProps<{ data: GraphNode['data']; selected?: boolean }>()

const event = computed(() => props.data.event)

const { nodeTone, nodeChrome } = useStatusTone()

/** Status is legible without clicking — FR2. */
const chrome = computed(() => nodeChrome(event.value.status, props.data.superseded))
const tone = computed(() => nodeTone(event.value.status, props.data.superseded))
const nodeStatus = computed(() => (props.data.superseded ? 'superseded' : event.value.status))

const recommendation = computed(
  () => (event.value.output as { recommendation?: string })?.recommendation,
)

const reasoning = computed(
  () => (event.value.output as { reasoning?: string })?.reasoning,
)

const confidenceValue = computed(() => {
  const value = (event.value.output as { confidence?: number })?.confidence
  return typeof value === 'number' ? value : null
})

/** The variable the review gate keys on — surfaced on blocked decide cards. */
const confidenceDisplay = computed(() => {
  if (confidenceValue.value === null) return null
  return `${confidenceBand(confidenceValue.value)} · ${Math.round(confidenceValue.value * 100)}%`
})

const showConfidence = computed(
  () =>
    !props.data.superseded
    && event.value.phase === 'decide'
    && event.value.status === 'blocked'
    && confidenceDisplay.value !== null,
)

/** Blocked decide steps: a one-line reasoning teaser on the card itself. */
const reasoningPreview = computed(() => {
  if (props.data.superseded) return null
  if (event.value.phase !== 'decide' || event.value.status !== 'blocked') return null
  const text = reasoning.value
  if (!text) return null
  return text.length > 40 ? `${text.slice(0, 40)}…` : text
})

const { scaleIn } = useMotionPresets()

/** Blocked is the moment this node needs a human — draw the eye once, not forever. */
const pulseBlocked = computed(() => chrome.value.pulse === true)

/**
 * Inline expand/collapse, local to this card — separate from `selected`,
 * which is driven by Vue Flow's `@node-click` opening the side-panel
 * `NodeDetail`. The toggle button uses `@click.stop` so a quick glance at
 * the reasoning doesn't also hijack the side panel's selection; the two
 * affordances stay independent on purpose.
 */
const expanded = ref(false)
const cardRef = ref<HTMLElement | null>(null)
const popoverStyle = ref<{ top: string; left: string; width: string }>({
  top: '0px',
  left: '0px',
  width: '14rem',
})

const { viewport } = useVueFlow()

function updatePopoverPosition() {
  if (!cardRef.value || !expanded.value) return
  const rect = cardRef.value.getBoundingClientRect()
  popoverStyle.value = {
    top: `${rect.bottom + 6}px`,
    left: `${rect.left}px`,
    width: '14rem',
  }
}

function toggleExpanded() {
  expanded.value = !expanded.value
  if (expanded.value) nextTick(updatePopoverPosition)
}

watch(viewport, () => {
  if (expanded.value) updatePopoverPosition()
}, { deep: true })

watch(() => props.selected, (isSelected) => {
  if (isSelected) expanded.value = false
})

onMounted(() => {
  window.addEventListener('resize', updatePopoverPosition)
  window.addEventListener('scroll', updatePopoverPosition, true)
})

onUnmounted(() => {
  window.removeEventListener('resize', updatePopoverPosition)
  window.removeEventListener('scroll', updatePopoverPosition, true)
})
</script>

<template>
  <!--
    `bg-default` is load-bearing, not decoration: without a fill, the canvas's
    dot Background renders straight through the card and the node never
    separates from the surface it sits on.
  -->
  <div
    ref="cardRef"
    v-motion
    :initial="scaleIn.initial"
    :enter="scaleIn.enter"
    class="relative rounded-panel border bg-default px-3 py-2 w-[180px] text-left transition-colors duration-200"
    :class="[chrome.border, selected ? 'ring-1 ring-inset ring-border-accented bg-elevated' : '', pulseBlocked ? 'animate-blocked-pulse' : '']"
  >
    <Handle type="target" :position="Position.Left" />

    <div class="flex items-center justify-between gap-2">
      <span class="inline-flex items-center gap-1.5 font-semibold capitalize text-sm">
        <UIcon :name="PHASE_ICON[event.phase]" class="size-3.5 shrink-0" aria-hidden="true" />
        {{ event.phase }}
      </span>
      <div class="flex items-center gap-1 shrink-0">
        <!--
          Status is legible without clicking, and without relying on color
          alone — the shape (ring/disc/dashed/crossed) carries the signal too.
          Superseded wins over status: a replaced step isn't blocked any more,
          it's history, and saying "blocked" would imply it still needs action.
        -->
        <span
          v-if="data.superseded && data.generation > 0"
          class="text-xs text-muted tabular-nums"
        >
          Gen {{ data.generation }}
        </span>
        <UiStatusShape :status="nodeStatus" :size="16" :class="tone.text" />

        <!--
          Local expand/collapse for a quick reasoning glance, additive to
          (not a replacement for) selecting the node to open the full
          `NodeDetail` side panel — see `toggleExpanded` above for why this
          stops propagation.
        -->
        <button
          v-if="!selected"
          type="button"
          class="rounded p-0.5 -m-0.5 text-muted hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :aria-expanded="expanded"
          :aria-label="expanded ? 'Collapse step details' : 'Expand step details'"
          @click.stop="toggleExpanded"
        >
          <UIcon
            :name="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
            class="size-3.5 shrink-0"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>

    <!--
      `text-muted` measured 4.35:1 on the blocked node's red tint — a hairline
      AA miss, since that token is tuned for a neutral background, not a red
      one. tone.text carries that override, sourced from useStatusTone so it
      can't drift out of sync with the badge above.
    -->
    <div class="text-xs mt-0.5" :class="event.status === 'blocked' && !data.superseded ? tone.text : 'text-muted'">
      {{ actorLabel(event.actor) }}<span v-if="recommendation"> · {{ recommendationLabel(recommendation) }}</span>
    </div>
    <p
      v-if="showConfidence"
      class="text-xs mt-0.5 font-medium tabular-nums"
      :class="tone.text"
    >
      {{ confidenceDisplay }}
    </p>
    <p
      v-if="reasoningPreview"
      class="text-xs mt-0.5 line-clamp-2"
      :class="tone.text"
    >
      {{ reasoningPreview }}
    </p>

    <Handle type="source" :position="Position.Right" />

    <!--
      Teleported so Vue Flow's overflow-hidden pane can't clip it. Position
      tracks the card through pan/zoom via viewport + scroll listeners.
    -->
    <Teleport to="body">
      <div
        v-if="expanded"
        v-motion
        :initial="scaleIn.initial"
        :enter="scaleIn.enter"
        class="fixed z-[9999] rounded-panel border bg-default px-3 py-2 text-xs shadow-lg"
        :class="chrome.border"
        :style="popoverStyle"
      >
        <p v-if="recommendation" class="font-semibold">
          {{ recommendationLabel(recommendation) }}
        </p>
        <p v-if="reasoning" class="mt-1 text-muted line-clamp-3">
          {{ reasoning }}
        </p>
        <p v-if="!recommendation && !reasoning" class="text-muted">
          No reasoning recorded for this step yet.
        </p>
      </div>
    </Teleport>
  </div>
</template>
