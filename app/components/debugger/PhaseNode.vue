<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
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

function toggleExpanded() {
  expanded.value = !expanded.value
}
</script>

<template>
  <div
    v-motion
    :initial="scaleIn.initial"
    :enter="scaleIn.enter"
    class="relative rounded-panel border px-3 py-2 w-[180px] text-left transition-colors duration-200"
    :class="[chrome.border, selected ? 'ring-2 ring-primary' : '', pulseBlocked ? 'animate-blocked-pulse' : '']"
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
        <UiStatusBadge
          v-if="data.superseded"
          variant="plain"
          label="superseded"
          status="superseded"
        />
        <UiStatusBadge
          v-else-if="event.status === 'blocked'"
          variant="plain"
          :label="tone.label"
          status="blocked"
          class="font-bold"
        />
        <UiStatusShape v-else :status="nodeStatus" :size="16" :class="tone.text" />

        <!--
          Local expand/collapse for a quick reasoning glance, additive to
          (not a replacement for) selecting the node to open the full
          `NodeDetail` side panel — see `toggleExpanded` above for why this
          stops propagation.
        -->
        <button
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
      {{ event.actor }}<span v-if="recommendation"> · {{ recommendation }}</span>
    </div>

    <Handle type="source" :position="Position.Right" />

    <!--
      Anchored to the card with `position: absolute` and a raised z-index so
      it draws over neighboring nodes instead of nudging them — Vue Flow
      places every node by the explicit x/y coordinates `graph.ts` computes,
      so changing this card's own footprint would misalign the grid.
    -->
    <div
      v-if="expanded"
      v-motion
      :initial="scaleIn.initial"
      :enter="scaleIn.enter"
      class="absolute left-0 top-full mt-1.5 z-50 w-56 rounded-panel border bg-default px-3 py-2 text-xs shadow-lg"
      :class="chrome.border"
    >
      <p v-if="recommendation" class="font-semibold">
        {{ recommendation }}
      </p>
      <p v-if="reasoning" class="mt-1 text-muted line-clamp-3">
        {{ reasoning }}
      </p>
      <p v-if="!recommendation && !reasoning" class="text-muted">
        No reasoning recorded for this step yet.
      </p>
    </div>
  </div>
</template>
