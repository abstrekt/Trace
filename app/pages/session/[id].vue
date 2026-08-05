<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'

const route = useRoute()
const sessionId = route.params.id as string

const { events, status, vendors, blockedEvent, refresh } = useAgentSession(sessionId)
const { nodes, edges, vendorIds, showHistory, supersededCount } =
  useExecutionGraph(events)
const replay = useReplay(sessionId, refresh)

const selected = ref<TraceEvent | null>(null)

/** Keep the selection pointing at live data across a refresh. */
watch(events, (list) => {
  if (!selected.value) return
  selected.value = list.find((e) => e.id === selected.value!.id) ?? null
})

function select(event: TraceEvent) {
  selected.value = event
}

// Announce status changes rather than leaving them purely visual.
const announcement = computed(() =>
  status.value === 'blocked'
    ? 'One decision is blocked and needs review.'
    : status.value === 'done'
      ? 'All vendors resolved.'
      : `Session ${status.value}.`,
)
</script>

<template>
  <div class="h-dvh flex flex-col">
    <header class="border-b px-4 py-2 flex items-center justify-between gap-4">
      <div class="flex items-baseline gap-3">
        <NuxtLink to="/" class="text-sm underline">← back</NuxtLink>
        <h1 class="font-semibold">Trace</h1>
        <span class="text-xs text-muted font-mono">
          {{ sessionId.slice(0, 8) }}
        </span>
      </div>

      <label class="flex items-center gap-2 text-sm">
        <input
          v-model="showHistory"
          type="checkbox"
          class="rounded"
        >
        Show superseded history
        <span v-if="supersededCount" class="text-xs text-muted">
          ({{ supersededCount }})
        </span>
      </label>
    </header>

    <!-- Status changes are announced, not just coloured. -->
    <p aria-live="polite" class="sr-only">{{ announcement }}</p>

    <div class="flex-1 grid lg:grid-cols-[260px_1fr_300px] min-h-0 divide-x">
      <aside class="overflow-y-auto">
        <DebuggerTaskPanel
          :status="status"
          :vendors="vendors"
          :selected-id="selected?.id ?? null"
          @select="select"
        />
      </aside>

      <main class="min-h-0 flex flex-col divide-y">
        <div class="flex-1 min-h-0">
          <DebuggerExecutionGraph
            :nodes="nodes"
            :edges="edges"
            :vendor-ids="vendorIds"
            :selected-id="selected?.id ?? null"
            @select="select"
          />
        </div>
        <div class="h-[38%] overflow-y-auto shrink-0">
          <DebuggerNodeDetail :event="selected ?? blockedEvent ?? null" :replay="replay" />
        </div>
      </main>

      <aside class="overflow-y-auto">
        <DebuggerAuditTrail
          :events="events"
          :selected-id="selected?.id ?? null"
          @select="select"
        />
      </aside>
    </div>
  </div>
</template>
