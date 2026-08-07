<script setup lang="ts">
import { Handle, Position, useVueFlow } from '@vue-flow/core'
import type { GraphNode } from '~~/shared/utils/graph'

const props = defineProps<{
  data: GraphNode['data']
  selected?: boolean
}>()

const event = computed(() => props.data.event)

const { nodeTone, nodeChrome, confidenceTone } = useStatusTone()

/** Status is legible without clicking — FR2. */
const chrome = computed(() => nodeChrome(event.value.status, props.data.superseded))
const tone = computed(() => nodeTone(event.value.status, props.data.superseded))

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

const showConfidence = computed(
  () =>
    !props.data.superseded
    && event.value.phase === 'decide'
    && event.value.status === 'blocked'
    && confidenceValue.value !== null,
)

/** Mirrors `cardHeightFor` in `shared/utils/graph.ts` — the layout module
 *  reserves a taller box for exactly this case. */
const isGatedDecide = computed(
  () => !props.data.superseded
    && event.value.phase === 'decide'
    && event.value.status === 'blocked',
)

/** Blocked decide steps: a one-line reasoning teaser on the card itself. */
const reasoningPreview = computed(() => {
  if (props.data.superseded) return null
  if (event.value.phase !== 'decide' || event.value.status !== 'blocked') return null
  const text = reasoning.value
  if (!text) return null
  return text.length > 40 ? `${text.slice(0, 40)}…` : text
})

/**
 * The one line a card leads with.
 *
 * A decision states itself; every other phase has a `summary` the fixtures
 * already write ("Retrieved 4 compliance documents", "Access unchanged. No
 * scopes revoked.") which was only ever visible in the detail panel. Using it
 * here means a card carries a fact about *this* step rather than repeating the
 * column it sits in.
 */
const summary = computed(() => {
  const value = (event.value.output as { summary?: string })?.summary
  return typeof value === 'string' ? value : null
})

const cardLabel = computed(() =>
  recommendation.value ? recommendationLabel(recommendation.value) : summary.value,
)

/** A decision is the card's subject; a summary is its footnote. */
const cardLabelClass = computed(() =>
  recommendation.value ? 'text-sm font-medium' : 'text-xs text-muted',
)

/** Whether the inline popover would have anything in it — a card with no
 *  reasoning and no recommendation offered a chevron that opened "No reasoning
 *  recorded for this step yet." */
const hasDetail = computed(() => Boolean(reasoning.value || recommendation.value))

const { scaleIn } = useMotionPresets()

/** Blocked nodes carry an amber fill via NODE_CHROME — selection must not wipe it. */
const hasStatusFill = computed(
  () => event.value.status === 'blocked' && !props.data.superseded,
)

const selectedClasses = computed(() => {
  if (!props.selected) return ''
  // Blocked cards already carry amber border + fill — cobalt selection ring reads as a
  // second, conflicting signal. Warning ring matches NODE_CHROME instead.
  const ringColor = hasStatusFill.value
    ? 'ring-[var(--ui-warning)]'
    : 'ring-[var(--graph-node-selected-ring)]'
  const ring = `ring-2 ring-inset ${ringColor} shadow-[0_0_0_1px_var(--ui-border-accented)]`
  if (hasStatusFill.value) return ring
  return `${ring} bg-elevated`
})

/** Blocked is the moment this node needs a human — draw the eye once, not forever. */
const pulseBlocked = computed(() => chrome.value.pulse === true)

const selectAnimating = ref(false)

watch(
  () => props.selected,
  (isSelected) => {
    if (!isSelected) return
    selectAnimating.value = true
    window.setTimeout(() => {
      selectAnimating.value = false
    }, 200)
  },
)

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
    class="relative flex flex-col justify-center rounded-panel border bg-default px-3 py-2 w-45 text-left transition-colors duration-200 cursor-pointer"
    :class="[
      chrome.border,
      // Pinned, not content-derived: `shared/utils/graph.ts` positions every
      // card against these two heights, and a lane only reads as a row when
      // its cards share a bottom edge as well as a top one.
      isGatedDecide ? 'h-24' : 'h-16',
      selectedClasses,
      selectAnimating ? 'animate-node-select' : '',
      pulseBlocked ? 'animate-blocked-pulse' : '',
    ]"
  >
    <!--
      Four handles, all named. A supersedes edge joins two cards in the *same*
      column, so routing it Right→Left forced it 175px backwards: the bezier's
      control points swept 340px, bulging into the gutters either side and
      crossing the band of both cards — under them, since Vue Flow draws edges
      beneath nodes. Bottom→Top makes that connection the short vertical hop it
      actually is. Ids are required once a node has more than one handle per
      type, and the edges name them explicitly.
    -->
    <Handle id="left" type="target" :position="Position.Left" />
    <Handle id="top" type="target" :position="Position.Top" />

    <!--
      The phase name is *not* repeated here. A sticky column header above the
      canvas already says PERCEIVE / DECIDE / ACT / OBSERVE and tracks the pan,
      so printing it again on all sixty cards was the graph's single largest
      source of ink that says nothing. The icon stays as a scanning anchor, and
      the line it used to occupy now carries the decision — the one thing on a
      Decide card worth reading at a glance.
    -->
    <div class="flex items-center justify-between gap-2">
      <span class="inline-flex items-center gap-1.5 min-w-0">
        <UIcon
          :name="PHASE_ICON[event.phase]"
          class="size-3.5 shrink-0 text-muted"
          :aria-label="event.phase"
        />
        <span v-if="cardLabel" class="truncate" :class="cardLabelClass">{{ cardLabel }}</span>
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
        <UIcon
          :name="tone.icon"
          class="size-3 shrink-0"
          :class="tone.text"
          aria-hidden="true"
        />

        <!--
          Local expand/collapse for a quick reasoning glance, additive to
          (not a replacement for) selecting the node to open the full
          `NodeDetail` side panel — see `toggleExpanded` above for why this
          stops propagation.
        -->
        <button
          v-if="!selected && hasDetail"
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
    <!--
      Only a human is named. "Agent" was on every one of sixty cards — one fact
      restated until it carried no signal, which is exactly why the worklist
      table dropped its own Agent column. An operator's name on a card is the
      deviation, and deviations are what this canvas is for.
    -->
    <div
      v-if="event.actor === 'human'"
      class="text-xs mt-0.5 font-medium"
      :class="data.superseded ? 'text-muted' : 'text-primary'"
    >
      {{ actorLabel(event.actor) }}
    </div>
    <p v-if="showConfidence && confidenceValue !== null" class="mt-0.5">
      <UiStatusBadge
        variant="plain"
        :label="confidenceTone(confidenceValue).label"
        :tone="confidenceTone(confidenceValue).text"
        :icon="confidenceTone(confidenceValue).icon"
      />
    </p>
    <p
      v-if="reasoningPreview"
      class="text-xs mt-0.5 line-clamp-2"
      :class="tone.text"
    >
      {{ reasoningPreview }}
    </p>

    <Handle id="right" type="source" :position="Position.Right" />
    <Handle id="bottom" type="source" :position="Position.Bottom" />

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
