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
import { actorLabel, formatTimestamp } from '~~/shared/utils/labels'
import { vendorById } from '~~/fixtures/vendors'

const props = defineProps<{
  events: TraceEvent[]
  selectedId: string | null
  /** Vendor id from the graph selection — used when follow-selection is on. */
  followVendorId?: string | null
  /** Hide header, filter, and export — parent PanelShell owns the chrome. */
  headless?: boolean
  /** Initial activity filter — vendor page can default to human actions. */
  defaultActivityFilter?: AuditActivityFilter
  /** Show the follow-selection toggle (session debugger). */
  showFollowToggle?: boolean
}>()

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const followSelection = defineModel<boolean>('followSelection', { default: false })

const listRef = ref<HTMLDivElement | null>(null)
const selectedVendorId = ref<string | null>(null)
const activityFilter = ref<AuditActivityFilter>(props.defaultActivityFilter ?? 'all')

const entries = computed(() => auditTrail(props.events))

const effectiveVendorId = computed(() => {
  if (selectedVendorId.value) return selectedVendorId.value
  if (followSelection.value && props.followVendorId) return props.followVendorId
  return null
})

const visibleEntries = computed(() =>
  filterAuditEntries(entries.value, {
    activityFilter: activityFilter.value,
    vendorId: effectiveVendorId.value,
  }),
)

const vendorIds = computed(() => [...new Set(props.events.map((e) => e.vendorId))])

const supersededCount = computed(() => entries.value.filter((e) => e.supersededBy).length)

const humanActionCount = computed(() => entries.value.filter(isHumanAction).length)

const activityFilters: { id: AuditActivityFilter; label: string }[] = [
  { id: 'all', label: 'All activity' },
  { id: 'human', label: 'Human actions' },
  { id: 'superseded', label: 'Superseded' },
]

watch(followSelection, (on) => {
  if (on) selectedVendorId.value = null
})

watch(
  () => props.selectedId,
  async (id) => {
    if (!id) return
    await nextTick()
    const button = listRef.value?.querySelector<HTMLButtonElement>(`[data-event-id="${id}"]`)
    button?.scrollIntoView({ block: 'nearest' })
  },
)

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

function viewCurrentStep(entry: TraceEvent) {
  if (!entry.supersededBy) return
  const replacement = props.events.find((e) => e.id === entry.supersededBy)
  if (replacement) emit('select', replacement)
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
  supersededCount,
  vendorIds,
  vendorName,
  visibleEntries,
})
</script>

<template>
  <div class="flex h-full min-h-0 flex-col p-4 text-sm">
    <template v-if="!headless">
      <div class="mb-1 flex items-center justify-between gap-2">
        <h2 class="font-semibold">Audit trail</h2>
        <UButton
          icon="i-lucide-download"
          variant="ghost"
          size="xs"
          aria-label="Export audit trail as JSON"
          data-testid="export-audit-trail"
          @click="exportAuditTrail"
        />
      </div>
      <p data-testid="audit-summary" class="mb-3 text-xs text-muted">
        Activity log · {{ entries.length }} events · {{ supersededCount }} superseded
      </p>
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
          <span v-if="filter.id === 'human' && humanActionCount" class="text-muted">
            ({{ humanActionCount }})
          </span>
          <span v-else-if="filter.id === 'superseded' && supersededCount" class="text-muted">
            ({{ supersededCount }})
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

      <div v-if="vendorIds.length > 1" class="flex flex-wrap items-center gap-2">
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

      <TransitionGroup v-else tag="ol" name="audit-item" class="space-y-1.5">
        <li v-for="entry in visibleEntries" :key="entry.id">
          <button
            type="button"
            :data-event-id="entry.id"
            :title="`Step ${entry.sequence}`"
            class="w-full rounded-[--ui-radius] border px-2.5 py-2 text-left hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="[
              entry.supersededBy ? 'border-dashed bg-muted' : 'border-default',
              entry.id === selectedId ? 'bg-elevated' : '',
            ]"
            @click="emit('select', entry)"
          >
            <div class="mb-1 flex items-start justify-between gap-2">
              <time class="shrink-0 text-xs tabular-nums text-muted">
                {{ formatTimestamp(entry.createdAt) }}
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

            <div v-if="entry.supersededBy" class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="text-xs text-error">Replaced by a later correction</span>
              <UButton
                size="xs"
                variant="link"
                color="warning"
                class="p-0"
                data-testid="audit-view-current-step"
                @click.stop="viewCurrentStep(entry)"
              >
                View current step
              </UButton>
            </div>
          </button>
        </li>
      </TransitionGroup>
    </div>
  </div>
</template>
