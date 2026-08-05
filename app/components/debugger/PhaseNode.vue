<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import type { GraphNode } from '~~/shared/utils/graph'

const props = defineProps<{ data: GraphNode['data']; selected?: boolean }>()

const event = computed(() => props.data.event)

/** Status is legible without clicking — FR2. */
const tone = computed(() => {
  if (props.data.superseded) return 'border-dashed border-neutral-400 text-muted'
  switch (event.value.status) {
    case 'blocked':
      return 'border-red-500 bg-red-50 dark:bg-red-950/40'
    case 'done':
      return 'border-green-600/60'
    case 'running':
      return 'border-blue-500'
    default:
      return 'border-neutral-300'
  }
})

const recommendation = computed(
  () => (event.value.output as { recommendation?: string })?.recommendation,
)

const { scaleIn } = useMotionPresets()

/** Blocked is the moment this node needs a human — draw the eye once, not forever. */
const pulseBlocked = computed(
  () => event.value.status === 'blocked' && !props.data.superseded,
)
</script>

<template>
  <div
    v-motion
    :initial="scaleIn.initial"
    :enter="scaleIn.enter"
    class="rounded border-2 px-3 py-2 w-[180px] text-left transition-colors duration-200"
    :class="[tone, selected ? 'ring-2 ring-primary' : '', pulseBlocked ? 'animate-blocked-pulse' : '']"
  >
    <Handle type="target" :position="Position.Left" />

    <div class="flex items-center justify-between gap-2">
      <span class="font-semibold capitalize text-sm">{{ event.phase }}</span>
      <!-- Superseded wins over status: a replaced step isn't blocked any more,
           it's history, and saying "blocked" would imply it still needs action. -->
      <span v-if="data.superseded" class="text-[10px] uppercase">superseded</span>
      <span
        v-else-if="event.status === 'blocked'"
        class="text-[10px] uppercase font-bold text-red-700 dark:text-red-400"
        >blocked</span
      >
    </div>

    <!--
      `text-muted` measured 4.35:1 on the blocked node's red tint — a hairline
      AA miss, since that token is tuned for a neutral background, not a red
      one. Overridden here specifically, not globally, since it's fine
      everywhere else.
    -->
    <div
      class="text-xs mt-0.5"
      :class="event.status === 'blocked' && !data.superseded ? 'text-red-900/70 dark:text-red-200/70' : 'text-muted'"
    >
      {{ event.actor }}<span v-if="recommendation"> · {{ recommendation }}</span>
    </div>

    <Handle type="source" :position="Position.Right" />
  </div>
</template>
