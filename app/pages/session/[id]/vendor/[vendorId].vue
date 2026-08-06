<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'
import { SHOW_AUDIT_PANEL } from '~/config/debugger'
import { auditTimeSpan } from '~~/shared/utils/audit'
import { activePath, auditTrail, perceivedRecord } from '~~/shared/utils/events'
import { vendorById } from '~~/fixtures/vendors'

const route = useRoute()
const sessionId = route.params.id as string
const vendorId = route.params.vendorId as string

const { events, refresh, pending, error } = useAgentSession(sessionId)
const vendorEvents = computed(() => events.value.filter((e) => e.vendorId === vendorId))

const vendor = vendorById(vendorId)

const backToVendors = computed(() => ({ path: '/', query: { vendor: vendorId } }))

const { nodes, pendingNodes, edges, vendorIds, lanes, showHistory, supersededCount } =
  useExecutionGraph(vendorEvents)
const replay = useReplay(sessionId, refresh)
const { nodeTone } = useStatusTone()
const toast = useToast()

const centerRef = ref<HTMLElement | null>(null)
const graphFullscreen = ref(false)
const auditTrailRef = ref<{ exportAuditTrail: () => void } | null>(null)

const {
  auditOpen,
  detailOpen,
  auditWidth,
  resizeAudit,
  resetAuditWidth,
} = useDebuggerLayout(centerRef)

const selected = ref<TraceEvent | null>(null)
const graphFocusNodeId = ref<string | null>(null)
const branchAnnouncement = ref('')
const pendingCorrectionJump = ref<string | null>(null)

const defaultEvent = computed(() => {
  const live = activePath(vendorEvents.value)
  return (
    live.find((e) => e.status === 'blocked') ??
    live.find((e) => e.phase === 'decide') ??
    live[0] ??
    null
  )
})

const detailEvent = computed(() => selected.value ?? defaultEvent.value)

const auditEntries = computed(() => auditTrail(vendorEvents.value))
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

watch(vendorEvents, (list) => {
  if (!selected.value) return
  selected.value = list.find((e) => e.id === selected.value!.id) ?? null
})

watch(
  () => replay.state.value,
  (current, previous) => {
    if (current === 'applied' && previous === 'submitting') {
      pendingCorrectionJump.value = vendorId
      toast.add({
        title: 'Correction applied',
        description: 'Replay started from your checkpoint.',
        color: 'success',
      })
      branchAnnouncement.value = 'Correction applied. Replay started from your checkpoint.'
    }
    if (current === 'idle' && previous === 'refreshing') {
      if (pendingCorrectionJump.value) {
        pendingCorrectionJump.value = null
        const liveDecide = activePath(vendorEvents.value, vendorId).find(
          (e) => e.phase === 'decide',
        )
        if (liveDecide) {
          selected.value = liveDecide
          graphFocusNodeId.value = liveDecide.id
        }
      }
      branchAnnouncement.value = ''
    }
  },
)

const correctionAnnouncement = computed(() =>
  replay.failure.value ? replay.failure.value.message : branchAnnouncement.value,
)

function select(event: TraceEvent) {
  selected.value = event
}

const record = computed(() => perceivedRecord(vendorEvents.value, vendorId))

const vendorStatus = computed(() => {
  const [progress] = vendorProgress(vendorEvents.value)
  return progress?.status ?? 'running'
})

