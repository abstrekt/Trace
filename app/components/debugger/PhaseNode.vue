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

const { scaleIn } = useMotionPresets()

/** Blocked is the moment this node needs a human — draw the eye once, not forever. */
const pulseBlocked = computed(() => chrome.value.pulse === true)
</script>

<template>
  <div
    v-motion
    :initial="scaleIn.initial"
    :enter="scaleIn.enter"
    class="rounded-panel border px-3 py-2 w-[180px] text-left transition-colors duration-200"
    :class="[chrome.border, selected ? 'ring-2 ring-primary' : '', pulseBlocked ? 'animate-blocked-pulse' : '']"
  >
    <Handle type="target" :position="Position.Left" />

    <div class="flex items-center justify-between gap-2">
      <span class="inline-flex items-center gap-1.5 font-semibold capitalize text-sm">
        <UIcon :name="PHASE_ICON[event.phase]" class="size-3.5 shrink-0" aria-hidden="true" />
        {{ event.phase }}
      </span>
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
  </div>
</template>
