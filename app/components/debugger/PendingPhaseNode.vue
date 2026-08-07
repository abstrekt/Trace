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
  <!--
    De-emphasised by token, not by `opacity`. A 60% fade over an AA-tuned color
    is an unverified color (AGENTS.md) — and it faded the dashed border into
    the dot grid, so "not yet run" and "nothing rendered" looked alike, which
    is the exact confusion this node exists to prevent.
  -->
  <div
    class="flex h-16 flex-col justify-center rounded-panel border border-dashed border-accented bg-default px-3 py-2 w-45 text-left cursor-not-allowed"
  >
    <!-- Named to match `PhaseNode`; a pending step is never superseded, so it
         needs no vertical pair. -->
    <Handle id="left" type="target" :position="Position.Left" />

    <div class="flex items-center justify-between gap-2">
      <span class="inline-flex items-center gap-1.5 font-semibold capitalize text-sm text-muted">
        <UIcon :name="PHASE_ICON[data.phase]" class="size-3.5 shrink-0" aria-hidden="true" />
        {{ data.phase }}
      </span>
      <UIcon
        :name="tone.icon"
        class="size-3 shrink-0"
        :class="tone.text"
        aria-hidden="true"
      />
    </div>

    <div class="text-xs mt-0.5 text-muted inline-flex items-center gap-1">
      <UIcon
        v-if="data.gated && data.phase === 'act'"
        name="i-lucide-lock"
        class="size-3 shrink-0"
        aria-hidden="true"
      />
      {{ label }}
    </div>

    <Handle id="right" type="source" :position="Position.Right" />
  </div>
</template>
