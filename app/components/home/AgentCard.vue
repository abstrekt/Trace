<script setup lang="ts">
/**
 * Who is running this audit, and how far along it is.
 *
 * The table used to carry an "Agent" column repeating the same name on every
 * row — one fact, restated five times, taking width the vendor summary needed.
 * It's a property of the run, so it's stated once, here.
 */
defineProps<{
  vendorCount: number;
  attentionCount: number;
  lastRunAt?: string | Date;
}>();

/** The count named an urgent thing without being able to act on it. Emits
 *  rather than filters directly — the page owns filter state, and every gate
 *  count in the app now narrows to the gated set rather than each one doing
 *  something subtly different. */
defineEmits<{ "open-queue": [] }>();

const { nodeTone } = useStatusTone();
</script>

<template>
  <!-- Chrome and title come from the panel this sits in — the run's name is
       the panel's subject, so stating it again here would be the second of
       two identical headings inside 60px. -->
  <section class="p-4 space-y-3">
    <p>
      <span class="paper-agent-chip">
        <UIcon
          name="i-lucide-bot"
          class="size-3.5 shrink-0"
          aria-hidden="true"
        />
        {{ AGENT_NAME }}
      </span>
    </p>

    <!-- One sentence, not three. The second explained that the agent pauses on
         low confidence, which the header states as a live count, and the list
         of document types is on every Decide card's policy check. -->
    <p class="text-sm text-muted">
      Quarterly review of vendor compliance documentation for continued
      processor-tier access.
    </p>

    <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
      <div>
        <dt class="text-xs text-muted">Vendors</dt>
        <dd class="font-medium">{{ vendorCount }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted">Needs attention</dt>
        <dd :class="attentionCount ? nodeTone('blocked').text : 'text-success'">
          <component
            :is="attentionCount ? 'button' : 'span'"
            :type="attentionCount ? 'button' : undefined"
            class="flex items-center gap-1 font-medium rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="attentionCount ? 'hover:underline' : ''"
            :aria-label="
              attentionCount
                ? `Show only the ${attentionCount} vendors needing review`
                : undefined
            "
            @click="attentionCount && $emit('open-queue')"
          >
            <UIcon
              :name="
                attentionCount
                  ? 'i-lucide-circle-alert'
                  : 'i-lucide-circle-check-big'
              "
              class="size-3.5 shrink-0"
              aria-hidden="true"
            />
            {{ attentionCount }}
          </component>
        </dd>
      </div>
      <div v-if="lastRunAt" class="col-span-2">
        <!-- "Last run" read as the *previous* run; this is the date of the
             one on screen. -->
        <dt class="text-xs text-muted">Run date</dt>
        <dd class="font-medium">{{ formatDay(lastRunAt) }}</dd>
      </div>
    </dl>
  </section>
</template>
