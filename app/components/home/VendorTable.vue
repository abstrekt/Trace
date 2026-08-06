<script setup lang="ts">
import { REVIEW_THRESHOLD } from '~~/fixtures/vendors'
// Explicit: a newly added `shared/utils` export isn't in the auto-import
// registry until the dev server rescans.
import { confidenceBand } from '~~/shared/utils/labels'
import { STATUS_RANK, type VendorRow } from '~/composables/useAuditRows'

/**
 * Every vendor in the current run, one row each.
 *
 * A row selects; it no longer expands. History used to unfold inline beneath
 * the row, which pushed the rest of the table down and meant comparing two
 * vendors' histories was impossible — that view now lives in the detail card,
 * and this component only ever reports which vendor the operator is looking at.
 */
const props = defineProps<{
  rows: VendorRow[]
  selectedVendorId: string | null
  sessionId: string
}>()

defineEmits<{ select: [vendorId: string]; reset: [] }>()

const { nodeTone } = useStatusTone()

/**
 * Column sorting is presentational only — deliberately not part of
 * `useAuditRows` (see that composable's header comment). State lives here
 * and never leaves the component.
 */
type SortKey = 'name' | 'recommendation' | 'confidence' | 'status'
type SortDir = 'asc' | 'desc'

const sortKey = ref<SortKey | null>(null)
const sortDir = ref<SortDir>('asc')

const SORT_COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Vendor' },
  { key: 'recommendation', label: 'Decision' },
  // Replaces a Time column that rendered one identical date on every row —
  // a run's decisions all land the same day. Confidence is what the gate
  // keys on, so it's the column that explains the Status beside it.
  { key: 'confidence', label: 'Confidence' },
  { key: 'status', label: 'Status' },
]

function toggleSort(key: SortKey) {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = key
    sortDir.value = 'asc'
  }
}

function sortValue(row: VendorRow, key: SortKey): string | number {
  // Numeric, not lexical — as a string, "0.9" sorts above "0.58".
  if (key === 'confidence') return row.confidence ?? -1
  return (row[key] ?? '').toString().toLowerCase()
}

/**
 * Unsorted means "attention first", not fixture order — see `STATUS_RANK`.
 * Picking a column header still overrides it completely; this is only the
 * resting state, which is the one a reviewer actually lands on.
 */
const sortedRows = computed(() => {
  const key = sortKey.value
  if (!key) {
    return [...props.rows].sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status])
  }
  const dir = sortDir.value === 'asc' ? 1 : -1
  return [...props.rows].sort((a, b) => {
    const aVal = sortValue(a, key)
    const bVal = sortValue(b, key)
    if (aVal < bVal) return -1 * dir
    if (aVal > bVal) return 1 * dir
    return 0
  })
})

/**
 * Roving focus down the rows. A row is the control that drives the detail
 * card, so it has to be reachable the same way any other control is —
 * clicking was the only path in before this.
 */
function onRowKeydown(event: KeyboardEvent, index: number) {
  const rows = event.currentTarget instanceof HTMLElement
    ? Array.from(event.currentTarget.parentElement?.children ?? [])
    : []

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const next = rows[index + (event.key === 'ArrowDown' ? 1 : -1)]
    if (next instanceof HTMLElement) next.focus()
  }
}

const RECOMMENDATION_TONE: Record<string, { class: string; icon: string }> = {
  retain: { class: 'text-success', icon: 'i-lucide-circle-check' },
  revoke: { class: 'text-error', icon: 'i-lucide-shield-off' },
}
</script>

