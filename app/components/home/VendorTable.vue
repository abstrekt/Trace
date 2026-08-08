<script setup lang="ts">
import type { VendorRow } from "~/composables/useAuditRows";

/**
 * Every vendor in the current run, one row each.
 *
 * A row selects; it never expands. Anything that needs more room than a cell —
 * the decision in full, the step chain — belongs to the panels this table
 * drives, so this component only ever reports which vendor the operator is
 * looking at and which one they want to debug.
 */
const props = defineProps<{
  rows: VendorRow[];
  selectedVendorId: string | null;
}>();

defineEmits<{
  select: [vendorId: string];
  debug: [vendorId: string];
  reset: [];
}>();

const { rowTone, decisionTone, confidenceTone } = useStatusTone();

/**
 * Column sorting is presentational only — deliberately not part of
 * `useAuditRows` (see that composable's header comment). State lives here
 * and never leaves the component.
 */
type SortKey = "name" | "recommendation" | "confidence" | "status";
type SortDir = "asc" | "desc";

const sortKey = ref<SortKey | null>(null);
const sortDir = ref<SortDir>("asc");

const SORT_COLUMNS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Vendor" },
  { key: "recommendation", label: "Decision" },
  // Replaces a Time column that rendered one identical date on every row —
  // a run's decisions all land the same day. Confidence is what the gate
  // keys on, so it's the column that explains the Status beside it.
  { key: "confidence", label: "Confidence" },
  { key: "status", label: "Status" },
];

function toggleSort(key: SortKey) {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === "asc" ? "desc" : "asc";
  } else {
    sortKey.value = key;
    sortDir.value = "asc";
  }
}

function sortValue(row: VendorRow, key: SortKey): string | number {
  // Numeric, not lexical — as a string, "0.9" sorts above "0.58".
  if (key === "confidence") return row.confidence ?? -1;
  return (row[key] ?? "").toString().toLowerCase();
}

/**
 * Unsorted means "attention first", not fixture order — see `STATUS_RANK`.
 * Picking a column header still overrides it completely; this is only the
 * resting state, which is the one a reviewer actually lands on.
 */
const sortedRows = computed(() => {
  const key = sortKey.value;
  if (!key) {
    return [...props.rows].sort(
      (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status],
    );
  }
  const dir = sortDir.value === "asc" ? 1 : -1;
  return [...props.rows].sort((a, b) => {
    const aVal = sortValue(a, key);
    const bVal = sortValue(b, key);
    if (aVal < bVal) return -1 * dir;
    if (aVal > bVal) return 1 * dir;
    return 0;
  });
});

/**
 * Roving focus down the rows. A row is the control that drives the detail
 * card, so it has to be reachable the same way any other control is —
 * clicking was the only path in before this.
 */
function onRowKeydown(event: KeyboardEvent, index: number) {
  const rows =
    event.currentTarget instanceof HTMLElement
      ? Array.from(event.currentTarget.parentElement?.children ?? [])
      : [];

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const next = rows[index + (event.key === "ArrowDown" ? 1 : -1)];
    if (next instanceof HTMLElement) next.focus();
  }
}

/**
 * Retain and revoke are colour-coded via `decisionTone()` — see useStatusTone.
 */

/** ~2 lines at min column width — skip tooltip when the clamp won't hide text. */
const SUMMARY_TOOLTIP_MIN = 96;

function summaryNeedsTooltip(text: string) {
  return text.length > SUMMARY_TOOLTIP_MIN;
}

/**
 * Nuxt UI's default tooltip content uses `animate-[scale-in]` (opacity 0→1) and
 * `h-6`, which makes the popover look transparent while opening and clips
 * multi-line summary text. Override the content slot fully for a solid panel.
 */
const summaryTooltipUi = {
  content:
    "tooltip-surface !text-xs flex flex-col items-start gap-0 h-auto max-h-none rounded-sm ring ring-[var(--tooltip-border)] p-2 leading-relaxed shadow-sm max-w-[50ch] select-none pointer-events-auto data-[state=delayed-open]:!animate-none data-[state=closed]:!animate-none",
};
</script>

