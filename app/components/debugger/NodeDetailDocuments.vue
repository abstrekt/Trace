<script setup lang="ts">
import type { EvidenceDocument } from "~~/shared/utils/events";

/**
 * The compliance record the decision was made against. Was a raw JSON dump of
 * the event input, which duplicated the criteria above it and buried the
 * documents that actually decide the outcome. Defaults open on every step
 * (`open` is seeded `true` by the parent) but stays a `<details>` — collapsing
 * it is still one click, it just isn't the resting state.
 *
 * Purely presentational: `open`/`highlighted` are owned by `NodeDetail.vue`,
 * since `highlighted` is also set from the Rationale section's citation
 * chips, which live outside this component.
 */
defineProps<{
  documents: EvidenceDocument[];
  highlighted: string | null;
}>();

const open = defineModel<boolean>("open", { default: true });
</script>

<template>
  <details
    v-if="documents.length"
    :open="open"
    class="details-animate"
    data-testid="documents"
  >
    <summary
      class="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted rounded-[--ui-radius] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <!-- Rotation keyed off the element's own `open`, not the `open` model:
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
          highlighted === doc.type
            ? 'bg-elevated border-x-border-accented border-t-border-accented'
            : 'border-x-transparent border-t-transparent'
        "
      >
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-xs font-medium">{{ documentLabel(doc.type) }}</span>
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
</template>
