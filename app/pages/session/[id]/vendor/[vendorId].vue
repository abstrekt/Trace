<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'
import { vendorById } from '~~/fixtures/vendors'

const route = useRoute()
const sessionId = route.params.id as string
const vendorId = route.params.vendorId as string

const { events, refresh, pending, error } = useAgentSession(sessionId)
const vendorEvents = computed(() => events.value.filter((e) => e.vendorId === vendorId))

const vendor = vendorById(vendorId)

/**
 * Every route into this page comes from the vendor worklist — "Debug this
 * run" in the table, the detail card, or a historical run in that card's
 * audit history. So back goes *there*, carrying the vendor so the worklist
 * reopens on the row you left from rather than resetting to whatever needs
 * attention. It used to point at `/session/:id`, a page nothing links here
 * from — and from a historical run it landed you in an old run's full graph,
 * further from where you started, not back toward it.
 */
const backToVendors = computed(() => ({ path: '/', query: { vendor: vendorId } }))

const { nodes, pendingNodes, edges, vendorIds, showHistory } = useExecutionGraph(vendorEvents)
const replay = useReplay(sessionId, refresh)
const { nodeTone } = useStatusTone()

const selected = ref<TraceEvent | null>(null)

/**
 * What the detail panel shows before anything is clicked. A resolved vendor
 * has nothing blocked, so fall back to its decision — the one step actually
 * worth reading first — rather than leaving the panel empty.
 */
const defaultEvent = computed(() => {
  const live = activePath(vendorEvents.value)
  return (
    live.find((e) => e.status === 'blocked') ??
    live.find((e) => e.phase === 'decide') ??
    live[0] ??
    null
  )
})

watch(vendorEvents, (list) => {
  if (!selected.value) return
  selected.value = list.find((e) => e.id === selected.value!.id) ?? null
})

function select(event: TraceEvent) {
  selected.value = event
}

/** The vendor record as this run perceived it — evidence for the detail panel. */
const record = computed(() => perceivedRecord(vendorEvents.value, vendorId))

const vendorStatus = computed(() => {
  const [progress] = vendorProgress(vendorEvents.value)
  return progress?.status ?? 'running'
})
</script>

<template>
  <div class="h-dvh flex flex-col bg-muted">
    <header class="border-b border-default bg-default px-4 py-3 flex items-center justify-between gap-4">
      <div class="flex flex-wrap items-center gap-3 min-w-0">
        <NuxtLink
          :to="backToVendors"
          class="inline-flex items-center gap-1 text-sm text-muted hover:text-default transition-colors duration-200"
        >
          <UIcon name="i-lucide-arrow-left" class="size-3.5" aria-hidden="true" />
          Back to vendors
        </NuxtLink>
        <template v-if="!error && !pending && vendor">
          <h1 class="font-semibold truncate">{{ vendor.name }}</h1>
          <UiStatusBadge variant="plain" :label="nodeTone(vendorStatus).label" :status="vendorStatus" />
          <span class="text-xs text-muted">{{ tierLabel(vendor.tier) }}</span>
          <span class="text-xs text-muted">
            {{ listPhrase(vendor.accessScope.map(scopeLabel)) }}
          </span>
        </template>
      </div>
      <div class="flex items-center gap-2">
        <UCheckbox v-if="!error && !pending" v-model="showHistory" label="Show superseded history" />
        <!-- The run this vendor belongs to is a sideways move, not a way back —
             it's reachable from here, but it isn't where you came from. -->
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
        <p class="text-sm text-muted" role="status">Loading…</p>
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
        class="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-3 p-3 min-h-0"
      >
        <main class="min-h-0 flex flex-col gap-3">
          <!--
            One vendor is a single 4-step row, so the graph is a strip rather
            than half the screen — the reclaimed height goes to the evidence
            below, which is what there's actually more of to read. Superseded
            generations stack *above* the live row, so showing history needs
            both more room and fit-view to bring them back into frame.
          -->
          <div
            class="shrink-0 rounded-panel border border-default bg-default overflow-hidden transition-[height] duration-200"
            :class="showHistory ? 'h-72' : 'h-48'"
          >
            <DebuggerExecutionGraph
              :nodes="nodes"
              :pending-nodes="pendingNodes"
              :edges="edges"
              :vendor-ids="vendorIds"
              :selected-id="selected?.id ?? defaultEvent?.id ?? null"
              :fit-view="showHistory"
              @select="select"
            />
          </div>
          <div
            id="node-detail"
            tabindex="-1"
            class="flex-1 min-h-0 overflow-y-auto rounded-panel border border-default bg-default"
          >
            <DebuggerNodeDetail :event="selected ?? defaultEvent" :replay="replay" :record="record" />
          </div>
        </main>

        <aside class="overflow-y-auto rounded-panel border border-default bg-default min-h-0">
          <DebuggerAuditTrail
            :events="vendorEvents"
            :selected-id="selected?.id ?? defaultEvent?.id ?? null"
            @select="select"
          />
        </aside>
      </div>
    </Transition>
  </div>
</template>
