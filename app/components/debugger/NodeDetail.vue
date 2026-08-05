<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'

const props = defineProps<{
  event: TraceEvent | null
  /** Correction machine, from useReplay. */
  replay: ReturnType<typeof useReplay>
}>()

const textarea = ref<{ textareaRef: HTMLTextAreaElement | null } | null>(null)

const correctable = computed(
  () => props.event?.phase === 'decide' && props.event.status === 'blocked',
)

const output = computed(() => (props.event?.output ?? {}) as Record<string, unknown>)
const input = computed(() => (props.event?.input ?? {}) as Record<string, unknown>)

const evidenceOpen = computed(
  () => props.event?.status === 'blocked' && props.event?.phase === 'decide',
)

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

const confidenceLabel = computed(() => {
  const value = output.value.confidence
  if (value == null) return null
  return `${value} confidence`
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
        v-if="correctable"
        data-testid="review-banner"
        class="rounded-panel border border-error bg-red-50 dark:bg-red-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div class="space-y-0.5 min-w-0">
          <p class="font-semibold truncate">{{ event.vendorId }}</p>
          <p class="text-xs text-muted">
            <span class="font-medium text-default">{{ output.recommendation }}</span>
            <template v-if="confidenceLabel">
              ·
              <UiStatusBadge
                data-testid="confidence-badge"
                variant="plain"
                :label="confidenceLabel"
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
          <h2 class="font-semibold capitalize">
            {{ event.phase }} — {{ event.status }}
          </h2>
          <p class="text-xs text-muted font-mono">
            {{ event.vendorId }} · seq {{ event.sequence }} · {{ event.actor }}
          </p>
          <p class="text-xs text-muted">
            {{ new Date(event.createdAt).toLocaleString() }}
          </p>
        </div>

        <UAlert
          v-if="event.supersededBy"
          color="warning"
          variant="subtle"
          title="Superseded"
          description="A later correction replaced this step. It stays on the record."
        />

        <div v-if="output.recommendation" class="space-y-1">
          <div class="flex flex-wrap gap-2 items-baseline">
            <span class="font-semibold">{{ output.recommendation }}</span>
            <UiStatusBadge
              v-if="confidenceLabel && !correctable"
              data-testid="confidence-badge"
              variant="plain"
              :label="confidenceLabel"
              :status="event.status === 'blocked' ? 'blocked' : 'done'"
              :tone="event.status === 'blocked' ? undefined : 'text-muted'"
            />
          </div>
          <p>{{ output.reasoning }}</p>
          <p v-if="output.disputedCriterion" class="text-xs text-primary">
            corrects: {{ output.disputedCriterion }}
          </p>
        </div>

        <div v-else-if="output.summary">
          <p>{{ output.summary }}</p>
        </div>

        <div v-if="input.policy" class="space-y-1">
          <p class="text-xs font-medium text-muted">
            Policy: <span class="text-default">{{ input.policy }}</span>
          </p>
          <ul v-if="input.criteria" class="text-xs list-disc list-inside space-y-0.5">
            <li v-for="c in input.criteria as string[]" :key="c">{{ c }}</li>
          </ul>
        </div>

        <details v-if="event.input" :open="evidenceOpen">
          <summary class="cursor-pointer text-xs text-muted">Evidence</summary>
          <pre class="text-xs whitespace-pre-wrap mt-2">{{ event.input }}</pre>
        </details>

        <div v-if="correctable && replay.isEditing.value" class="border-t pt-3 space-y-2">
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
