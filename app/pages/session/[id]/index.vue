<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'
import { SHOW_AUDIT_PANEL } from '~/config/debugger'
import { auditTimeSpan } from '~~/shared/utils/audit'
import { activePath, auditTrail, perceivedRecord } from '~~/shared/utils/events'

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

const blockedVendorCount = computed(
  () => vendors.value.filter((v) => v.status === 'blocked').length,
)

function focusAttentionOnly() {
  attentionOnly.value = true
}

const {
  nodes,
  pendingNodes,
  edges,
  vendorIds,
  lanes,
  showHistory,
  supersededCount,
} = useExecutionGraph(visibleEvents)
const replay = useReplay(sessionId, refresh)
const toast = useToast()

const centerRef = ref<HTMLElement | null>(null)
const graphFullscreen = ref(false)
const auditTrailRef = ref<{ exportAuditTrail: () => void } | null>(null)
const auditFollowSelection = ref(false)

const {
  taskOpen,
  auditOpen,
  detailOpen,
  taskWidth,
  auditWidth,
  resizeTask,
  resizeAudit,
  resetTaskWidth,
  resetAuditWidth,
} = useDebuggerLayout(centerRef)

const selected = ref<TraceEvent | null>(null)
const hasAutoSelected = ref(false)
const graphFocusNodeId = ref<string | null>(null)
const graphFocusVendorRequest = ref<{ vendorId: string; seq: number } | null>(null)
let focusSeq = 0
const branchAnnouncement = ref('')
/** Vendor to jump to after a correction refresh — cleared once handled. */
const pendingCorrectionJump = ref<string | null>(null)

const effectiveSelectedId = computed(
  () => selected.value?.id ?? blockedEvent.value?.id ?? null,
)

const auditEntries = computed(() => auditTrail(events.value))
const auditSupersededCount = computed(
  () => auditEntries.value.filter((e) => e.supersededBy).length,
)
const auditMeta = computed(() => {
  const span = auditTimeSpan(auditEntries.value)
  const count = auditEntries.value.length
  if (!span) return `${count} events · ${auditSupersededCount.value} superseded`
  const superseded =
    auditSupersededCount.value > 0 ? ` · ${auditSupersededCount.value} superseded` : ''
  return `${count} events · ${span}${superseded}`
})

const detailEvent = computed(() => selected.value ?? blockedEvent.value ?? null)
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
      const corrected = events.value.find((e) => e.id === replay.context.value.eventId)
      if (corrected) pendingCorrectionJump.value = corrected.vendorId
      toast.add({
        title: 'Correction applied',
        description: 'Replay started from your checkpoint.',
        color: 'success',
      })
      branchAnnouncement.value = 'Correction applied. Replay started from your checkpoint.'
    }
    if (current === 'idle' && previous === 'refreshing') {
      if (pendingCorrectionJump.value) {
        const vendorId = pendingCorrectionJump.value
        pendingCorrectionJump.value = null
        const liveDecide = activePath(events.value, vendorId).find((e) => e.phase === 'decide')
        if (liveDecide) {
          selected.value = liveDecide
          graphFocusNodeId.value = liveDecide.id
        }
      }
      branchAnnouncement.value = ''
    }
  },
)

function select(event: TraceEvent) {
  selected.value = event
}

function selectFromList(event: TraceEvent) {
  selected.value = event
  focusSeq++
  graphFocusVendorRequest.value = { vendorId: event.vendorId, seq: focusSeq }
}

