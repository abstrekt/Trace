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
  /** Empty-thread prompts — clicking one pre-fills the composer. */
  starters?: string[];
}>();

const draft = ref("");
const composer = ref<{ textareaRef: HTMLTextAreaElement | null } | null>(null);
const log = ref<HTMLElement | null>(null);

const thread = computed(() => props.replay.thread.value);
const suggestion = computed(() => props.replay.suggestion.value);
const asking = computed(() => props.replay.isAsking.value);
const error = computed(() => props.replay.threadError.value);

const canSend = computed(() => draft.value.trim().length > 0 && !asking.value);
const showEmptyState = computed(
  () => thread.value.length === 0 && !asking.value,
);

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

function applyStarter(text: string) {
  draft.value = text;
  nextTick(() => composer.value?.textareaRef?.focus());
}

/**
 * The documents the operator is citing while arguing — the same context
 * field and the same chips as the manual form's `toggleEvidence`
 * (`NodeDetail.vue`), so a selection made mid-conversation survives into the
 * form if the operator ends up there: `SKIP_TO_FORM` assigns nothing, so
 * whatever `evidenceRefs` already holds carries straight through. Picked
 * from what this run perceived, not uploaded — same reasoning as the form:
 * a citation has to be something the run could actually have seen.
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
  <div
    class="rounded-panel border border-default bg-muted flex flex-col overflow-hidden"
  >
    <div class="p-3 space-y-2 border-b border-default">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">
        Challenge this decision
      </p>
      <p v-if="showEmptyState" class="max-w-[70ch] text-sm text-muted">
        Ask the agent why it decided this. It answers from the evidence it
        actually had — and will say so if it cannot see what you are describing.
      </p>
      <div
        v-if="showEmptyState && starters?.length"
        class="flex flex-wrap gap-1.5"
      >
        <button
          v-for="(starter, index) in starters"
          :key="index"
          type="button"
          class="rounded-[--ui-radius] border border-default bg-default px-2 py-1 text-xs text-muted text-left hover:text-default hover:border-accented transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="applyStarter(starter)"
        >
          {{ starter }}
        </button>
      </div>
    </div>

    <div
      v-if="thread.length || asking"
      ref="log"
      role="log"
      aria-live="polite"
      aria-label="Challenge conversation"
      class="max-h-72 overflow-y-auto scroll-shadow-y p-3 space-y-3"
    >
      <!-- Index-keying is safe here only because the thread is append-only
           for the life of a session — see app/machines/correction.ts:
           MESSAGE and ask's onDone both append via [...context.thread, x],
           onError never mutates it. If the client ever starts truncating
           thread client-side, this key needs revisiting. -->
      <DebuggerChallengeMessage
        v-for="(entry, index) in thread"
        :key="index"
        v-motion
        :initial="slideUp.initial"
        :enter="slideUp.enter"
        :role="entry.role"
        :content="entry.content"
        :created-at="entry.createdAt"
      />

      <DebuggerChallengeMessage
        v-if="asking"
        v-motion
        :initial="slideUp.initial"
        :enter="slideUp.enter"
        role="agent"
        pending
      />

      <p v-if="atTurnLimit" class="max-w-[70ch] text-xs text-muted pt-1">
        This thread is at its {{ MAX_CHALLENGE_TURNS }}-message limit. From here
        the agent stops seeing the earliest turns, and only the most recent
        {{ MAX_CHALLENGE_TURNS }} are kept with the correction. Submit what you
        have, or make your point again in one message.
      </p>
    </div>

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
      class="mx-3 mt-3"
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
      class="mx-3 mt-3 rounded-panel border border-primary bg-elevated p-4 space-y-2"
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
        class="mt-1 w-full sm:w-auto"
        size="sm"
        color="primary"
        variant="soft"
        icon="i-lucide-pencil"
        @click="replay.acceptProposal()"
      >
        Use this correction
      </UButton>
    </div>

    <div class="border-t border-default bg-default p-3 space-y-2 mt-auto">
      <div class="flex gap-2 items-end">
        <label class="block min-w-0 flex-1">
          <span class="sr-only">Your message to the agent</span>
          <UTextarea
            ref="composer"
            :rows="4"
            class="w-full"
            placeholder="e.g. You ignored the interim attestation signed 4 June — it covers exactly this gap."
            :model-value="draft"
            :disabled="asking"
            @update:model-value="draft = $event"
            @keydown="onKeydown"
          />
        </label>
        <UButton
          class="shrink-0"
          size="sm"
          icon="i-lucide-send"
          aria-label="Send message"
          :disabled="!canSend"
          :loading="asking"
          @click="send()"
        />
      </div>

      <p class="text-xs text-muted">Enter to send · Shift+Enter for new line</p>

      <!-- Same fieldset as the manual form's citation chips
           (`NodeDetail.vue`), over the same `evidenceRefs` context — a doc
           picked while arguing is still there if the operator ends up in
           the form. -->
      <fieldset v-if="documents?.length" class="space-y-1.5">
        <legend class="text-xs font-medium">
          Which documents are you relying on?
          <span class="text-muted font-normal">(optional)</span>
        </legend>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="doc in documents"
            :key="doc.type"
            type="button"
            :data-testid="`challenge-evidence-toggle-${doc.type}`"
            :aria-pressed="replay.context.value.evidenceRefs.includes(doc.type)"
            :disabled="asking"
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

      <div class="flex flex-wrap gap-2">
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
  </div>
</template>
