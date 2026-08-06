<script setup lang="ts">
import type { CriterionResult, TraceEvent } from '~~/shared/types/events'
import type { PerceivedRecord } from '~~/shared/utils/events'

const props = defineProps<{
  event: TraceEvent | null
  /** Correction machine, from useReplay. */
  replay: ReturnType<typeof useReplay>
  /** The vendor record as this run's perceive step captured it. */
  record?: PerceivedRecord | null
}>()

const textarea = ref<{ textareaRef: HTMLTextAreaElement | null } | null>(null)

const needsReview = computed(
  () => props.event?.phase === 'decide' && props.event.status === 'blocked',
)

// Any decide event not already replaced by a later correction can be
// challenged, regardless of confidence or status — the server enforces only
// phase and not-already-superseded (see planCorrection in shared/utils/replay.ts).
const challengeable = computed(
  () => props.event?.phase === 'decide' && !props.event.supersededBy,
)

const output = computed(() => (props.event?.output ?? {}) as Record<string, unknown>)
const input = computed(() => (props.event?.input ?? {}) as Record<string, unknown>)

const { nodeTone } = useStatusTone()

const vendorName = computed(() => props.record?.name ?? props.event?.vendorId ?? '')
const documents = computed(() => props.record?.documents ?? [])

/** The decision, with the access it applies to — not a bare verb. */
const decisionHeadline = computed(() => {
  const recommendation = output.value.recommendation
  if (typeof recommendation !== 'string') return null
  return recommendationSentence(recommendation, props.record?.accessScope ?? [])
})

/**
 * The documents this decision actually cited, resolved against the record the
 * agent perceived. `evidenceRefs` and `documents[].type` share a key, so the
 * provenance link is already in the data — it just wasn't being followed.
 */
const criteriaResults = computed(() => {
  const results = output.value.criteriaResults
  return Array.isArray(results) ? (results as CriterionResult[]) : []
})

const citations = computed(() => {
  const refs = output.value.evidenceRefs
  if (!Array.isArray(refs)) return []
  return refs.filter((ref): ref is string => typeof ref === 'string')
})

const documentsOpen = ref(false)
const highlightedDoc = ref<string | null>(null)

// Open the record automatically on the decision that needs a human — that's
// the one moment the reviewer is being asked to check the evidence.
watch(
  () => props.event?.id,
  () => {
    documentsOpen.value = needsReview.value
    highlightedDoc.value = null
  },
  { immediate: true },
)

async function showCitation(type: string) {
  documentsOpen.value = true
  highlightedDoc.value = type
  await nextTick()
  document.getElementById(`doc-${type}`)?.scrollIntoView({ block: 'nearest' })
}

/** Nuxt UI's Select rejects an empty-string item value, so "no specific
 *  criterion" needs its own sentinel rather than ''. */
const NO_CRITERION = '__other__'

const disputedCriterionOptions = computed(() => {
  const criteria = (input.value.criteria as string[] | undefined) ?? []
  return [
    { label: 'Other / general', value: NO_CRITERION },
    ...criteria.map((c) => ({ label: c, value: c })),
  ]
})

const confidence = computed(() => {
  const value = output.value.confidence
  return typeof value === 'number' ? confidenceLabel(value) : null
})

watch(
  () => props.replay.isEditing.value,
  async (editing) => {
    if (editing) {
      await nextTick()
      textarea.value?.textareaRef?.focus()
    }
  },
)

function startEditing() {
  if (props.event) props.replay.edit(props.event.id)
}

const { slideUp } = useMotionPresets()
</script>

