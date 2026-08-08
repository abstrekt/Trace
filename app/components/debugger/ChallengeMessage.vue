<script setup lang="ts">
import type { ChallengeRole } from "~~/shared/utils/challenge";
import { toIsoTimestamp } from "~~/shared/utils/labels";

/**
 * One turn in the challenge thread — the only place two distinct speakers
 * appear in the same UI. Shared by the live log (`ChallengeThread.vue`) and
 * the read-only stored replay (`NodeDetail.vue`) so the two can't drift the
 * way "You" vs "Operator" already had: same role, two different words for it,
 * because the markup was duplicated instead of shared.
 *
 * Left-aligned in normal document flow either way — no bubbles, no
 * right/left split. A chip carries identity, an accent rail carries it a
 * second way at a glance; both stay subordinate to the panel around them
 * rather than reading as a standalone chat surface.
 */
const props = withDefaults(
  defineProps<{
    role: ChallengeRole;
    content?: string;
    createdAt?: string;
    /** The agent's reply is in flight — same shape as a landed agent turn,
     *  no content yet. Only ever paired with role="agent". */
    pending?: boolean;
  }>(),
  { content: "", pending: false },
);

const { displayLocalTime } = useLocalTimeDisplay();

const chipClass = computed(() =>
  props.role === "operator" ? "paper-operator-chip" : "paper-agent-chip",
);
const railClass = computed(() =>
  props.role === "operator"
    ? "bg-[var(--paper-operator-border)]"
    : "bg-[var(--paper-agent-border)]",
);
const bodyClass = computed(() =>
  props.role === "operator" ? "font-medium" : "italic",
);
const speakerLabel = computed(() =>
  props.role === "operator" ? "Operator (you)" : AGENT_NAME,
);
const timeLabel = computed(() =>
  props.createdAt ? displayLocalTime(props.createdAt) : null,
);
const timeTitle = computed(() =>
  props.createdAt ? toIsoTimestamp(props.createdAt) : undefined,
);
</script>

<template>
  <div class="flex items-start gap-2.5">
    <span
      class="w-0.5 self-stretch shrink-0 rounded-full"
      :class="railClass"
      aria-hidden="true"
    />
    <div class="min-w-0 flex-1 space-y-1.5">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span :class="[chipClass, pending ? 'paper-agent-chip--pending' : '']">
          <UIcon
            :name="role === 'operator' ? 'i-lucide-user' : 'i-lucide-bot'"
            class="size-3 shrink-0"
            aria-hidden="true"
          />
          {{ speakerLabel }}
        </span>
        <time
          v-if="timeLabel && !pending"
          class="text-xs text-muted tabular-nums"
          :datetime="createdAt"
          :title="timeTitle"
        >
          {{ timeLabel }}
        </time>
      </div>

      <div
        v-if="pending"
        class="challenge-pending-dots py-1"
        aria-label="Agent is reviewing its reasoning"
      >
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </div>
      <p
        v-else
        class="text-sm leading-relaxed whitespace-pre-wrap max-w-[70ch]"
        :class="bodyClass"
      >
        {{ content }}
      </p>
    </div>
  </div>
</template>
