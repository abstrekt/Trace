<script setup lang="ts">
import type { CriterionResult, TraceEvent } from "~~/shared/types/events";
import type {
  ChallengeMessage,
  Recommendation,
} from "~~/shared/utils/challenge";
import type { PerceivedRecord } from "~~/shared/utils/events";
import { generalizeCorrection } from "~~/shared/utils/generalize";
import { columnFor, PHASE_SEQUENCE } from "~~/shared/utils/graph";
import type { NodeTone } from "~/composables/useStatusTone";

const { displayLocalTime } = useLocalTimeDisplay();

const props = defineProps<{
  event: TraceEvent | null;
  /** Correction machine, from useReplay. */
  replay: ReturnType<typeof useReplay>;
  /** The vendor record as this run's perceive step captured it. */
  record?: PerceivedRecord | null;
  /** Full event list — used to jump from superseded steps to their replacement. */
  events?: TraceEvent[];
  /** Whether a model is configured for the challenge thread. When false the
   *  operator goes straight to the form and is told why, rather than being
   *  offered a conversation that cannot happen. */
  challengeEnabled?: boolean;
}>();

const emit = defineEmits<{
  select: [event: TraceEvent];
  selectVendor: [vendorId: string];
}>();

const textarea = ref<{ textareaRef: HTMLTextAreaElement | null } | null>(null);

/**
 * Any decide not already replaced by a later correction can be corrected —
 * including one an operator wrote, since a correction can itself be wrong.
 */
const correctable = computed(
  () => props.event?.phase === "decide" && !props.event.supersededBy,
);

/**
 * ...but only the agent's own decisions can be *argued with*. Asking it to
 * defend an operator's correction would have it speak as the author of words
 * it never wrote, from a record that carries no confidence and no
 * per-criterion verdicts. The route refuses this too.
 */
const challengeable = computed(
  () => correctable.value && props.event?.actor === "agent",
);

const needsReview = computed(
  () => correctable.value && props.event?.status === "blocked",
);

/** Whether the entry point opens a conversation or goes straight to the form. */
const canDiscuss = computed(
  () => !!props.challengeEnabled && challengeable.value,
);

const output = computed(
  () => (props.event?.output ?? {}) as Record<string, unknown>,
);
const input = computed(
  () => (props.event?.input ?? {}) as Record<string, unknown>,
);

const rawEventData = computed(() => {
  const value = props.event?.input;
  if (value == null) return "";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
});

const { nodeTone, confidenceTone } = useStatusTone();

const stepStatus = computed((): NodeTone => {
  if (!props.event) return "pending";
  if (props.event.supersededBy) return "superseded";
  return props.event.status;
});

const stepStatusTone = computed(() =>
  nodeTone(props.event?.status ?? "pending", !!props.event?.supersededBy),
);

const vendorName = computed(
  () => props.record?.name ?? props.event?.vendorId ?? "",
);
const documents = computed(() => props.record?.documents ?? []);

/** The decision, with the access it applies to — not a bare verb. */
const decisionHeadline = computed(() => {
  const recommendation = output.value.recommendation;
  if (typeof recommendation !== "string") return null;
  return recommendationSentence(
    recommendation,
    props.record?.accessScope ?? [],
  );
});

/**
 * The one-line answer this step produced — the decision on a decide step, the
 * summary on every other phase. It used to be stated up to three times (banner,
 * heading, then again above the rationale); it's stated once, here, and the
 * header owns it.
 */
const headline = computed(() => {
  if (decisionHeadline.value) return decisionHeadline.value;
  const summary = output.value.summary;
  if (typeof summary === "string") return summary;
  return props.event ? nodeTone(props.event.status).label : "";
});

/**
 * The documents this decision actually cited, resolved against the record the
 * agent perceived. `evidenceRefs` and `documents[].type` share a key, so the
 * provenance link is already in the data — it just wasn't being followed.
 */
const criteriaResults = computed(() => {
  const results = output.value.criteriaResults;
  return Array.isArray(results) ? (results as CriterionResult[]) : [];
});

