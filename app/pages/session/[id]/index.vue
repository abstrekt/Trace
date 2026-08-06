<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'

const route = useRoute()
const sessionId = route.params.id as string

const { events, status, vendors, blockedEvent, blockedEvents, refresh, pending, error } =
  useAgentSession(sessionId)

const attentionOnly = ref(false)
const visibleVendors = computed(() =>
  attentionOnly.value ? vendors.value.filter((v) => v.status === 'blocked') : vendors.value,
)
const visibleEvents = computed(() => {
  if (!attentionOnly.value) return events.value
  const blockedVendorIds = new Set(visibleVendors.value.map((v) => v.vendorId))
  return events.value.filter((e) => blockedVendorIds.has(e.vendorId))
})

const { nodes, pendingNodes, edges, vendorIds, showHistory, supersededCount } =
  useExecutionGraph(visibleEvents)
const replay = useReplay(sessionId, refresh)
const { taskOpen, auditOpen, toggleTask, toggleAudit, gridClass } = usePanelCollapse()
const toast = useToast()
const { sessionTone } = useStatusTone()

const selected = ref<TraceEvent | null>(null)
const hasAutoSelected = ref(false)
const graphFocusNodeId = ref<string | null>(null)
const branchAnnouncement = ref('')

const effectiveSelectedId = computed(
  () => selected.value?.id ?? blockedEvent.value?.id ?? null,
)

const resolvedVendorCount = computed(
  () => vendors.value.filter((v) => v.status === 'done').length,
)

const auditVendorFilter = computed(() => selected.value?.vendorId ?? null)

const detailEvent = computed(() => selected.value ?? blockedEvent.value ?? null)
/** The vendor record as this run perceived it — evidence for the detail panel. */
const detailRecord = computed(() =>
  detailEvent.value ? perceivedRecord(events.value, detailEvent.value.vendorId) : null,
)

watch(events, (list) => {
  if (!selected.value) return
  selected.value = list.find((e) => e.id === selected.value!.id) ?? null
})

watch(
  () => [pending.value, blockedEvent.value?.id, status.value] as const,
  ([isPending, blockedId, sessionStatus]) => {
    if (hasAutoSelected.value || isPending || !blockedId || sessionStatus !== 'blocked') return
    const blocked = blockedEvent.value!
    selected.value = blocked
    graphFocusNodeId.value = blocked.id
    hasAutoSelected.value = true
  },
  { immediate: true },
)

watch(
  () => replay.state.value,
  (current, previous) => {
    if (current === 'applied' && previous === 'submitting') {
      toast.add({
        title: 'Correction applied',
        description: 'Replay started from your checkpoint.',
        color: 'success',
      })
      branchAnnouncement.value = 'Correction applied. Replay started from your checkpoint.'
    }
    if (current === 'idle' && previous === 'refreshing') {
      branchAnnouncement.value = ''
    }
  },
)

function select(event: TraceEvent) {
  selected.value = event
}

const announcement = computed(() => {
  if (pending.value) return ''
  if (error.value) return 'Could not load this session.'
  const waiting = blockedEvents.value.length
  return status.value === 'blocked'
    ? `${waiting} decision${waiting === 1 ? '' : 's'} need${waiting === 1 ? 's' : ''} attention and review.`
    : status.value === 'done'
      ? 'All vendors resolved.'
      : `Session ${status.value}.`
})

const correctionAnnouncement = computed(() =>
  replay.failure.value ? replay.failure.value.message : branchAnnouncement.value,
)
</script>

