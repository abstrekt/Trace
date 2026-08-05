<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'
import { vendorById } from '~~/fixtures/vendors'

const props = defineProps<{
  events: TraceEvent[]
  selectedId: string | null
  /** When set, filter audit to this vendor unless the user opts into "All". */
  vendorFilter?: string | null
}>()
const emit = defineEmits<{ select: [event: TraceEvent] }>()

const showAll = ref(false)
const listRef = ref<HTMLDivElement | null>(null)

const entries = computed(() => auditTrail(props.events))

const activeFilter = computed(() => (showAll.value ? null : props.vendorFilter ?? null))

const visibleEntries = computed(() => {
  if (!activeFilter.value) return entries.value
  return entries.value.filter((e) => e.vendorId === activeFilter.value)
})

const vendorIds = computed(() => [...new Set(props.events.map((e) => e.vendorId))])

watch(
  () => props.vendorFilter,
  () => {
    showAll.value = false
  },
)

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

/** Vendor identity is stable across runs, so the fixture is a safe source
 *  here — unlike the document record, which has to come from the run itself. */
function vendorName(id: string) {
  return vendorById(id)?.name ?? id
}

function disputedCriterion(entry: TraceEvent) {
  return (entry.output as Record<string, unknown> | null)?.disputedCriterion as
    | string
    | undefined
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
</script>

<template>
  <div class="p-5 text-sm">
    <div class="flex items-center justify-between gap-2 mb-1">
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
    <p data-testid="audit-summary" class="text-xs text-muted mb-3">
      {{ entries.length }} events ·
      {{ entries.filter((e) => e.supersededBy).length }} superseded
    </p>

    <div v-if="vendorIds.length > 1" class="mb-3 flex flex-wrap items-center gap-2">
      <label class="sr-only" for="audit-vendor-filter">Filter by vendor</label>
      <USelect
        id="audit-vendor-filter"
        data-testid="audit-vendor-filter"
        :model-value="showAll ? '__all__' : (activeFilter ?? '__all__')"
        :items="[
          { label: 'All vendors', value: '__all__' },
          ...vendorIds.map((id) => ({ label: vendorName(id), value: id })),
        ]"
        size="xs"
        class="min-w-0 flex-1"
        @update:model-value="
          (v) => {
            showAll = v === '__all__'
          }
        "
      />
    </div>

    <div ref="listRef">
      <TransitionGroup tag="ol" name="audit-item" class="space-y-1.5">
        <li v-for="entry in visibleEntries" :key="entry.id">
          <button
            type="button"
            :data-event-id="entry.id"
            class="w-full text-left rounded border px-2 py-1.5 hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="[
              entry.supersededBy ? 'border-dashed bg-muted' : 'border-default',
              entry.id === selectedId ? 'ring-2 ring-primary' : '',
            ]"
            @click="emit('select', entry)"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium capitalize">{{ entry.phase }}</span>
              <UiStatusBadge
                variant="plain"
                class="shrink-0"
                :label="actorLabel(entry.actor)"
                :icon="actorIcon(entry.actor)"
                :tone="entry.actor === 'human' ? 'text-primary' : 'text-muted'"
              />
            </div>

            <div class="text-xs text-muted truncate" :title="entry.vendorId">
              {{ vendorName(entry.vendorId) }} · Step {{ entry.sequence }}
            </div>

            <!-- Lineage in words. The real event ids stay on the `title` —
                 a compliance record needs them, a reader doesn't. -->
            <div
              v-if="entry.supersededBy"
              class="text-[11px] text-error"
              :title="`Replaced by event ${entry.supersededBy}`"
            >
              Replaced by a later correction
            </div>
            <div
              v-else-if="entry.forkedFrom"
              class="text-[11px] text-primary"
              :title="`Corrects event ${entry.forkedFrom}`"
            >
              Corrects the agent's decision
              <template v-if="disputedCriterion(entry)">
                — {{ disputedCriterion(entry) }}
              </template>
            </div>
          </button>
        </li>
      </TransitionGroup>
    </div>
  </div>
</template>
