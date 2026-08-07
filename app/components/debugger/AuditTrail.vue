<script setup lang="ts">
import type { AuditActivityFilter } from '~~/shared/utils/audit'
import {
  auditEntrySummary,
  filterAuditEntries,
  isHumanAction,
} from '~~/shared/utils/audit'
import { buildAuditExport } from '~~/shared/utils/auditExport'
import type { TraceEvent } from '~~/shared/types/events'
import { auditTrail } from '~~/shared/utils/events'
import {
  actorLabel,
  formatTimestamp,
  formatTimestampLocal,
  toIsoTimestamp,
} from '~~/shared/utils/labels'
import { vendorById } from '~~/fixtures/vendors'

const props = defineProps<{
  events: TraceEvent[]
  /** Vendor id from the graph selection — used when follow-selection is on. */
  followVendorId?: string | null
  /** Hide header, filter, and export — parent PanelShell owns the chrome. */
  headless?: boolean
  /** Initial activity filter — vendor page can default to human actions. */
  defaultActivityFilter?: AuditActivityFilter
  /** Show the follow-selection toggle (session debugger). */
  showFollowToggle?: boolean
  /** When defined, parent owns vendor filtering and the vendor select is hidden. */
  vendorScope?: string | null
}>()

const emit = defineEmits<{ openInGraph: [event: TraceEvent] }>()

const followSelection = defineModel<boolean>('followSelection', { default: false })

const listRef = ref<HTMLDivElement | null>(null)
const selectedVendorId = ref<string | null>(null)
const activityFilter = ref<AuditActivityFilter>(props.defaultActivityFilter ?? 'all')
const localTimesReady = ref(false)

onMounted(() => {
  localTimesReady.value = true
})

const entries = computed(() => auditTrail(props.events))

const effectiveVendorId = computed(() => {
  if (props.vendorScope !== undefined) return props.vendorScope
  if (selectedVendorId.value) return selectedVendorId.value
  if (followSelection.value && props.followVendorId) return props.followVendorId
  return null
})

/** Vendor scope only — chip counts match what the list can show. */
const scopedEntries = computed(() =>
  filterAuditEntries(entries.value, { vendorId: effectiveVendorId.value }),
)

const filterCounts = computed(() => ({
  all: scopedEntries.value.length,
  human: scopedEntries.value.filter(isHumanAction).length,
  superseded: scopedEntries.value.filter((e) => e.supersededBy).length,
}))

const visibleEntries = computed(() =>
  filterAuditEntries(entries.value, {
    activityFilter: activityFilter.value,
    vendorId: effectiveVendorId.value,
  }),
)

const vendorIds = computed(() => [...new Set(props.events.map((e) => e.vendorId))])

const activityFilters: { id: AuditActivityFilter; label: string }[] = [
  { id: 'all', label: 'All activity' },
  { id: 'human', label: 'Human actions' },
  { id: 'superseded', label: 'Superseded' },
]

watch(followSelection, (on) => {
  if (on) selectedVendorId.value = null
})

function actorIcon(actor: TraceEvent['actor']) {
  return actor === 'human' ? 'i-lucide-user' : 'i-lucide-bot'
}

function vendorName(id: string) {
  return vendorById(id)?.name ?? id
}

function vendorSelectValue(): string {
  if (selectedVendorId.value) return selectedVendorId.value
  if (followSelection.value && props.followVendorId) return props.followVendorId
  return '__all__'
}

function onVendorSelect(value: string) {
  if (value === '__all__') {
    selectedVendorId.value = null
    followSelection.value = false
    return
  }
  selectedVendorId.value = value
  followSelection.value = false
}

function displayTimestamp(value: Date | string): string {
  return localTimesReady.value ? formatTimestampLocal(value) : formatTimestamp(value)
}