const citations = computed(() => {
  const refs = output.value.evidenceRefs;
  if (!Array.isArray(refs)) return [];
  return refs.filter((ref): ref is string => typeof ref === "string");
});

/**
 * Where else in this run the operator's correction applies.
 *
 * Shown on the corrected decision rather than as a toast when it lands: it is
 * a property of the correction, not a one-time notification, and a reviewer
 * opening this step a week later should see the same thing the operator did.
 */
const generalization = computed(() => {
  if (!props.event || props.event.actor !== "human" || !props.events)
    return null;
  const disputed = output.value.disputedCriterion;
  return generalizeCorrection(
    props.events,
    props.event.vendorId,
    typeof disputed === "string" ? disputed : undefined,
  );
});

/**
 * The conversation this correction came out of, if there was one.
 *
 * Reasoning prose says *what* the operator concluded; this says how they got
 * there — including what the agent argued back before it conceded. On a record
 * someone may read a quarter later, that's the difference between a decision
 * and a defensible one.
 */
const challengeTranscript = computed(() => {
  const transcript = output.value.challengeTranscript;
  if (!Array.isArray(transcript)) return [];
  return transcript.filter(
    (turn): turn is ChallengeMessage =>
      !!turn &&
      typeof turn === "object" &&
      typeof (turn as ChallengeMessage).content === "string",
  );
});

/** Empty-thread prompts — contextual to the open decide step. */
const challengeStarters = computed(() => {
  const items: string[] = [];
  const failed = criteriaResults.value.find((r) => r.status === "unmet");
  if (failed?.criterion) {
    items.push(`Why did you mark "${failed.criterion}" as unmet?`);
  } else {
    const criteria = (input.value.criteria as string[] | undefined) ?? [];
    if (criteria[0]) {
      items.push(`How did you evaluate: ${criteria[0]}`);
    }
  }
  if (citations.value[0]) {
    items.push(
      `Why wasn't ${documentLabel(citations.value[0])} weighed more heavily?`,
    );
  }
  items.push("Why wasn't this evidence weighed?");
  return [...new Set(items)].slice(0, 3);
});

// Defaults open on every step — the evidence a reviewer needs, not an aside
// to click open — but stays a <details> so it can still be collapsed by hand.
const documentsOpen = ref(true);
const highlightedDoc = ref<string | null>(null);

watch(
  () => props.event?.id,
  () => {
    documentsOpen.value = true;
    highlightedDoc.value = null;
  },
  { immediate: true },
);

async function showCitation(type: string) {
  documentsOpen.value = true;
  highlightedDoc.value = type;
  await nextTick();
  document.getElementById(`doc-${type}`)?.scrollIntoView({ block: "nearest" });
}

/** Nuxt UI's Select rejects an empty-string item value, so "no specific
 *  criterion" needs its own sentinel rather than ''. */
const NO_CRITERION = "__other__";

const disputedCriterionOptions = computed(() => {
  const criteria = (input.value.criteria as string[] | undefined) ?? [];
  return [
    { label: "Other / general", value: NO_CRITERION },
    ...criteria.map((c) => ({ label: c, value: c })),
  ];
});

/**
 * "Step 2 of 4" — the phase's column position, not a count of how many times
 * the loop has run. Used to read `Step {{ event.sequence }} of 4`, which was
 * true only while a vendor ran the loop exactly once: a compensating
 * correction appends a second pass, and that rendered as "Step 7 of 4".
 */
const stepLabel = computed(() => {
  if (!props.event) return "";
  const step = columnFor(props.event.phase) + 1;
  return `Step ${step} of ${PHASE_SEQUENCE.length}`;
});

/** What an act did, in a phrase — for naming it before it gets reversed. */
function actSummary(event: TraceEvent): string {
  const action = (event.output as { action?: unknown } | null)?.action;
  if (action === "access-revoked") return "Access was revoked";
  if (action === "access-restored") return "Access was restored";
  return "Access was left unchanged";
}