<template>
  <div class="h-dvh flex flex-col bg-muted">
    <header class="border-b border-default bg-default px-4 py-3 flex items-center justify-between gap-4">
      <div class="flex flex-wrap items-center gap-3">
        <NuxtLink to="/" class="inline-flex items-center gap-1 text-sm text-muted hover:text-default transition-colors duration-200">
          <UIcon name="i-lucide-arrow-left" class="size-3.5" aria-hidden="true" />
          Back
        </NuxtLink>
        <h1 class="font-semibold">Trace</h1>
        <template v-if="!error && !pending">
          <UiStatusBadge
            data-testid="header-session-status"
            :label="sessionTone(status).label"
            :tone="sessionTone(status).badge"
            :icon="sessionTone(status).icon"
          />
          <span class="text-xs text-muted">
            {{ resolvedVendorCount }}/{{ vendors.length }} vendors resolved
          </span>
        </template>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          v-if="!error && !pending"
          size="xs"
          variant="ghost"
          :icon="taskOpen ? 'i-lucide-panel-left-close' : 'i-lucide-panel-left-open'"
          :aria-label="taskOpen ? 'Hide task panel' : 'Show task panel'"
          @click="toggleTask"
        />
        <UButton
          v-if="!error && !pending"
          size="xs"
          variant="ghost"
          :icon="auditOpen ? 'i-lucide-panel-right-close' : 'i-lucide-panel-right-open'"
          :aria-label="auditOpen ? 'Hide audit trail' : 'Show audit trail'"
          @click="toggleAudit"
        />
        <UCheckbox
          v-if="!error"
          v-model="attentionOnly"
          data-testid="attention-only-filter"
          label="Needs attention only"
        />
        <UCheckbox
          v-if="!error"
          v-model="showHistory"
          label="Show superseded history"
        >
          <template v-if="supersededCount" #label>
            Show superseded history
            <span class="text-xs text-muted">({{ supersededCount }})</span>
          </template>
        </UCheckbox>
        <UiColorModeToggle />
      </div>
    </header>

    <p aria-live="polite" class="sr-only">{{ announcement }}</p>
    <p aria-live="assertive" class="sr-only">{{ correctionAnnouncement }}</p>

    <Transition name="fade" mode="out-in">
      <div v-if="error" key="error" class="flex-1 flex items-center justify-center p-8">
        <div class="max-w-sm text-center space-y-3">
          <h2 class="font-semibold">Could not load this session</h2>
          <p class="text-sm text-muted">
            {{ error.statusMessage ?? error.message ?? 'The session may not exist, or the database is unreachable.' }}
          </p>
          <UButton to="/" variant="subtle" icon="i-lucide-arrow-left">Back to start</UButton>
        </div>
      </div>

      <div v-else-if="pending" key="pending" class="flex-1 flex items-center justify-center">
        <p class="text-sm text-muted" role="status">Loading session…</p>
      </div>

      <div
        v-else
        key="content"
        class="flex-1 grid gap-3 p-3 min-h-0"
        :class="gridClass"
      >
        <aside
          v-if="taskOpen"
          class="overflow-y-auto rounded-panel border border-default bg-default min-h-0"
        >
          <DebuggerTaskPanel
            :status="status"
            :vendors="visibleVendors"
            :selected-id="effectiveSelectedId"
            @select="select"
          />
        </aside>

        <main class="min-h-0 flex flex-col gap-3">
          <div class="flex-1 min-h-0 rounded-panel border border-default bg-default overflow-hidden">
            <DebuggerExecutionGraph
              :nodes="nodes"
              :pending-nodes="pendingNodes"
              :edges="edges"
              :vendor-ids="vendorIds"
              :selected-id="effectiveSelectedId"
              :focus-node-id="graphFocusNodeId"
              @select="select"
            />
          </div>
          <div
            id="node-detail"
            tabindex="-1"
            class="min-h-70 max-h-[45%] overflow-y-auto shrink-0 rounded-panel border border-default bg-default"
          >
            <DebuggerNodeDetail :event="detailEvent" :replay="replay" :record="detailRecord" />
          </div>
        </main>

        <aside
          v-if="auditOpen"
          class="overflow-y-auto rounded-panel border border-default bg-default min-h-0"
        >
          <DebuggerAuditTrail
            :events="events"
            :selected-id="effectiveSelectedId"
            :vendor-filter="auditVendorFilter"
            @select="select"
          />
        </aside>
      </div>
    </Transition>
  </div>
</template>
