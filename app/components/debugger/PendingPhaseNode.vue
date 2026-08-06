<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import type { PendingNode } from '~~/shared/utils/graph'

/**
 * A phase the chain hasn't reached. Deliberately inert — no expand toggle, no
 * selection, nothing to click: there's no event behind it to open. It exists
 * so "the agent stopped here" is visible as a stopping point rather than as
 * two empty columns that could equally be a rendering failure.
 */
const props = defineProps<{ data: PendingNode['data'] }>()

const { toneFor } = useStatusTone()
const tone = toneFor('pending')

/**
 * "Awaiting review" only where it's true: the first un-run phase after a
 * blocked step is what the operator's decision releases. The ones behind it
 * are waiting on that phase, not on the human.
 */
const label = computed(() =>
  props.data.gated && props.data.phase === 'act' ? 'awaiting review' : 'not yet run',
)
</script>

<template>
  <div
    class="rounded-panel border border-dashed border-default bg-transparent px-3 py-2 w-[180px] text-left opacity-60"
  >
    <Handle type="target" :position="Position.Left" />

    <div class="flex items-center justify-between gap-2">
      <span class="inline-flex items-center gap-1.5 font-semibold capitalize text-sm text-muted">
        <UIcon :name="PHASE_ICON[data.phase]" class="size-3.5 shrink-0" aria-hidden="true" />
        {{ data.phase }}
      </span>
      <UiStatusShape status="pending" :size="16" :class="tone.text" />
    </div>

    <div class="text-xs mt-0.5 text-muted">{{ label }}</div>

    <Handle type="source" :position="Position.Right" />
  </div>
</template>