/** The act this one reverses, when the operator is looking at a compensation. */
const reverses = computed(() => {
  if (!props.event?.compensates || !props.events) return null;
  return props.events.find((e) => e.id === props.event!.compensates) ?? null;
});

/** True when correcting this decision would reverse something already done. */
const priorAct = computed(() => {
  if (!props.event || props.event.phase !== "decide" || !props.events)
    return null;
  return correctionContext(props.events, props.event).priorAct;
});

const confidenceValue = computed(() => {
  const value = output.value.confidence;
  return typeof value === "number" ? value : null;
});

const confidenceBadge = computed(() =>
  confidenceValue.value !== null ? confidenceTone(confidenceValue.value) : null,
);

watch(
  () => props.replay.isEditing.value,
  async (editing) => {
    if (editing) {
      await nextTick();
      textarea.value?.textareaRef?.focus();
    }
  },
);

/**
 * The outcome this decision currently carries — where the form opens.
 *
 * A correction that changes only the reasoning is a real and common intent, so
 * "leave it alone" has to mean "keep what stands". The alternative, which is
 * what shipped, is a form whose outcome is a constant the operator never chose.
 */
const currentRecommendation = computed<Recommendation>(() => {
  const value = output.value.recommendation;
  return isRecommendation(value) ? value : "retain";
});

/** Retain / revoke, in the operator's words, from the policy's own two. */
const outcomeOptions = computed(() =>
  RECOMMENDATIONS.map((value) => ({
    label: recommendationLabel(value),
    value,
  })),
);

/** What the correction would do to the action that already ran, if one did. */
const outcomeEffect = computed(() => {
  if (!priorAct.value) return "none";
  return actEffect(priorAct.value) === props.replay.context.value.recommendation
    ? "unchanged"
    : "reversed";
});

/** The verb the submit button can honestly use. */
const submitLabel = computed(() => {
  if (!priorAct.value) return "Correct and replay";
  return outcomeEffect.value === "unchanged"
    ? "Correct the reasoning"
    : "Correct and reverse";
});

/**
 * The radio group's own items are built from `RECOMMENDATIONS`, so the value
 * coming back is always one of them — but `URadioGroup` types its emit as the
 * generic acceptable-value union, so the narrowing has to happen here rather
 * than being asserted away at the call site.
 */
function pickRecommendation(value: unknown) {
  if (isRecommendation(value)) props.replay.setRecommendation(value);
}

function startEditing() {
  if (props.event)
    props.replay.edit(props.event.id, currentRecommendation.value);
}

/**
 * One entry point, two destinations. With a model configured the operator
 * argues first and the form is one click further in; without one — or on a
 * decision the agent didn't make — they land straight on the form. The button
 * never promises a conversation that cannot happen.
 */
function startCorrection() {
  if (!props.event) return;
  if (canDiscuss.value)
    props.replay.discuss(props.event.id, currentRecommendation.value);
  else props.replay.edit(props.event.id, currentRecommendation.value);
}

const correctionIdle = computed(
  () => !props.replay.isEditing.value && !props.replay.isDiscussing.value,
);

/** The correction machine is session-scoped; only show its UI on the step it
 *  was opened for. Navigation resets the machine, but this guards the frame
 *  between a selection change and the watcher firing. */
const isCorrectionTarget = computed(
  () =>
    !props.replay.context.value.eventId ||
    props.replay.context.value.eventId === props.event?.id,
);

function viewCurrentStep() {
  if (!props.event?.supersededBy || !props.events) return;
  const replacement = props.events.find(
    (e) => e.id === props.event!.supersededBy,
  );
  if (replacement) emit("select", replacement);
}

/**
 * The documents the operator is citing for their own correction.
 *
 * Picked from the perceived record rather than uploaded: a file attached at
 * correction time was, by definition, not in the record this run evaluated,
 * and the one thing a debugger must not do is edit what the agent saw. The
 * refs share a key space with the agent's `evidenceRefs`, so a corrected
 * decision renders the same clickable chips as an agent one.
 */
