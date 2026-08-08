<script setup lang="ts">
import { CRITERIA, POLICY, REVIEW_THRESHOLD } from "~~/fixtures/vendors";
import { toIsoTimestamp } from "~~/shared/utils/labels";

/**
 * The run this panel overviews: who's running it, what policy it checks
 * against, and how far along it is.
 *
 * The table used to carry an "Agent" column repeating the same name on every
 * row — one fact, restated five times, taking width the vendor summary needed.
 * It's a property of the run, so it's stated once, here. The run-progress
 * stats (`decidedCount`, `correctionCount`) moved in from the page header,
 * which now carries only product identity.
 */
const props = defineProps<{
  vendorCount: number;
  decidedCount: number;
  attentionCount: number;
  correctionCount: number;
  /** Compensating actions — a correction whose act already ran, reversed
   *  without erasing that it happened. See `decisions.md`, "Compensating
   *  actions". */
  reversedCount: number;
  /** Earliest event's timestamp — see `runStartedAt` in `index.vue` for why
   *  this isn't just the most recent decision. */
  startedAt?: string | Date;
}>();

/** The count named an urgent thing without being able to act on it. Emits
 *  rather than filters directly — the page owns filter state, and every gate
 *  count in the app now narrows to the gated set rather than each one doing
 *  something subtly different. */
defineEmits<{ "open-queue": [] }>();

const { nodeTone } = useStatusTone();
const { displayLocalDateTime } = useLocalTimeDisplay();

/** `REVIEW_THRESHOLD` never changes at runtime — a plain constant, not a
 *  computed. */
const thresholdPct = Math.round(REVIEW_THRESHOLD * 100);

/**
 * Whether "Started" needs the full row to itself. `Corrected` and `Reversed`
 * are both optional cells ahead of it in the two-column grid — present or
 * absent independently — so whether `Started` lands in a fresh row's first
 * cell (needs the span) or a second cell already started by one of them
 * (doesn't) depends on how many of the two rendered, not just one of them.
 */
const startedSpansFull = computed(
  () =>
    (Number(props.correctionCount > 0) + Number(props.reversedCount > 0)) %
      2 ===
    0,
);
</script>

<template>
  <!-- Chrome and title come from the panel this sits in — the run's name is
       the panel's subject, so stating it again here would be the second of
       two identical headings inside 60px. -->
  <section class="p-4 space-y-4">
    <!-- Two thoughts, two paragraphs — what this run is, then how it works —
         rather than one run-on sentence carrying both. "processor-tier
         access" isn't restated here; the Policy block below states it
         precisely, so the first line only carries what that block doesn't. -->
    <div class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">
        Summary
      </p>
      <div class="max-w-[70ch] space-y-2 text-sm text-muted">
        <p>
          Quarterly review confirming each vendor still qualifies for the access
          it currently holds.
        </p>
        <p>
          Each vendor moves through Perceive → Decide → Act → Observe. Anything
          the agent isn't confident enough to decide alone stops here for a
          human.
        </p>
      </div>
    </div>

    <!-- Who's running it, under its own eyebrow between the summary and the
         metrics — the panel's opening line is "who's running it, what policy
         it checks against, and how far along it is," and this is the first of
         those three, rather than a chip trailing after Policy. -->
    <section class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">
        Agent
      </p>
      <p class="">
        <span class="paper-agent-chip">
          <UIcon
            name="i-lucide-bot"
            class="size-3.5 shrink-0"
            aria-hidden="true"
          />
          {{ AGENT_NAME }}
        </span>
      </p>
    </section>

    <div class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">
        Metrics
      </p>
      <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt class="text-xs text-muted">Decided</dt>
          <dd class="font-medium">{{ decidedCount }} of {{ vendorCount }}</dd>
        </div>
        <div>
          <dt class="text-xs text-muted">Needs attention</dt>
          <dd
            :class="attentionCount ? nodeTone('blocked').text : 'text-success'"
          >
            <component
              :is="attentionCount ? 'button' : 'span'"
              :type="attentionCount ? 'button' : undefined"
              class="flex items-center gap-1 font-medium rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              :class="attentionCount ? 'hover:underline' : ''"
              :aria-label="
                attentionCount
                  ? `Show only the ${attentionCount} vendors at the review gate`
                  : undefined
              "
              @click="attentionCount && $emit('open-queue')"
            >
              <UIcon
                :name="
                  attentionCount
                    ? 'i-lucide-triangle-alert'
                    : 'i-lucide-circle-check-big'
                "
                class="size-3.5 shrink-0"
                aria-hidden="true"
              />
              {{ attentionCount }}
            </component>
          </dd>
        </div>
        <div v-if="correctionCount">
          <dt class="text-xs text-muted">Corrected</dt>
          <dd class="font-medium">{{ correctionCount }}</dd>
        </div>
        <div v-if="reversedCount">
          <dt class="text-xs text-muted">Reversed</dt>
          <dd class="font-medium">{{ reversedCount }}</dd>
        </div>
        <div v-if="startedAt" :class="startedSpansFull ? 'col-span-2' : ''">
          <dt class="text-xs text-muted">Started</dt>
          <dd class="font-medium">
            <time
              :datetime="toIsoTimestamp(startedAt)"
              :title="toIsoTimestamp(startedAt)"
            >
              {{ displayLocalDateTime(startedAt) }}
            </time>
          </dd>
        </div>
      </dl>
    </div>

    <!-- The workflow's own rules, stated once, up front, rather than only
         ever appearing repeated on every gated Decide card's policy check. -->
    <div class="rounded-panel border border-default bg-muted p-3 space-y-2">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">
        Policy
      </p>
      <p class="text-sm font-medium">{{ policyLabel(POLICY) }}</p>
      <ul class="text-sm text-muted space-y-1 list-disc list-inside">
        <li v-for="criterion in CRITERIA" :key="criterion">{{ criterion }}</li>
      </ul>
      <p class="text-xs text-muted">
        Stops for human review below {{ thresholdPct }}% confidence.
      </p>
    </div>
  </section>
</template>
