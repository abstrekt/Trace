<script setup lang="ts">
import type { AuditActivityFilter } from "~~/shared/utils/audit";
import {
  auditEntrySummary,
  filterAuditEntries,
  isHumanAction,
} from "~~/shared/utils/audit";
import { buildAuditExport } from "~~/shared/utils/auditExport";
import type { TraceEvent } from "~~/shared/types/events";
import { auditTrail } from "~~/shared/utils/events";
import { actorIcon, actorLabel, toIsoTimestamp } from "~~/shared/utils/labels";

const props = defineProps<{
  events: TraceEvent[];
  /** The vendor the page has selected. The page owns that choice — this list
   *  has never had a vendor control of its own. */
  vendorScope?: string | null;
}>();

const emit = defineEmits<{ openInGraph: [event: TraceEvent] }>();

const activityFilter = ref<AuditActivityFilter>("all");

const { displayLocalTime } = useLocalTimeDisplay();

const entries = computed(() => auditTrail(props.events));

const effectiveVendorId = computed(() => props.vendorScope ?? null);

/** Vendor scope only — chip counts match what the list can show. */
const scopedEntries = computed(() =>
  filterAuditEntries(entries.value, { vendorId: effectiveVendorId.value }),
);

const filterCounts = computed(() => ({
  all: scopedEntries.value.length,
  human: scopedEntries.value.filter(isHumanAction).length,
  superseded: scopedEntries.value.filter((e) => e.supersededBy).length,
}));

const visibleEntries = computed(() =>
  [
    ...filterAuditEntries(entries.value, {
      activityFilter: activityFilter.value,
      vendorId: effectiveVendorId.value,
    }),
  ].reverse(),
);

const activityFilters: { id: AuditActivityFilter; label: string }[] = [
  { id: "all", label: "All activity" },
  { id: "human", label: "Human actions" },
  { id: "superseded", label: "Superseded" },
];

function exportAuditTrail() {
  const sessionId = props.events[0]?.sessionId;
  if (!sessionId) return;

  const { filename, json } = buildAuditExport(visibleEntries.value, sessionId);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col p-4 pt-2 text-sm">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 class="text-xs font-semibold uppercase tracking-wide text-muted">
        Activity
      </h2>
      <UButton
        icon="i-lucide-download"
        variant="ghost"
        size="xs"
        aria-label="Export audit trail as JSON"
        data-testid="export-audit-trail"
        @click="exportAuditTrail"
      />
    </div>

    <div class="mb-3 shrink-0" data-testid="audit-activity-filter">
      <UiSegmentedControl
        label="Filter activity"
        :model-value="activityFilter"
        class=""
        :items="
          activityFilters.map((f) => ({
            label: f.label,
            value: f.id,
            count: filterCounts[f.id] || undefined,
          }))
        "
        test-id-prefix="audit-filter"
        @update:model-value="activityFilter = $event as AuditActivityFilter"
      />
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <p
        v-if="visibleEntries.length === 0"
        class="rounded-[--ui-radius] border border-dashed border-default px-3 py-4 text-center text-xs text-muted"
        data-testid="audit-empty"
      >
        No events match this filter.
      </p>

      <!--
        A timeline, not a stack of cards. Rows aren't selectable — there's
        never been a click handler on the row itself, only on the "View in
        graph" button — but a bordered, padded box around each entry read as
        one anyway. A rail (dot + connecting line) plus unboxed content reads
        as a record to scan, not a list of buttons.
      -->
      <ol v-else>
        <li
          v-for="(entry, index) in visibleEntries"
          :key="entry.id"
          class="flex gap-3"
        >
          <div class="flex w-2 shrink-0 flex-col items-center">
            <span
              class="mt-1 size-2 shrink-0 rounded-full border-2 bg-default"
              :class="entry.supersededBy ? 'border-warning' : 'border-default'"
              aria-hidden="true"
            />
            <span
              v-if="index < visibleEntries.length - 1"
              class="mt-1 w-px flex-1 bg-border"
              aria-hidden="true"
            />
          </div>

          <div class="relative min-w-0 flex-1 pb-2">
            <div class="mb-1 flex items-start justify-between gap-2">
              <time
                class="shrink-0 text-xs tabular-nums text-muted"
                :datetime="toIsoTimestamp(entry.createdAt)"
                :title="toIsoTimestamp(entry.createdAt)"
              >
                {{ displayLocalTime(entry.createdAt) }}
              </time>
              <button
                type="button"
                class="group/open flex items-center gap-1 rounded-[--ui-radius] px-1.5 py-1 text-xs text-muted hover:bg-elevated hover:text-default focus:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
                :aria-label="`View ${auditEntrySummary(entry, events)} in graph`"
                :data-event-id="entry.id"
                data-testid="audit-open-in-graph"
                @click="emit('openInGraph', entry)"
              >
                <UIcon
                  name="i-lucide-external-link"
                  class="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span
                  class="max-w-0 overflow-hidden whitespace-nowrap transition-[max-width] duration-200 ease-out group-hover/open:max-w-22"
                  aria-hidden="true"
                >
                  View in graph
                </span>
              </button>
            </div>

            <p class="truncate font-medium text-default">
              {{ auditEntrySummary(entry, events) }}
            </p>

            <div class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <UiStatusBadge
                variant="plain"
                class="shrink-0"
                :label="actorLabel(entry.actor)"
                :icon="actorIcon(entry.actor)"
                :tone="
                  entry.actor === 'human'
                    ? 'text-cobalt-600 dark:text-cobalt-300'
                    : 'text-muted'
                "
              />
              <span class="text-xs uppercase text-muted">{{
                entry.phase
              }}</span>
            </div>

            <p v-if="entry.supersededBy" class="mt-1.5 text-xs text-warning">
              Replaced by a later correction
            </p>
          </div>
        </li>
      </ol>
    </div>
  </div>
</template>
