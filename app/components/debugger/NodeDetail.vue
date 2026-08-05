<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'

const props = defineProps<{
  event: TraceEvent | null
  /** Correction machine, from useReplay. */
  replay: ReturnType<typeof useReplay>
}>()

const textarea = ref<HTMLTextAreaElement | null>(null)

const correctable = computed(
  () => props.event?.phase === 'decide' && props.event.status === 'blocked',
)

const output = computed(() => (props.event?.output ?? {}) as Record<string, unknown>)

// Focus follows the action: opening the form should land the caret in it, not
// leave keyboard users hunting.
watch(
  () => props.replay.isEditing.value,
  async (editing) => {
    if (editing) {
      await nextTick()
      textarea.value?.focus()
    }
  },
)

function startEditing() {
  if (props.event) props.replay.edit(props.event.id)
}

const { slideUp } = useMotionPresets()
</script>

<template>
  <div class="p-4 space-y-3 text-sm">
    <p v-if="!event" class="text-muted">
      Select a step in the graph to see its evidence and reasoning.
    </p>

    <template v-else>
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
          <div class="flex gap-2 items-baseline">
            <span class="font-semibold">{{ output.recommendation }}</span>
            <span v-if="output.confidence" class="text-xs text-muted">
              {{ output.confidence }} confidence
            </span>
          </div>
          <p>{{ output.reasoning }}</p>
        </div>

        <div v-else-if="output.summary">
          <p>{{ output.summary }}</p>
        </div>

        <details v-if="event.input">
          <summary class="cursor-pointer text-xs text-muted">Evidence</summary>
          <pre class="text-xs whitespace-pre-wrap mt-2">{{ event.input }}</pre>
        </details>

        <!-- Correction -->
        <div v-if="correctable" class="border-t pt-3 space-y-2">
          <!--
            No `mode="out-in"`: it delays mounting the entering node until
            the leaving one finishes, which raced the focus-management watch
            below (nextTick resolved before the textarea existed in the DOM,
            silently dropping focus in vendor-audit.spec.ts). Default mode
            mounts both immediately, so the crossfade is visual-only.
          -->
          <Transition name="fade">
            <UButton
              v-if="!replay.isEditing.value"
              key="start"
              data-testid="start-correction"
              size="sm"
              @click="startEditing"
            >
              Correct this decision
            </UButton>

            <div v-else key="form" class="space-y-2">
              <label class="block">
                <span class="text-xs font-medium">Why is the agent wrong?</span>
                <textarea
                  ref="textarea"
                  rows="4"
                  class="mt-1 w-full border rounded p-2 text-sm"
                  :value="replay.context.value.reasoning"
                  :disabled="replay.isSubmitting.value"
                  @input="replay.change(($event.target as HTMLTextAreaElement).value)"
                />
              </label>

              <div class="flex gap-2">
                <UButton
                  size="sm"
                  :loading="replay.isSubmitting.value"
                  :disabled="!replay.context.value.reasoning.trim()"
                  @click="replay.submit()"
                >
                  Correct and replay
                </UButton>
                <UButton
                  size="sm"
                  variant="ghost"
                  :disabled="replay.isSubmitting.value"
                  @click="replay.cancel()"
                >
                  Cancel
                </UButton>
              </div>
            </div>
          </Transition>

          <!--
            `solid`, not `subtle`: axe-core measured subtle's error-on-tint
            title text at 3.3:1, short of the 4.5:1 AA floor. Solid's white-on-
            color text doesn't depend on a tint ratio holding up, and a failed
            correction is exactly the moment that deserves the stronger signal.
          -->
          <Transition name="fade">
            <UAlert
              v-if="replay.failure.value"
              color="error"
              variant="solid"
              :title="replay.failure.value.message"
            >
              <template #description>
                <div class="flex gap-2 mt-2">
                  <UButton
                    v-if="replay.canRetry.value"
                    size="xs"
                    @click="replay.retry()"
                  >
                    Try again
                  </UButton>
                  <UButton size="xs" variant="ghost" @click="replay.dismiss()">
                    Dismiss
                  </UButton>
                </div>
              </template>
            </UAlert>
          </Transition>
        </div>
      </div>
    </template>
  </div>
</template>
