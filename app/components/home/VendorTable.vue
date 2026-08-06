<script setup lang="ts">
import type { VendorRow } from '~/composables/useAuditRows'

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

defineEmits<{ select: [vendorId: string] }>()

const { nodeTone } = useStatusTone()

function truncate(text: string | undefined, max = 90) {
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/**
 * Column sorting is presentational only — deliberately not part of
 * `useAuditRows` (see that composable's header comment). State lives here
 * and never leaves the component.
 */
type SortKey = 'name' | 'recommendation' | 'decidedAt' | 'status'
type SortDir = 'asc' | 'desc'

const sortKey = ref<SortKey | null>(null)
const sortDir = ref<SortDir>('asc')

const SORT_COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Vendor' },
  { key: 'recommendation', label: 'Decision' },
  { key: 'decidedAt', label: 'Time' },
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
  if (key === 'decidedAt') {
    const value = row.decidedAt
    if (!value) return 0
    const date = value instanceof Date ? value : new Date(value)
    return Number.isNaN(date.getTime()) ? 0 : date.getTime()
  }
  return (row[key] ?? '').toString().toLowerCase()
}

const sortedRows = computed(() => {
  const key = sortKey.value
  if (!key) return props.rows
  const dir = sortDir.value === 'asc' ? 1 : -1
  return [...props.rows].sort((a, b) => {
    const aVal = sortValue(a, key)
    const bVal = sortValue(b, key)
    if (aVal < bVal) return -1 * dir
    if (aVal > bVal) return 1 * dir
    return 0
  })
})

const RECOMMENDATION_TONE: Record<string, { class: string; icon: string }> = {
  retain: { class: 'text-success', icon: 'i-lucide-circle-check' },
  revoke: { class: 'text-error', icon: 'i-lucide-shield-off' },
}
</script>

<template>
  <table class="w-full text-sm">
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
        <th class="px-4 py-2 font-medium">Tags</th>
        <th class="px-4 py-2 font-medium sr-only">Actions</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="row in sortedRows"
        :key="row.vendorId"
        class="border-b border-default last:border-b-0 cursor-pointer transition-colors duration-200"
        :class="selectedVendorId === row.vendorId ? 'bg-elevated' : 'hover:bg-elevated/50'"
        :data-testid="`audit-row-${row.vendorId}`"
        @click="$emit('select', row.vendorId)"
      >
        <td class="px-4 py-3 font-medium">
          <span class="flex items-center gap-2">
            <UiVendorLogo :vendor-id="row.vendorId" :name="row.name" :size="26" />
            <span>{{ row.name }}</span>
          </span>
        </td>
        <td class="px-4 py-3">
          <span
            v-if="row.recommendation"
            class="inline-flex items-center gap-1.5 font-medium"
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
        <td class="px-4 py-3 text-muted whitespace-nowrap">{{ formatDay(row.decidedAt) }}</td>
        <td class="px-4 py-3">
          <UiStatusBadge
            variant="plain"
            :label="nodeTone(row.status).label"
            :status="row.status"
          />
        </td>
        <!-- The widest column: the summary is the only cell carrying a
             sentence, so it gets the room the Agent column used to take. -->
        <td class="px-4 py-3 text-muted w-[38%]" :title="row.reasoning || undefined">
          <UTooltip v-if="row.reasoning" :text="row.reasoning">
            <span>{{ truncate(row.reasoning) }}</span>
          </UTooltip>
        </td>
        <td class="px-4 py-3">
          <div class="flex flex-wrap gap-1">
            <UBadge color="neutral" variant="subtle" size="sm">
              {{ tierLabel(row.tier) }}
            </UBadge>
            <UBadge
              v-for="scope in row.accessScope"
              :key="scope"
              color="neutral"
              variant="subtle"
              size="sm"
            >
              {{ scopeLabel(scope) }}
            </UBadge>
          </div>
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