<template>
  <!-- `min-w` + the panel's own overflow-x: seven columns don't fit the middle
       track at 1440px, and silently clipping them put the Debug button out of
       reach entirely. Scrolling is honest; a hidden control isn't. -->
  <table class="w-full min-w-[620px] text-sm">
    <thead
      class="sticky top-0 z-10 border-b border-default bg-default text-left text-xs text-muted uppercase tracking-wide"
    >
      <tr>
        <th
          v-for="column in SORT_COLUMNS"
          :key="column.key"
          class="px-4 py-2 font-medium"
        >
          <button
            type="button"
            class="flex items-center gap-1 uppercase tracking-wide text-xs text-muted hover:text-default transition-colors duration-200"
            :aria-label="`Sort by ${column.label}`"
            @click="toggleSort(column.key)"
          >
            <span>{{ column.label }}</span>
            <UIcon
              v-if="sortKey === column.key"
              :name="sortDir === 'asc' ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
              class="size-3.5"
            />
            <UIcon v-else name="i-lucide-chevrons-up-down" class="size-3.5 opacity-40" />
          </button>
        </th>
        <th class="px-4 py-2 font-medium">Summary</th>
        <th class="px-4 py-2 font-medium sr-only">Actions</th>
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

      <tr
        v-for="(row, index) in sortedRows"
        :key="row.vendorId"
        tabindex="0"
        :aria-selected="selectedVendorId === row.vendorId"
        class="border-b border-default last:border-b-0 cursor-pointer transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
        :class="selectedVendorId === row.vendorId ? 'bg-elevated' : 'hover:bg-elevated/50'"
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
          class="px-4 py-3 font-medium border-l-2"
          :class="row.status === 'blocked' ? 'border-l-red-500' : 'border-l-transparent'"
        >
          <span class="flex items-center gap-2 whitespace-nowrap">
            <UiVendorLogo :vendor-id="row.vendorId" :name="row.name" :size="26" />
            <span>{{ row.name }}</span>
          </span>
        </td>
        <td class="px-4 py-3">
          <span
            v-if="row.recommendation"
            class="inline-flex items-center gap-1.5 font-medium whitespace-nowrap"
            :class="RECOMMENDATION_TONE[row.recommendation]?.class ?? 'text-muted'"
          >
            <UIcon
              :name="RECOMMENDATION_TONE[row.recommendation]?.icon ?? 'i-lucide-circle-question-mark'"
              class="size-4"
            />
            {{ recommendationLabel(row.recommendation) }}
          </span>
          <span v-else class="text-muted">—</span>
        </td>
        <!-- Toned, but never colour alone: the Status cell beside it carries
             the same fact as a StatusShape silhouette. -->
        <td class="px-4 py-3 whitespace-nowrap">
          <span
            v-if="row.confidence !== undefined"
            :class="row.confidence < REVIEW_THRESHOLD ? 'text-error font-medium' : 'text-muted'"
          >
            {{ confidenceBand(row.confidence) }} · {{ Math.round(row.confidence * 100) }}%
          </span>
          <span v-else class="text-muted">—</span>
        </td>
        <td class="px-4 py-3">
          <UiStatusBadge
            variant="plain"
            :label="nodeTone(row.status).label"
            :status="row.status"
          />
        </td>
        <!-- The widest column: the summary is the only cell carrying a
             sentence, so it gets the room the Agent column used to take.
             Two clamped lines rather than a truncation plus a tooltip — a
             tooltip on a non-focusable cell is unreachable by keyboard, so it
             was hiding the row's most decision-relevant text from exactly the
             people the focus work above is for. -->
        <td class="px-4 py-3 text-muted w-[34%] min-w-[200px]">
          <span v-if="row.reasoning" class="line-clamp-2">{{ row.reasoning }}</span>
        </td>
        <td class="px-4 py-3 text-right">
          <UTooltip text="Debug this run">
            <UButton
              :to="`/session/${sessionId}/vendor/${row.vendorId}`"
              size="xs"
              icon="i-lucide-bug"
              variant="subtle"
              aria-label="Debug this run"
              :data-testid="`debug-${row.vendorId}`"
              @click.stop
            />
          </UTooltip>
        </td>
      </tr>
    </tbody>
  </table>
</template>