function reviewNext() {
  const first = blockedEvents.value[0]
  if (first) select(first)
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

function exportAuditTrail() {
  auditTrailRef.value?.exportAuditTrail()
}
</script>

<template>
  <div class="h-dvh flex flex-col bg-default">
    <header
      v-show="!graphFullscreen"
      class="border-b border-default bg-default px-4 py-3 flex items-center justify-between gap-4"
    >
      <div class="flex flex-wrap items-center gap-3 min-w-0">
        <NuxtLink
          to="/"
          class="inline-flex items-center gap-1 text-sm text-muted hover:text-default transition-colors duration-200 shrink-0"
        >
          <UIcon name="i-lucide-arrow-left" class="size-3.5" aria-hidden="true" />
          Back to worklist
        </NuxtLink>
        <template v-if="!error && !pending">
          <h1 class="text-lg font-semibold shrink-0">Vendor access review</h1>
          <p class="text-sm text-muted truncate min-w-0" data-testid="session-run-summary">
            {{ announcement }}
          </p>
        </template>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <UButton
          v-if="!error && !pending && blockedEvents.length"
          size="sm"
          icon="i-lucide-circle-alert"
          data-testid="review-next-action"
          @click="reviewNext"
        >
          Review next
        </UButton>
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
        class="flex-1 flex flex-col lg:flex-row gap-0 p-3 min-h-0"
      >
        <!-- Task panel -->
        <aside
          v-show="!graphFullscreen"
          class="shrink-0 min-h-0 flex flex-col rounded-panel border border-default bg-default overflow-hidden mb-3 lg:mb-0 w-full lg:w-(--panel-width)"
          :style="{ '--panel-width': taskOpen ? `${taskWidth}px` : '2rem' }"
        >
          <DebuggerPanelShell
            v-model:open="taskOpen"
            eyebrow="Task"
            title="Worklist"
            :meta="`${visibleVendors.length} vendors`"
            collapse-edge="left"
            rail-label="Task"
          >
            <DebuggerTaskPanel
              v-model:attention-only="attentionOnly"
              :vendors="visibleVendors"
              :selected-id="effectiveSelectedId"
              @select="selectFromList"
            />
          </DebuggerPanelShell>
        </aside>

        <DebuggerPanelResizeHandle
          v-if="taskOpen && !graphFullscreen"
          direction="horizontal"
          label="Resize task panel"
          @resize="resizeTask"
          @reset="resetTaskWidth"
        />

        <!-- Center column -->
        <main
          ref="centerRef"
          class="flex-1 min-w-0 min-h-0 flex flex-col gap-0 mb-3 lg:mb-0"
          :class="{
            'lg:ml-2': !graphFullscreen && !taskOpen,
            'lg:mr-2': !detailOpen,
          }"
        >
          <section
            class="min-h-0 flex flex-col rounded-panel border border-default bg-muted overflow-hidden flex-1"
          >
            <DebuggerPanelShell
              title="Graph"
              :meta="`${vendorIds.length} vendors`"
              :collapsible="false"
              header-class="bg-default"
              class="h-full"
            >
              <template #eyebrow>
                <button
                  v-if="status === 'blocked' && blockedVendorCount > 0"
                  type="button"
                  class="text-xs font-semibold uppercase tracking-wide rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  :class="attentionOnly ? 'text-default' : 'text-toned hover:text-default'"
                  :aria-pressed="attentionOnly"
                  data-testid="graph-attention-eyebrow"
                  @click="focusAttentionOnly"
                >
                  {{ blockedVendorCount }} vendor{{ blockedVendorCount === 1 ? '' : 's' }} at review gate
                </button>
                <p v-else class="text-xs font-semibold uppercase tracking-wide text-muted">
                  Execution
                </p>
              </template>
              <template #toolbar>
                <UCheckbox v-model="showHistory" label="Show superseded history">
                  <template v-if="supersededCount" #label>
                    Show superseded history
                    <span class="text-xs text-muted">({{ supersededCount }})</span>
                  </template>
                </UCheckbox>
              </template>
              <DebuggerExecutionGraph
                v-model:fullscreen="graphFullscreen"
                :nodes="nodes"
                :pending-nodes="pendingNodes"
                :edges="edges"
                :vendor-ids="vendorIds"
                :lanes="lanes"
                :events="events"
                :selected-id="effectiveSelectedId"
                :focus-node-id="graphFocusNodeId"
                :focus-vendor-request="graphFocusVendorRequest"
                :fit-view="false"
                @select="select"
              />
            </DebuggerPanelShell>
          </section>
        </main>

        <DebuggerPanelResizeHandle
          v-if="detailOpen"
          direction="horizontal"
          label="Resize step detail panel"
          @resize="resizeAudit"
          @reset="resetAuditWidth"
        />

        <!-- Step detail panel (right column) -->
        <aside
          id="node-detail"
          tabindex="-1"
          class="shrink-0 min-h-0 flex flex-col rounded-panel border border-default bg-default overflow-hidden w-full lg:w-(--panel-width) lg:self-stretch"
          :style="{ '--panel-width': detailOpen ? `${auditWidth}px` : '2rem' }"
        >
          <DebuggerPanelShell
            v-model:open="detailOpen"
            eyebrow="Step"
            title="Step detail"
            collapse-edge="right"
            rail-label="Detail"
            class="h-full"
          >
            <DebuggerNodeDetail
              :event="detailEvent"
              :replay="replay"
              :record="detailRecord"
              :events="events"
              @select="select"
            />
          </DebuggerPanelShell>
        </aside>

        <template v-if="SHOW_AUDIT_PANEL">
          <DebuggerPanelResizeHandle
            v-if="auditOpen"
            direction="horizontal"
            label="Resize audit trail panel"
            @resize="resizeAudit"
            @reset="resetAuditWidth"
          />

          <!-- Audit panel -->
          <aside
            class="shrink-0 min-h-0 flex flex-col rounded-panel border border-default bg-default overflow-hidden w-full lg:w-(--panel-width)"
            :style="{ '--panel-width': auditOpen ? `${auditWidth}px` : '2rem' }"
          >
            <DebuggerPanelShell
              v-model:open="auditOpen"
              eyebrow="Audit"
              title="Audit trail"
              :meta="auditMeta"
              collapse-edge="right"
              rail-label="Audit"
            >
              <template #toolbar>
                <UButton
                  icon="i-lucide-download"
                  variant="ghost"
                  size="xs"
                  aria-label="Export audit trail as JSON"
                  data-testid="export-audit-trail"
                  @click="exportAuditTrail"
                />
              </template>
              <DebuggerAuditTrail
                ref="auditTrailRef"
                v-model:follow-selection="auditFollowSelection"
                headless
                show-follow-toggle
                :events="events"
                :selected-id="effectiveSelectedId"
                :follow-vendor-id="selected?.vendorId ?? null"
                @select="select"
              />
            </DebuggerPanelShell>
          </aside>
        </template>
      </div>
    </Transition>
  </div>
</template>