function exportAuditTrail() {
  const sessionId = props.events[0]?.sessionId
  if (!sessionId) return

  const { filename, json } = buildAuditExport(visibleEntries.value, sessionId)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

defineExpose({
  exportAuditTrail,
  entries,
  filterCounts,
  vendorIds,
  vendorName,
  visibleEntries,
})
</script>

<template>
  <div class="flex h-full min-h-0 flex-col p-4 text-sm">
    <template v-if="!headless">
      <div class="mb-2 flex items-center justify-between gap-2">
        <h2 class="text-xs font-semibold uppercase tracking-wide text-muted">Activity</h2>
        <UButton
          icon="i-lucide-download"
          variant="ghost"
          size="xs"
          aria-label="Export audit trail as JSON"
          data-testid="export-audit-trail"
          @click="exportAuditTrail"
        />
      </div>
    </template>

    <div class="mb-3 shrink-0 space-y-2">
      <div
        class="flex flex-wrap gap-1"
        role="group"
        aria-label="Filter audit activity"
        data-testid="audit-activity-filter"
      >
        <button
          v-for="filter in activityFilters"
          :key="filter.id"
          type="button"
          class="rounded-[--ui-radius] border px-2 py-1 text-xs transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :class="
            activityFilter === filter.id
              ? 'border-primary bg-elevated font-medium text-default'
              : 'border-default text-muted hover:bg-elevated hover:text-default'
          "
          :aria-pressed="activityFilter === filter.id"
          :data-testid="`audit-filter-${filter.id}`"
          @click="activityFilter = filter.id"
        >
          {{ filter.label }}
          <span v-if="filterCounts[filter.id]" class="text-muted">
            ({{ filterCounts[filter.id] }})
          </span>
        </button>
      </div>

      <div v-if="showFollowToggle && vendorIds.length > 1" class="flex items-center gap-2">
        <UCheckbox
          v-model="followSelection"
          label="Follow selection"
          data-testid="audit-follow-selection"
        />
      </div>

      <div
        v-if="vendorScope === undefined && vendorIds.length > 1"
        class="flex flex-wrap items-center gap-2"
      >
        <label class="sr-only" for="audit-vendor-filter">Filter by vendor</label>
        <USelect
          id="audit-vendor-filter"
          data-testid="audit-vendor-filter"
          :model-value="vendorSelectValue()"
          :items="[
            { label: 'All vendors', value: '__all__' },
            ...vendorIds.map((id) => ({ label: vendorName(id), value: id })),
          ]"
          size="xs"
          class="min-w-0 flex-1"
          @update:model-value="onVendorSelect"
        />
      </div>
    </div>

    <div ref="listRef" class="min-h-0 flex-1 overflow-y-auto">
      <p
        v-if="visibleEntries.length === 0"
        class="rounded-[--ui-radius] border border-dashed border-default px-3 py-4 text-center text-xs text-muted"
        data-testid="audit-empty"
      >
        No events match this filter.
      </p>

      <ol v-else class="space-y-1.5">
        <li v-for="entry in visibleEntries" :key="entry.id">
          <article
            class="flex items-start gap-2 rounded-[--ui-radius] border px-2.5 py-2"
            :class="
              entry.supersededBy
                ? 'border-dashed border-warning/70 bg-warning/5'
                : 'border-default'
            "
          >
            <div class="min-w-0 flex-1">
              <div class="mb-1 flex items-start justify-between gap-2">
                <time
                  class="shrink-0 text-xs tabular-nums text-muted"
                  :datetime="toIsoTimestamp(entry.createdAt)"
                  :title="formatTimestamp(entry.createdAt)"
                >
                  {{ displayTimestamp(entry.createdAt) }}
                </time>
                <span class="truncate text-xs text-muted" :title="entry.vendorId">
                  {{ vendorName(entry.vendorId) }}
                </span>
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
                  :tone="entry.actor === 'human' ? 'text-primary' : 'text-muted'"
                />
                <span class="text-xs capitalize text-muted">{{ entry.phase }}</span>
              </div>

              <p v-if="entry.supersededBy" class="mt-1.5 text-xs text-warning">
                Replaced by a later correction
              </p>
            </div>

            <button
              type="button"
              class="group/open shrink-0 flex items-center gap-1 rounded-[--ui-radius] px-1.5 py-1 text-xs text-muted hover:bg-elevated hover:text-default focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              :aria-label="`Open ${auditEntrySummary(entry, events)} in graph`"
              :data-event-id="entry.id"
              data-testid="audit-open-in-graph"
              @click="emit('openInGraph', entry)"
            >
              <UIcon name="i-lucide-external-link" class="size-3.5 shrink-0" aria-hidden="true" />
              <span
                class="max-w-0 overflow-hidden whitespace-nowrap transition-[max-width] duration-200 ease-out group-hover/open:max-w-22"
                aria-hidden="true"
              >
                Open in graph
              </span>
            </button>
          </article>
        </li>
      </ol>
    </div>
  </div>
</template>