<template>
  <!-- `min-w` + the panel's own overflow-x: seven columns don't fit the middle
       track at 1440px, and silently clipping them put the Debug button out of
       reach entirely. Scrolling is honest; a hidden control isn't. -->
  <table class="w-full min-w-[620px] text-xs">
    <thead
      class="sticky top-0 z-10 border-b border-default bg-muted text-left text-xs text-muted"
    >
      <tr>
        <th
          v-for="column in SORT_COLUMNS"
          :key="column.key"
          class="px-4 py-2.5 font-medium"
        >
          <button
            type="button"
            class="flex items-center gap-1 hover:text-default transition-colors duration-200"
            :aria-label="`Sort by ${column.label}`"
            @click="toggleSort(column.key)"
          >
            <span>{{ column.label }}</span>
            <UIcon
              v-if="sortKey === column.key"
              :name="
                sortDir === 'asc'
                  ? 'i-lucide-chevron-up'
                  : 'i-lucide-chevron-down'
              "
              class="size-3.5"
            />
            <UIcon
              v-else
              name="i-lucide-chevrons-up-down"
              class="size-3.5 opacity-40"
            />
          </button>
        </th>
        <th class="px-4 py-2.5 font-medium">Summary</th>
        <!-- The label is hidden, not the cell: `sr-only` on the `<th>` itself
             takes it out of flow and collapses the column it heads. -->
        <th class="px-4 py-2.5 font-medium">
          <span class="sr-only">Actions</span>
        </th>
      </tr>
    </thead>
    <tbody>
      <!-- A filter that matches nothing used to render a header over blank
           space. The way out is offered where the dead end is, rather than
           back up in the toolbar. -->
      <tr v-if="!sortedRows.length">
        <td colspan="6" class="px-4 py-10 text-center">
          <p class="text-sm text-muted">No vendors match these filters.</p>
          <UButton
            class="mt-2"
            size="xs"
            variant="subtle"
            color="neutral"
            data-testid="empty-clear-filters"
            @click="$emit('reset')"
          >
            Clear filters
          </UButton>
        </td>
      </tr>

      <!--
        `aria-current`, not `aria-selected`. ARIA only maps `aria-selected` on
        a row inside a `grid`/`treegrid`; on a plain `<table>` row it is
        dropped, so the selected row read as unselected to a screen reader
        while being visibly highlighted. `aria-current="true"` is valid
        anywhere and means exactly this — the row the panels are showing.
      -->
      <tr
        v-for="(row, index) in sortedRows"
        :key="row.vendorId"
        tabindex="0"
        :aria-current="selectedVendorId === row.vendorId ? 'true' : undefined"
        class="group border-b border-default last:border-b-0 cursor-pointer transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
        :class="
          selectedVendorId === row.vendorId
            ? 'bg-elevated'
            : 'hover:bg-elevated/50'
        "
        :data-testid="`audit-row-${row.vendorId}`"
        @click="$emit('select', row.vendorId)"
        @keydown.enter.prevent="$emit('select', row.vendorId)"
        @keydown.space.prevent="$emit('select', row.vendorId)"
        @keydown="onRowKeydown($event, index)"
      >
        <!-- The accent rule marks a gated vendor whether or not it's the one
             currently selected — urgency shouldn't depend on where the cursor
             happens to be. Paired with the status column's shape, never
             color alone. -->
        <td
          class="px-4 py-3.5 border-l-2"
          :class="
            row.status === 'blocked'
              ? 'border-l-amber-500'
              : 'border-l-transparent'
          "
        >
          <span class="flex items-center gap-2 whitespace-nowrap">
            <UiVendorLogo
              :vendor-id="row.vendorId"
              :name="row.name"
              :size="26"
            />
            <span class="font-semibold">{{ row.name }}</span>
          </span>
        </td>
        <td class="px-4 py-3.5">
          <div class="flex flex-col items-start gap-1">
            <UiStatusBadge
              v-if="row.recommendation"
              variant="plain"
              :label="decisionTone(row.recommendation).label"
              :tone="decisionTone(row.recommendation).text"
              :icon="decisionTone(row.recommendation).icon"
            />
            <span v-else class="text-muted">—</span>
            <!-- Only the deviation is ever named — see the Agent-column note
                 in useAuditRows.ts. Nothing renders on an agent-authored row. -->
            <UiStatusBadge
              v-if="row.correctedByOperator"
              variant="plain"
              :label="actorLabel('human')"
              icon="i-lucide-user"
              tone="text-cobalt-600 dark:text-cobalt-300"
            />
          </div>
        </td>
        <td class="px-4 py-3.5 whitespace-nowrap">
          <UiStatusBadge
            v-if="row.confidence !== undefined"
            variant="plain"
            :label="confidenceTone(row.confidence).label"
            :tone="confidenceTone(row.confidence).text"
            :icon="confidenceTone(row.confidence).icon"
          />
          <span v-else class="text-muted">—</span>
        </td>
        <td class="px-4 py-3.5">
          <UiStatusBadge
            :label="rowTone(row.status).label"
            :status="row.status"
          />
        </td>
        <!-- The widest column: two clamped lines in the table; full text on
             hover via UTooltip (pointer scan aid) and in the detail card after
             keyboard row selection. -->
        <td class="px-4 py-3.5 text-muted w-[34%] min-w-[200px]">
          <UTooltip
            v-if="row.reasoning"
            :disabled="!summaryNeedsTooltip(row.reasoning)"
            :arrow="false"
            :content="{ side: 'top', align: 'start' }"
            :ui="summaryTooltipUi"
          >
            <span class="line-clamp-2">{{ row.reasoning }}</span>
            <template #content>
              <p>{{ row.reasoning }}</p>
            </template>
          </UTooltip>
        </td>
        <td class="px-4 py-3.5 text-right">
          <!-- `pointer-coarse:` keeps it visible on touch. Revealing on hover
               is fine with a mouse; on a device that has no hover it made the
               row's only action unreachable. -->
          <div
            class="inline-flex opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-visible:opacity-100 group-focus-visible:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto pointer-coarse:opacity-100 pointer-coarse:pointer-events-auto"
          >
            <UTooltip text="Debug this run">
              <UButton
                size="xs"
                icon="i-lucide-hat-glasses"
                variant="outline"
                color="neutral"
                aria-label="Debug this run"
                :data-testid="`debug-${row.vendorId}`"
                @click.stop="$emit('debug', row.vendorId)"
              />
            </UTooltip>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
</template>
