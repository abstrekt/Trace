<script setup lang="ts">
/**
 * Arguing with a decision, in the panel that already shows its evidence.
 *
 * Scoped to the correction moment on purpose. The graph is how an operator
 * *sees* a run; this is how they argue with one step of it. Making chat the
 * navigation would trade the thing this product is for the thing it was built
 * against.
 *
 * Nothing here reaches the event log. The conversation is how the operator
 * arrives at the fields, and the structured form below is still what they
 * submit and sign — so a thread that goes nowhere leaves no trace, and one
 * that lands is preserved with the correction it produced.
 */
const props = defineProps<{
  /** Correction machine, from useReplay. */
  replay: ReturnType<typeof useReplay>;
  /** Documents the run perceived — chips resolve against these. */
  documents?: { type: string; [key: string]: unknown }[];
}>();

const draft = ref("");
const composer = ref<{ textareaRef: HTMLTextAreaElement | null } | null>(null);
const log = ref<HTMLElement | null>(null);

const thread = computed(() => props.replay.thread.value);
const suggestion = computed(() => props.replay.suggestion.value);
const asking = computed(() => props.replay.isAsking.value);
const error = computed(() => props.replay.threadError.value);

const canSend = computed(() => draft.value.trim().length > 0 && !asking.value);

/**
 * The thread is capped server-side at `MAX_CHALLENGE_TURNS` messages, kept
 * from the tail — so past the cap the agent stops seeing how the argument
 * opened, and so does the record the correction is stored on. That was
 * happening silently; an operator who thinks the agent still has their first
 * point is arguing with something that has forgotten it.
 */
const atTurnLimit = computed(() => thread.value.length >= MAX_CHALLENGE_TURNS);

function send() {
  if (!canSend.value) return;
  props.replay.message(draft.value.trim());
  draft.value = "";
}

/**
 * Enter sends, Shift+Enter breaks the line — the convention for a composer.
 * IME composition is excluded so committing a candidate doesn't submit
 * a half-typed message.
 */
function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  send();
}

/**
 * Focus returns to the composer when the agent finishes, so a keyboard user
 * can keep arguing without hunting for the field. Scroll follows the newest
 * turn.
 *
 * Watching `asking` rather than the thread length: the transition false←true
 * is the moment a reply landed, and it fires once per turn.
 */
watch(asking, async (isAsking, wasAsking) => {
  if (isAsking || !wasAsking) return;
  await nextTick();
  log.value?.scrollTo({ top: log.value.scrollHeight });
  composer.value?.textareaRef?.focus();
});

watch(
  () => thread.value.length,
  async () => {
    await nextTick();
    log.value?.scrollTo({ top: log.value.scrollHeight });
  },
);

onMounted(async () => {
  await nextTick();
  composer.value?.textareaRef?.focus();
});

const { slideUp } = useMotionPresets();
</script>

<template>
  <div class="space-y-3">
    <p class="text-xs font-semibold uppercase tracking-wide text-muted">
      Challenge this decision
    </p>

    <div
      v-if="thread.length"
      ref="log"
      role="log"
      aria-live="polite"
      aria-label="Challenge conversation"
      class="max-h-72 overflow-y-auto rounded-panel border border-default bg-muted p-3 space-y-3"
    >
      <div v-for="(entry, index) in thread" :key="index" class="space-y-1">
        <p class="text-xs font-semibold uppercase tracking-wide text-muted">
          {{ entry.role === "operator" ? "You" : AGENT_NAME }}
        </p>
        <p class="max-w-[70ch] whitespace-pre-wrap">{{ entry.content }}</p>
      </div>

      <p v-if="asking" class="flex items-center gap-1.5 text-xs text-muted">
        <UIcon
          name="i-lucide-loader-circle"
          class="size-3.5 animate-spin"
          aria-hidden="true"
        />
        {{ AGENT_NAME }} is reviewing its reasoning…
      </p>
    </div>

    <p v-if="atTurnLimit" class="max-w-[70ch] text-xs text-muted">
      This thread is at its {{ MAX_CHALLENGE_TURNS }}-message limit. From here
      the agent stops seeing the earliest turns, and only the most recent
      {{ MAX_CHALLENGE_TURNS }} are kept with the correction. Submit what you
      have, or make your point again in one message.
    </p>

    <p v-else class="max-w-[70ch] text-muted">
      Ask the agent why it decided this. It answers from the evidence it
      actually had — and will say so if it cannot see what you are describing.
    </p>

    <!--
      A failed turn, not a failed correction: the thread above is intact and the
      operator can rephrase or retry. Deliberately not the error state the
      submit failures use, which end the attempt.
    -->
    <UAlert
      v-if="error"
      v-motion
      :initial="slideUp.initial"
      :enter="slideUp.enter"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="error"
      :description="'Your conversation is kept. You can try again, or write the correction yourself.'"
    />

    <!--
      The agent's proposal, offered rather than applied. Every field stays
      editable in the form it opens — the operator's name goes on this
      correction, not the agent's.

      Sits directly under the reply that produced it, above the composer: it is
      part of that answer, and putting the input box between the two split one
      turn across two halves of the panel.
    -->
    <div
      v-if="suggestion"
      v-motion
      :initial="slideUp.initial"
      :enter="slideUp.enter"
      class="rounded-panel border border-default bg-muted p-4 space-y-2"
    >
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">
        The agent proposes
      </p>
      <p class="text-lg font-semibold leading-tight">
        {{ recommendationLabel(suggestion.recommendation) }}
      </p>
      <p class="max-w-[70ch] text-muted">{{ suggestion.reasoning }}</p>
      <p v-if="suggestion.disputedCriterion" class="text-xs text-muted">
        corrects: {{ suggestion.disputedCriterion }}
      </p>
      <div
        v-if="suggestion.evidenceRefs?.length"
        class="flex flex-wrap gap-1.5 pt-0.5"
      >
        <span
          v-for="ref in suggestion.evidenceRefs"
          :key="ref"
          class="inline-flex items-center gap-1 rounded-[--ui-radius] border border-default px-1.5 py-0.5 text-xs text-muted"
        >
          <UIcon
            name="i-lucide-paperclip"
            class="size-3 shrink-0"
            aria-hidden="true"
          />
          {{ documentLabel(ref) }}
        </span>
      </div>

      <!-- Sits inside the proposal it applies, not down in the shared button
           row where it read as unrelated to the thing above it. -->
      <UButton
        class="mt-1"
        size="sm"
        color="primary"
        variant="soft"
        icon="i-lucide-pencil"
        @click="replay.acceptProposal()"
      >
        Use this correction
      </UButton>
    </div>

    <label class="block">
      <span class="sr-only">Your message to the agent</span>
      <UTextarea
        ref="composer"
        :rows="2"
        class="w-full"
        placeholder="e.g. You ignored the interim attestation signed 4 June — it covers exactly this gap."
        :model-value="draft"
        :disabled="asking"
        @update:model-value="draft = $event"
        @keydown="onKeydown"
      />
    </label>

    <div class="flex flex-wrap gap-2">
      <UButton
        size="sm"
        icon="i-lucide-send"
        :disabled="!canSend"
        :loading="asking"
        @click="send()"
      >
        Send
      </UButton>
      <UButton
        size="sm"
        variant="ghost"
        color="neutral"
        icon="i-lucide-square-pen"
        @click="replay.skipToForm()"
      >
        Write it myself
      </UButton>
      <UButton
        size="sm"
        variant="ghost"
        color="neutral"
        icon="i-lucide-x"
        @click="replay.cancel()"
      >
        Cancel
      </UButton>
    </div>
  </div>
</template>