const vendorSummary = computed(() => {
  if (!vendor) return ''
  return `${vendorEvents.value.length} steps on the record`
})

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
          :to="backToVendors"
          class="inline-flex items-center gap-1 text-sm text-muted hover:text-default transition-colors duration-200 shrink-0"
        >
          <UIcon name="i-lucide-arrow-left" class="size-3.5" aria-hidden="true" />
          Back to vendors
        </NuxtLink>
        <template v-if="!error && !pending && vendor">
          <div class="flex items-center gap-2.5 min-w-0">
            <UiVendorLogo :vendor-id="vendor.id" :name="vendor.name" :size="30" />
            <h1 class="text-lg font-semibold leading-tight truncate">{{ vendor.name }}</h1>
          </div>
          <UiStatusBadge variant="plain" :label="nodeTone(vendorStatus).label" :status="vendorStatus" />
          <p class="text-sm text-muted truncate min-w-0">{{ vendorSummary }}</p>
          <div class="flex flex-wrap gap-1">
            <UBadge color="neutral" variant="subtle" size="sm">{{ tierLabel(vendor.tier) }}</UBadge>
            <UBadge
              v-for="scope in vendor.accessScope"
              :key="scope"
              color="neutral"
              variant="subtle"
              size="sm"
            >
              {{ scopeLabel(scope) }}
            </UBadge>
          </div>
        </template>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <UButton
          v-if="!error && !pending"
          :to="`/session/${sessionId}`"
          variant="ghost"
          size="sm"
          icon="i-lucide-network"
        >
          View full run
        </UButton>
        <UiColorModeToggle />
      </div>
    </header>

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
        v-else-if="!vendor || vendorEvents.length === 0"
        key="not-found"
        class="flex-1 flex items-center justify-center p-8"
      >
        <div class="max-w-sm text-center space-y-3">
          <h2 class="font-semibold">No record of this vendor in this run</h2>
          <UButton to="/" variant="subtle" icon="i-lucide-arrow-left">
            Back to vendors
          </UButton>
        </div>
      </div>

      <div
        v-else
        key="content"
        class="flex-1 flex flex-col lg:flex-row gap-0 p-3 min-h-0"
      >
        <p class="sr-only" role="status" aria-live="polite">
          {{ vendor?.name }} is {{ nodeTone(vendorStatus).label }}.
          {{ vendorEvents.length }} steps on the record.
        </p>
        <p aria-live="assertive" class="sr-only">{{ correctionAnnouncement }}</p>

        <main
          ref="centerRef"
          class="flex-1 min-w-0 min-h-0 flex flex-col gap-0 mb-3 lg:mb-0"
          :class="{ 'lg:mr-2': !detailOpen }"
        >
          <section
            class="min-h-0 flex flex-col rounded-panel border border-default bg-muted overflow-hidden transition-[height] duration-300 ease-in-out"
            :class="graphFullscreen ? 'flex-1' : showHistory ? 'h-64' : 'h-40'"
          >
            <DebuggerPanelShell
              eyebrow="Execution"
              title="Graph"
              :collapsible="false"
              header-class="bg-default"
              class="h-full"
            >
              <template #toolbar>
                <UCheckbox v-model="showHistory" label="Show superseded history">
                  <template v-if="supersededCount" #label>
                    Show superseded history
                    <span class="text-xs text-muted">({{ supersededCount }})</span>
                  </template>
                </UCheckbox>
              </template>
              <DebuggerVendorStepper
                v-if="vendorIds.length === 1"
                :nodes="nodes"
                :pending-nodes="pendingNodes"
                :selected-id="selected?.id ?? defaultEvent?.id ?? null"
                @select="select"
              />
              <DebuggerExecutionGraph
                v-else
                v-model:fullscreen="graphFullscreen"
                :nodes="nodes"
                :pending-nodes="pendingNodes"
                :edges="edges"
                :vendor-ids="vendorIds"
                :lanes="lanes"
                :selected-id="selected?.id ?? defaultEvent?.id ?? null"
                :focus-node-id="graphFocusNodeId"
                :fit-view="showHistory"
                controls-variant="zoom-only"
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
              :record="record"
              :events="vendorEvents"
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

          <aside
            class="shrink-0 min-h-0 flex flex-col rounded-panel border border-default bg-default overflow-hidden w-full lg:w-(--panel-width) lg:self-stretch"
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
                headless
                default-activity-filter="human"
                :events="vendorEvents"
                :selected-id="selected?.id ?? defaultEvent?.id ?? null"
                @select="select"
              />
            </DebuggerPanelShell>
          </aside>
        </template>
      </div>
    </Transition>
  </div>
</template>
