<script setup lang="ts">
import type { Generalization } from "~~/shared/utils/generalize";

/**
 * What the operator just taught the agent, applied to the rest of the run.
 * Never acts on it: each match is a vendor to open and decide about, one at a
 * time. Bulk-applying one human's judgement across a dataset is the
 * unsupervised action this product argues against.
 */
defineProps<{
  generalization: Generalization;
}>();

const emit = defineEmits<{ selectVendor: [vendorId: string] }>();

const { slideUp } = useMotionPresets();
</script>

<template>
  <div
    v-motion
    :initial="slideUp.initial"
    :enter="slideUp.enter"
    class="rounded-panel border border-default bg-muted p-4 space-y-2"
  >
    <p class="text-xs font-semibold uppercase tracking-wide text-muted">
      This correction generalises
    </p>
    <p class="max-w-[70ch]">{{ generalization.rule }}</p>

    <template v-if="generalization.matches.length">
      <p class="max-w-[70ch] text-muted">
        {{ generalization.implication }}
      </p>
      <ul class="space-y-1.5 pt-0.5">
        <li v-for="match in generalization.matches" :key="match.vendorId">
          <button
            type="button"
            class="w-full rounded-[--ui-radius] border border-default px-2 py-1.5 text-left transition-colors duration-200 hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            @click="emit('selectVendor', match.vendorId)"
          >
            <span class="flex flex-wrap items-center gap-1.5">
              <span class="font-medium">{{ match.vendorName }}</span>
              <!-- The distinction that matters: one of these already changed
                   the world, the other is still waiting. -->
              <UiStatusBadge
                v-if="match.executed"
                status="done"
                label="Already executed"
              />
              <UiStatusBadge
                v-else
                status="blocked"
                label="Still at the gate"
              />
            </span>
            <span class="mt-0.5 block text-xs text-muted">{{
              match.note
            }}</span>
          </button>
        </li>
      </ul>
    </template>

    <!-- A checked-and-empty result, said out loud. Hiding the panel here
         would leave the operator assuming nobody looked. -->
    <p v-else class="max-w-[70ch] text-muted">
      No other vendor in this run matches. This one was the only case.
    </p>
  </div>
</template>
