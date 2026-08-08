<script setup lang="ts">
import { Handle, Position } from "@vue-flow/core";
import type { PendingNode } from "~~/shared/utils/graph";

/**
 * A phase the chain hasn't reached. Deliberately inert — no expand toggle, no
 * selection, nothing to click: there's no event behind it to open. It exists
 * so "the agent stopped here" is visible as a stopping point rather than as
 * two empty columns that could equally be a rendering failure.
 */
const props = defineProps<{ data: PendingNode["data"] }>();

const { toneFor } = useStatusTone();
const tone = toneFor("pending");

/**
 * "Awaiting review" only where it's true: the first un-run phase after a
 * blocked step is what the operator's decision releases. The ones behind it
 * are waiting on that phase, not on the human.
 */
const label = computed(() =>
  props.data.gated && props.data.phase === "act"
    ? "awaiting review"
    : "not yet run",
);

/**
 * Same rule as `PhaseNode`: the last step of the loop has nothing to hand on
 * to, so it carries no output terminal. A placeholder is only ever drawn in a
 * column *after* the last step that ran, so it can never be the chain's entry —
 * the left terminal is always live here.
 */
const isChainExit = computed(
  () => props.data.phase === PHASE_SEQUENCE[PHASE_SEQUENCE.length - 1],
);
</script>

<template>
  <!--
    De-emphasised by token, not by `opacity`. A 60% fade over an AA-tuned color
    is an unverified color (AGENTS.md) — and it faded the dashed border into
    the dot grid, so "not yet run" and "nothing rendered" looked alike, which
    is the exact confusion this node exists to prevent.
  -->
  <!--
    Same anatomy as `PhaseNode` — icon rail, content column, corner badge —
    drawn dashed throughout. A placeholder that shares the run cards' silhouette
    reads as the same kind of thing in a state it hasn't reached; one built to a
    different shape reads as a different object, which is the opposite of what a
    dimmed column is for.
  -->
  <div
    class="graph-node relative flex h-16 border border-dashed border-[var(--graph-edge)] bg-default w-45 text-left cursor-not-allowed"
  >
    <!-- Named to match `PhaseNode`; a pending step is never superseded, so it
         needs no vertical pair. -->
    <Handle id="left" type="target" :position="Position.Left" />

    <div
      class="graph-node-rail flex w-9 shrink-0 items-center justify-center border-r border-dashed border-[var(--graph-edge)] text-muted"
    >
      <!-- Matches `PhaseNode` — a placeholder is the same object in a state it
           hasn't reached, so its mark is the same size. -->
      <UIcon
        :name="PHASE_ICON[data.phase]"
        class="size-5 shrink-0"
        aria-hidden="true"
      />
    </div>

    <span
      class="graph-node-status absolute -top-1.5 -right-1.5 z-10 inline-flex size-4.5 items-center justify-center rounded-full"
      :title="tone.label"
    >
      <UIcon
        :name="tone.icon"
        class="size-3 shrink-0"
        :class="tone.text"
        aria-hidden="true"
      />
    </span>

    <div class="flex min-w-0 flex-1 flex-col justify-center px-2.5 py-2">
      <span class="truncate font-semibold capitalize text-sm text-muted">
        {{ data.phase }}
      </span>

      <div class="text-xs mt-0.5 text-muted inline-flex items-center gap-1">
        <UIcon
          v-if="data.gated && data.phase === 'act'"
          name="i-lucide-lock"
          class="size-3 shrink-0"
          aria-hidden="true"
        />
        {{ label }}
      </div>
    </div>

    <Handle
      id="right"
      type="source"
      :position="Position.Right"
      :class="{ 'graph-terminal-hidden': isChainExit }"
    />
  </div>
</template>