<template>
  <div class="p-5 space-y-3 text-sm">
    <p v-if="!event" class="text-muted">
      Click a step in the graph or pick a vendor to see its evidence and reasoning.
    </p>

    <template v-else>
      <div
        v-if="needsReview"
        data-testid="review-banner"
        class="rounded-panel border border-error bg-red-50 dark:bg-red-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div class="space-y-0.5 min-w-0">
          <p class="font-semibold truncate">{{ vendorName }}</p>
          <p class="text-xs text-muted">
            <span class="font-medium text-default">{{ decisionHeadline }}</span>
            <template v-if="confidence">
              ·
              <UiStatusBadge
                data-testid="confidence-badge"
                variant="plain"
                :label="confidence"
                status="blocked"
              />
            </template>
          </p>
        </div>
        <UButton
          v-if="!replay.isEditing.value"
          data-testid="start-correction"
          icon="i-lucide-pencil"
          size="sm"
          class="shrink-0"
          @click="startEditing"
        >
          Correct this decision
        </UButton>
      </div>

      <div
        v-motion
        :key="event.id"
        :initial="slideUp.initial"
        :enter="slideUp.enter"
        class="space-y-3"
      >
        <div>
          <h2 class="font-semibold">
            <span class="capitalize">{{ event.phase }}</span> ·
            <!-- first-letter, not `capitalize`: that would render the
                 multi-word label as "Needs Attention". -->
            <span class="first-letter:uppercase">{{ nodeTone(event.status).label }}</span>
          </h2>
          <p class="text-xs text-muted">
            {{ vendorName }} · Step {{ event.sequence }} of 4 ·
            {{ event.actor === 'human' ? 'Corrected by an operator' : AGENT_NAME }}
          </p>
          <p class="text-xs text-muted">{{ formatTimestamp(event.createdAt) }}</p>
        </div>

        <UAlert
          v-if="event.supersededBy"
          color="warning"
          variant="subtle"
          title="Superseded"
          description="A later correction replaced this step. It stays on the record."
        />

        <div v-if="output.recommendation" class="space-y-2">
          <div class="flex flex-wrap gap-2 items-baseline">
            <span class="font-semibold">{{ decisionHeadline }}</span>
            <UiStatusBadge
              v-if="confidence && !needsReview"
              data-testid="confidence-badge"
              variant="plain"
              :label="confidence"
              :status="event.status === 'blocked' ? 'blocked' : 'done'"
              :tone="event.status === 'blocked' ? undefined : 'text-muted'"
            />
            <UButton
              v-if="challengeable && !needsReview && !replay.isEditing.value"
              data-testid="start-challenge"
              variant="ghost"
              color="neutral"
              size="xs"
              icon="i-lucide-pencil"
              @click="startEditing"
            >
              Challenge this decision
            </UButton>
          </div>

          <p>{{ output.reasoning }}</p>

          <p v-if="output.disputedCriterion" class="text-xs text-primary">
            Overrides the agent on: {{ output.disputedCriterion }}
          </p>

          <!-- The decision names the documents it relied on; make them the
               way into the record rather than something to go hunting for. -->
          <div v-if="citations.length" class="flex flex-wrap items-baseline gap-1.5 text-xs">
            <span class="text-muted">Based on</span>
            <button
              v-for="ref in citations"
              :key="ref"
              type="button"
              :data-testid="`citation-${ref}`"
              class="inline-flex items-center gap-1 rounded border border-default px-1.5 py-0.5 text-primary hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="showCitation(ref)"
            >
              <UIcon name="i-lucide-paperclip" class="size-3 shrink-0" aria-hidden="true" />
              {{ documentLabel(ref) }}
            </button>
          </div>
        </div>

        <div v-else-if="output.summary">
          <p>{{ output.summary }}</p>
        </div>

        <div v-if="input.policy" class="space-y-1.5">
          <p class="text-xs font-medium text-muted">
            Checked against
            <span class="text-default">{{ policyLabel(input.policy as string) }}</span>
            <template v-if="criteriaResults.length">
              · <span class="text-default">{{ criteriaSummary(criteriaResults) }}</span>
            </template>
          </p>

          <!-- Which line of the policy actually failed, and on what evidence.
               Three neutral bullets left the reader to work that out for
               themselves from the prose above. -->
          <ul v-if="criteriaResults.length" class="space-y-1" data-testid="criteria-results">
            <li v-for="result in criteriaResults" :key="result.criterion" class="flex gap-1.5">
              <UIcon
                :name="criterionStatusIcon(result.status)"
                class="size-3.5 shrink-0 mt-0.5"
                :class="criterionStatusTone(result.status)"
                aria-hidden="true"
              />
              <div class="min-w-0">
                <p class="text-xs">
                  {{ result.criterion }}
                  <span
                    class="text-[10px] uppercase font-semibold"
                    :class="criterionStatusTone(result.status)"
                  >
                    · {{ criterionStatusLabel(result.status) }}
                  </span>
                </p>
                <p class="text-[11px] text-muted">{{ result.note }}</p>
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

        <!-- The compliance record the decision was made against. Was a raw
             JSON dump of the event input, which duplicated the criteria above
             and buried the documents that actually decide the outcome. -->
        <details v-if="documents.length" :open="documentsOpen" data-testid="documents">
          <summary class="cursor-pointer text-xs text-muted">
            Documents on file ({{ documents.length }})
          </summary>
          <ul class="mt-2 space-y-1">
            <li
              v-for="doc in documents"
              :id="`doc-${doc.type}`"
              :key="doc.type"
              class="rounded border px-2 py-1.5 transition-colors duration-200"
              :class="
                highlightedDoc === doc.type
                  ? 'border-primary ring-2 ring-primary'
                  : 'border-default'
              "
            >
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-xs font-medium">{{ documentLabel(doc.type) }}</span>
                <span
                  class="text-[10px] uppercase font-semibold shrink-0"
                  :class="documentStatusTone(doc.status)"
                >
                  {{ documentStatusLabel(doc.status) }}
                </span>
              </div>
              <p v-if="documentDate(doc)" class="text-[11px] text-muted">
                {{ documentDate(doc) }}
              </p>
              <p v-if="doc.note" class="text-[11px] text-muted">{{ doc.note }}</p>
            </li>
          </ul>
        </details>

        <!-- Still a debugger: the exact payload stays one click away. -->
        <details v-if="event.input">
          <!-- `text-muted`, not `text-dimmed`: dimmed is a decorative token
               (main.css says so) and measures 2.94:1 as text. -->
          <summary class="cursor-pointer text-xs text-muted">Raw event data</summary>
          <pre class="text-xs whitespace-pre-wrap mt-2">{{ event.input }}</pre>
        </details>

        <div v-if="challengeable && replay.isEditing.value" class="border-t pt-3 space-y-2">
          <div class="space-y-2">
            <label v-if="disputedCriterionOptions.length > 1" class="block">
              <span class="text-xs font-medium">Which requirement did the agent get wrong?</span>
              <USelect
                class="mt-1 w-full"
                :items="disputedCriterionOptions"
                :model-value="replay.context.value.disputedCriterion || NO_CRITERION"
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

            <div class="flex gap-2">
              <UButton
                size="sm"
                icon="i-lucide-check"
                :loading="replay.isSubmitting.value"
                :disabled="!replay.context.value.reasoning.trim()"
                @click="replay.submit()"
              >
                Correct and replay
              </UButton>
              <UButton
                size="sm"
                variant="ghost"
                icon="i-lucide-x"
                :disabled="replay.isSubmitting.value"
                @click="replay.cancel()"
              >
                Cancel
              </UButton>
            </div>
          </div>
        </div>

        <UAlert
          v-if="replay.failure.value"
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
              <UButton size="xs" variant="ghost" icon="i-lucide-x" @click="replay.dismiss()">
                Dismiss
              </UButton>
            </div>
          </template>
        </UAlert>
      </div>
    </template>
  </div>
</template>