function toggleEvidence(type: string) {
  const current = props.replay.context.value.evidenceRefs;
  const next = current.includes(type)
    ? current.filter((ref) => ref !== type)
    : [...current, type];
  props.replay.change(
    props.replay.context.value.reasoning,
    props.replay.context.value.disputedCriterion,
    next,
  );
}

const { slideUp } = useMotionPresets();
</script>

<template>
  <div class="p-4 space-y-4 text-sm">
    <p v-if="!event" class="text-muted">
      Click a step in the graph or pick a vendor to see its evidence and
      reasoning.
    </p>

    <template v-else>
      <div
        v-motion
        :key="event.id"
        :initial="slideUp.initial"
        :enter="slideUp.enter"
        class="space-y-4"
      >
        <!--
          One header, not three. The banner, the phase heading and the decision
          line each used to restate the same sentence within 200px of each
          other; this states it once and hangs the status, the step, the
          confidence and the action off it. Same structure whether or not a
          human is being asked, so the layout doesn't jump between vendors —
          only the tone changes.
        -->
        <div
          :data-testid="needsReview ? 'review-banner' : undefined"
          class="rounded-panel border px-4 py-3 space-y-3"
          :class="
            needsReview
              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40'
              : 'border-default bg-muted'
          "
        >
          <div class="min-w-0 space-y-1.5">
            <p
              data-testid="decision-heading"
              class="flex w-full items-center gap-1.5 text-xs font-semibold tracking-wide"
            >
              <span class="uppercase">{{ event.phase }}</span>
              <span aria-hidden="true" class="text-muted">·</span>
              <UiStatusBadge
                variant="pill"
                :status="stepStatus"
                :label="stepStatusTone.label"
              />
              <span class="ml-auto text-muted">{{ stepLabel }}</span>
            </p>

            <h2 class="text-xs py-1">
              {{ headline }}
            </h2>

            <p class="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
              <UiStatusBadge
                v-if="confidenceBadge"
                data-testid="confidence-badge"
                variant="plain"
                :label="confidenceBadge.label"
                :tone="confidenceBadge.text"
                :icon="confidenceBadge.icon"
              />
              <span v-if="confidenceBadge" aria-hidden="true">·</span>
              <span class="truncate">{{ vendorName }}</span>
              <template v-if="event.actor === 'human'">
                <span aria-hidden="true">·</span>
                <span
                  :class="
                    event.actor === 'human'
                      ? 'font-medium text-cobalt-600 dark:text-cobalt-300'
                      : ''
                  "
                >
                  {{
                    event.actor === "human" ? "Corrected by an operator" : ""
                  }}
                </span>
                <span aria-hidden="true">·</span>
                <span>{{ displayLocalTime(event.createdAt) }}</span>
              </template>
            </p>
          </div>

          <div v-if="correctable && correctionIdle" class="flex justify-end">
            <UButton
              :data-testid="
                needsReview ? 'start-correction' : 'start-challenge'
              "
              :icon="
                canDiscuss ? 'i-lucide-messages-square' : 'i-lucide-pencil'
              "
              :variant="needsReview ? 'solid' : 'outline'"
              :color="needsReview ? 'primary' : 'neutral'"
              size="sm"
              class="shrink-0"
              @click="startCorrection"
            >
              {{ canDiscuss ? "Challenge agent" : "Correct this decision" }}
            </UButton>
          </div>
        </div>

        <!--
          A compensating act, pointed back at what it reverses. Without this the
          live path reads perceive → act with no decision between them, because
          the decision that caused the act is superseded — this is the link that
          answers "why was access cut, and what became of it?".
        -->
        <UAlert
          v-if="reverses"
          color="warning"
          variant="subtle"
          icon="i-lucide-undo-2"
          title="Reverses an earlier action"
        >
          <template #description>
            <p class="max-w-[70ch]">
              {{ actSummary(reverses) }} on {{ formatDay(reverses.createdAt) }}.
              That action stays on the record — it happened.
            </p>
            <UButton
              size="xs"
              variant="link"
              class="mt-1 px-0"
              icon="i-lucide-arrow-up-left"
              @click="emit('select', reverses)"
            >
              View the action this reverses
            </UButton>
          </template>
        </UAlert>

        <UAlert
          v-if="event.supersededBy"
          color="warning"
          variant="subtle"
          title="Superseded"
        >
          <template #description>
            <p>
              A later correction replaced this step. It stays on the record.
            </p>
            <UButton
              size="xs"
              variant="link"
              color="warning"
              class="mt-2"
              data-testid="view-current-step"
              @click="viewCurrentStep"
            >
              View current step
            </UButton>
          </template>
        </UAlert>

        <section v-if="output.reasoning" class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wide text-muted">
            Rationale
          </h3>

          <!-- Capped measure: unconstrained, this ran the full ~1450px panel
               width, which is roughly three times a readable line. -->
          <p class="max-w-[70ch] leading-relaxed">{{ output.reasoning }}</p>

          <p v-if="output.disputedCriterion" class="text-xs text-primary">
            Overrides the agent on: {{ output.disputedCriterion }}
          </p>

          <!-- The decision names the documents it relied on; make them the
               way into the record rather than something to go hunting for. -->
          <div
            v-if="citations.length"
            class="flex flex-wrap items-center gap-1.5 text-xs"
          >
            <span class="text-muted">Based on</span>
            <button
              v-for="ref in citations"
              :key="ref"
              type="button"
              :data-testid="`citation-${ref}`"
              class="inline-flex items-center gap-1 rounded-[--ui-radius] border border-default px-1.5 py-0.5 text-primary hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="showCitation(ref)"
            >
              <UIcon
                name="i-lucide-paperclip"
                class="size-3 shrink-0"
                aria-hidden="true"
              />
              {{ documentLabel(ref) }}
            </button>
          </div>
        </section>

        <section v-if="input.policy" class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wide text-muted">
            Policy check
          </h3>

          <!-- The evaluated criteria read as one unit on their own surface;
               loose in the stream they were indistinguishable from the
               rationale above and the documents below. -->
          <div
            class="rounded-panel border border-default bg-muted p-3 space-y-2"
          >
            <p class="text-xs text-muted">
              Checked against
              <span class="text-default font-medium">
                {{ policyLabel(input.policy as string) }}
              </span>
              <template v-if="criteriaResults.length">
                ·
                <span class="text-default font-medium">
                  {{ criteriaSummary(criteriaResults) }}
                </span>
              </template>
            </p>

            <!-- Which line of the policy actually failed, and on what evidence.
                 Three neutral bullets left the reader to work that out for
                 themselves from the prose above. -->
            <ul
              v-if="criteriaResults.length"
              class="space-y-2"
              data-testid="criteria-results"
            >
              <li
                v-for="result in criteriaResults"
                :key="result.criterion"
                class="flex gap-2"
              >
                <UIcon
                  :name="criterionStatusIcon(result.status)"
                  class="size-3.5 shrink-0 mt-0.5"
                  :class="criterionStatusTone(result.status)"
                  aria-hidden="true"
                />
                <div class="min-w-0 space-y-0.5">
                  <!-- The status tag gets its own line: trailing the criterion
                       sentence, an uppercase MET/NOT MET collided with the
                       prose and was easy to attach to the wrong clause. -->
                  <p
                    class="text-xs uppercase font-semibold tracking-wide"
                    :class="criterionStatusTone(result.status)"
                  >
                    {{ criterionStatusLabel(result.status) }}
                  </p>
                  <p class="text-xs">{{ result.criterion }}</p>
                  <p class="text-xs text-muted">{{ result.note }}</p>
                </div>
              </li>
            </ul>

            <!-- A human correction carries no per-criterion evaluation of its
                 own, so fall back to the policy as written. -->
            <ul
              v-else-if="input.criteria"
              class="text-xs list-disc list-inside space-y-0.5 text-muted"
            >
              <li v-for="c in input.criteria as string[]" :key="c">{{ c }}</li>
            </ul>
          </div>
        </section>

        <!-- The compliance record the decision was made against. Was a raw
             JSON dump of the event input, which duplicated the criteria above
             and buried the documents that actually decide the outcome. Defaults
             open on every step (see `documentsOpen`) but stays a <details> —
             collapsing it is still one click, it just isn't the resting state. -->
        <details
          v-if="documents.length"
          :open="documentsOpen"
          class="details-animate"
          data-testid="documents"
        >
          <summary
            class="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted rounded-[--ui-radius] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <!-- Rotation keyed off the element's own `open`, not `documentsOpen`:
                 that ref only ever writes to `:open`, so a native click on the
                 summary would leave a ref-driven chevron pointing the wrong way. -->
            <UIcon
              name="i-lucide-chevron-right"
              class="size-3.5 shrink-0 transition-transform duration-200 [details[open]_&]:rotate-90"
              aria-hidden="true"
            />
            Documents on file ({{ documents.length }})
          </summary>
          <!-- `divide-y` owns the line between entries — and in this Tailwind
               build it draws that line as each item's own *bottom* edge (all
               but the last child), not the next item's top edge. Each `<li>`
               below claims only its side and top edges, never bottom, so its
               own border-colour can't land on the same property as the
               divider's and win the cascade — which is what a plain `border`
               (every side, `border-b` included) did: it painted every edge
               transparent at rest and silently erased the line under it. -->
          <ul class="mt-2 divide-y divide-default">
            <li
              v-for="doc in documents"
              :id="`doc-${doc.type}`"
              :key="doc.type"
              class="rounded-[--ui-radius] border-x border-t px-3 py-2 transition-colors duration-200"
              :class="
                highlightedDoc === doc.type
                  ? 'bg-elevated border-x-border-accented border-t-border-accented'
                  : 'border-x-transparent border-t-transparent'
              "
            >
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-xs font-medium">{{
                  documentLabel(doc.type)
                }}</span>
                <span
                  class="text-xs uppercase font-semibold tracking-wide shrink-0"
                  :class="documentStatusTone(doc.status)"
                >
                  {{ documentStatusLabel(doc.status) }}
                </span>
              </div>
              <p v-if="documentDate(doc)" class="text-xs text-muted">
                {{ documentDate(doc) }}
              </p>
              <p v-if="doc.note" class="text-xs text-muted">{{ doc.note }}</p>
            </li>
          </ul>
        </details>

        <!-- Still a debugger: the exact payload stays one click away. -->
        <details v-if="event.input" class="details-animate">
          <!-- `text-muted`, not `text-dimmed`: dimmed is a decorative token
               (main.css says so) and measures 2.94:1 as text. -->
          <summary
            class="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center gap-1 text-xs text-muted rounded-[--ui-radius] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <UIcon
              name="i-lucide-chevron-right"
              class="size-3.5 shrink-0 transition-transform duration-200 [details[open]_&]:rotate-90"
              aria-hidden="true"
            />
            Raw event data
          </summary>
          <pre
            class="mt-2 rounded-panel border border-default bg-muted p-3 text-xs font-mono whitespace-pre-wrap overflow-x-auto"
            >{{ rawEventData }}</pre>
        </details>

        <!--
          What the operator just taught the agent, applied to the rest of the
          run. Never acts on it: each match is a vendor to open and decide
          about, one at a time. Bulk-applying one human's judgement across a
          dataset is the unsupervised action this product argues against.
        -->
        <div
          v-if="generalization"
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
                    <!-- The distinction that matters: one of these already
                         changed the world, the other is still waiting. -->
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

        <!--
          How the operator got here, not just what they concluded. Collapsed by
          default — it's provenance for someone auditing the decision later,
          not part of reading it now.
        -->
        <details v-if="challengeTranscript.length" class="group">
          <summary
            class="flex cursor-pointer items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"
          >
            <UIcon
              name="i-lucide-chevron-right"
              class="size-3.5 shrink-0 transition-transform duration-200 [details[open]_&]:rotate-90"
              aria-hidden="true"
            />
            Corrected after a {{ challengeTranscript.length }}-turn challenge
          </summary>
          <div
            class="mt-2 rounded-panel border border-default bg-muted p-3 space-y-3"
          >
            <!-- Said rather than left to be inferred: a thread that ran past the
                 cap is stored from its tail, so the argument on the record may
                 not start where the argument did. -->
            <p
              v-if="challengeTranscript.length >= MAX_CHALLENGE_TURNS"
              class="max-w-[70ch] text-xs text-muted"
            >
              This challenge ran past the {{ MAX_CHALLENGE_TURNS }}-message
              limit. Only the most recent {{ MAX_CHALLENGE_TURNS }} were kept —
              earlier turns are not on the record.
            </p>
            <DebuggerChallengeMessage
              v-for="(turn, index) in challengeTranscript"
              :key="index"
              :role="turn.role"
              :content="turn.content"
              :created-at="turn.createdAt"
            />
          </div>
        </details>

        <div
          v-if="
            challengeable && isCorrectionTarget && replay.isDiscussing.value
          "
          class="border-t border-default pt-4"
        >
          <DebuggerChallengeThread
            :replay="replay"
            :documents="documents"
            :starters="challengeStarters"
          />
        </div>

        <div
          v-if="correctable && isCorrectionTarget && replay.isEditing.value"
          class="border-t border-default pt-4 space-y-2"
        >
          <div class="space-y-2">
            <!--
              Stated where the operator would otherwise wonder what happened to
              the conversation, rather than as a global banner. The correction
              path is fully functional without a key; only the argument is
              missing.
            -->
            <p v-if="!challengeEnabled" class="max-w-[70ch] text-xs text-muted">
              Arguing with the agent needs a model API key (<code
                class="font-mono"
                >GROQ_API_KEY</code
              >). Correcting the decision directly works without one.
            </p>
            <!-- The other reason there's no conversation here, and the one a key
                 can't fix: this decision is the operator's own. -->
            <p
              v-else-if="!challengeable"
              class="max-w-[70ch] text-xs text-muted"
            >
              This decision is an operator correction, not the agent's — there
              is nothing for it to defend. Correcting it again supersedes it.
            </p>

            <!--
              Said before the operator commits, not after. This decision already
              ran, so correcting it doesn't re-run anything — it issues a second
              action that reverses the first, and the first stays on the record.
              An operator who thinks they're editing a draft should find out
              here rather than from the audit trail.
            -->
            <UAlert
              v-if="priorAct"
              :color="outcomeEffect === 'reversed' ? 'warning' : 'neutral'"
              variant="subtle"
              icon="i-lucide-undo-2"
              title="This decision already ran"
            >
              <template #description>
                <!-- Follows the outcome selected below rather than describing one
                     branch of it. Keeping the outcome runs nothing, and an
                     operator should not have to submit to find that out. -->
                <p v-if="outcomeEffect === 'reversed'" class="max-w-[70ch]">
                  {{ actSummary(priorAct) }} on
                  {{ formatDay(priorAct.createdAt) }}. Changing the outcome
                  issues a compensating action to reverse it — the original
                  stays on the record, and the time in between isn’t undone.
                </p>
                <p v-else class="max-w-[70ch]">
                  {{ actSummary(priorAct) }} on
                  {{ formatDay(priorAct.createdAt) }}, and this correction keeps
                  that outcome — so nothing runs again. The reasoning on the
                  record changes; the action already taken stands.
                </p>
              </template>
            </UAlert>

            <URadioGroup
              :model-value="replay.context.value.recommendation"
              :items="outcomeOptions"
              orientation="horizontal"
              legend="What should the outcome be?"
              :disabled="replay.isSubmitting.value"
              :ui="{ legend: 'text-xs font-medium' }"
              @update:model-value="pickRecommendation"
            />

            <label v-if="disputedCriterionOptions.length > 1" class="block">
              <span class="text-xs font-medium"
                >Which requirement did the agent get wrong?</span
              >
              <USelect
                class="mt-1 w-full"
                :items="disputedCriterionOptions"
                :model-value="
                  replay.context.value.disputedCriterion || NO_CRITERION
                "
                :disabled="replay.isSubmitting.value"
                @update:model-value="
                  replay.change(
                    replay.context.value.reasoning,
                    $event === NO_CRITERION ? '' : $event,
                  )
                "
              />
            </label>

            <label class="block">
              <span class="text-xs font-medium">Why is the agent wrong?</span>
              <UTextarea
                ref="textarea"
                :rows="4"
                class="mt-1 w-full"
                :model-value="replay.context.value.reasoning"
                :disabled="replay.isSubmitting.value"
                @update:model-value="
                  replay.change($event, replay.context.value.disputedCriterion)
                "
              />
            </label>

            <!-- Toggles styled as the citation chips they become, over the
                 record the run actually perceived. Optional: an operator can
                 overrule the agent on judgement alone, and a required field
                 here would push them to cite something to get past it. -->
            <fieldset v-if="documents.length" class="space-y-1.5">
              <legend class="text-xs font-medium">
                Which documents are you relying on?
                <span class="text-muted font-normal">(optional)</span>
              </legend>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="doc in documents"
                  :key="doc.type"
                  type="button"
                  :data-testid="`evidence-toggle-${doc.type}`"
                  :aria-pressed="
                    replay.context.value.evidenceRefs.includes(doc.type)
                  "
                  :disabled="replay.isSubmitting.value"
                  class="inline-flex items-center gap-1 rounded-[--ui-radius] border px-1.5 py-0.5 text-xs transition-colors duration-200 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  :class="
                    replay.context.value.evidenceRefs.includes(doc.type)
                      ? 'border-primary text-primary bg-elevated'
                      : 'border-default text-muted hover:bg-elevated'
                  "
                  @click="toggleEvidence(doc.type)"
                >
                  <UIcon
                    :name="
                      replay.context.value.evidenceRefs.includes(doc.type)
                        ? 'i-lucide-check'
                        : 'i-lucide-paperclip'
                    "
                    class="size-3 shrink-0"
                    aria-hidden="true"
                  />
                  {{ documentLabel(doc.type) }}
                </button>
              </div>
            </fieldset>

            <div class="flex gap-2">
              <UButton
                size="sm"
                icon="i-lucide-check"
                :loading="replay.isSubmitting.value"
                :disabled="!replay.context.value.reasoning.trim()"
                @click="replay.submit()"
              >
                {{ submitLabel }}
              </UButton>
              <!-- "Back" rather than "Cancel" when a conversation is waiting
                   behind this form — cancel implies the thread is discarded,
                   and it isn't. -->
              <UButton
                size="sm"
                variant="ghost"
                :icon="
                  replay.thread.value.length
                    ? 'i-lucide-arrow-left'
                    : 'i-lucide-x'
                "
                :disabled="replay.isSubmitting.value"
                @click="replay.cancel()"
              >
                {{
                  replay.thread.value.length
                    ? "Back to the conversation"
                    : "Cancel"
                }}
              </UButton>
            </div>
          </div>
        </div>

        <UAlert
          v-if="isCorrectionTarget && replay.failure.value"
          v-motion
          :initial="slideUp.initial"
          :enter="slideUp.enter"
          color="error"
          variant="solid"
          :title="replay.failure.value.message"
        >
          <template #description>
            <div class="flex gap-2 mt-2">
              <UButton
                v-if="replay.canRetry.value"
                size="xs"
                icon="i-lucide-refresh-cw"
                @click="replay.retry()"
              >
                Try again
              </UButton>
              <UButton
                size="xs"
                variant="ghost"
                icon="i-lucide-x"
                @click="replay.dismiss()"
              >
                Dismiss
              </UButton>
            </div>
          </template>
        </UAlert>
      </div>
    </template>
  </div>
</template>
