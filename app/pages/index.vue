<script setup lang="ts">
import type { VendorFilters } from '~/composables/useAuditRows'
import type { VendorRunSummary } from '~~/shared/utils/session'

const { data: health } = await useFetch('/api/health')

// Seeds the whole workspace on first visit if the database is empty, so a
// cold URL never lands on an empty workspace (FR12).
const { data: demo, pending: demoPending, error: demoError } = await useFetch('/api/demo-session')

const sessionId = computed(() => demo.value?.id ?? '')
const { vendors, pending: sessionPending, error: sessionError } =
  useAgentSession(sessionId.value)

const pending = computed(() => demoPending.value || (!!sessionId.value && sessionPending.value))
const error = computed(() => demoError.value ?? sessionError.value)

const { slideUp } = useMotionPresets()

const {
  rows,
  filteredRows,
  filters,
  facets,
  activeFilterCount,
  resetFilters,
  attentionQueue,
  attentionCount,
  runState,
  lastRunAt,
} = useAuditRows(vendors)

const { nodeTone } = useStatusTone()

/**
 * What the agent is doing, in the operator's words. The header used to carry
 * only the product name and a tagline, which left the run's state — the one
 * thing an execution debugger has to lead with — as a number in a sidebar
 * card.
 */
const runSummary = computed(() => {
  if (attentionCount.value > 0) {
    const noun = attentionCount.value === 1 ? 'vendor needs' : 'vendors need'
    return `Paused — ${attentionCount.value} ${noun} your review`
  }
  if (runState.value === 'running') return 'Working through the vendor list'
  return 'Review complete — every vendor decided'
})

const route = useRoute()
const router = useRouter()

const selectedVendorId = ref<string | null>(null)
const selectedVendor = computed(
  () => rows.value.find((r) => r.vendorId === selectedVendorId.value) ?? null,
)

/**
 * The selection lives in `?vendor=`, not just in memory, so returning from a
 * vendor's debug view reopens the row you left from. `replace`, not `push` —
 * clicking down a list of vendors is browsing one page, not visiting six, and
 * each one landing in history would make Back mean "the previous row I
 * glanced at" instead of "the page before this one".
 */
function select(vendorId: string) {
  selectedVendorId.value = vendorId
  router.replace({ query: { ...route.query, vendor: vendorId } })
}

/** Jump to the head of the review queue — used by the header's primary
 *  action and the agent card's attention count. */
function openQueue() {
  const first = attentionQueue.value[0]
  if (first) select(first.vendorId)
}

function clearSelection() {
  selectedVendorId.value = null
  const { vendor: _vendor, ...rest } = route.query
  router.replace({ query: rest })
}

// The filter panel never mutates what it's given — it hands back a whole new
// object, and this is the only place filter state is written.
function applyFilters(next: VendorFilters) {
  filters.value = next
}

// Lazy, cached per vendor — the detail card is opt-in, so there's no reason to
// fetch every vendor's historical runs before anyone's asked to see one.
const historyCache = ref<Record<string, VendorRunSummary[]>>({})
const historyPending = ref(false)

watch(selectedVendorId, async (vendorId) => {
  if (!vendorId || historyCache.value[vendorId]) return
  historyPending.value = true
  try {
    const res = await $fetch(`/api/vendors/${vendorId}/history`)
    historyCache.value[vendorId] = res.runs
  } finally {
    historyPending.value = false
  }
})

const selectedHistory = computed(() =>
  selectedVendorId.value ? historyCache.value[selectedVendorId.value] : undefined,
)

// This page has no client-only component to prove hydration completed (the
// way `.vue-flow__node` does on the session pages) — a click on the SSR'd
// table can otherwise land before Vue attaches its handlers. This gives e2e
// tests a real signal to wait on instead of a guessed timeout.
const hydrated = ref(false)
onMounted(() => {
  hydrated.value = true
})

/**
 * Opening on the vendor that needs a human is the whole point of the page,
 * but only *after* hydration: a default chosen during SSR would put the
 * server's idea of the selection into markup the client then has to agree
 * with. An explicit `?vendor=` wins over that default — that's someone coming
 * back from a vendor's debug view, and dropping them on a different row would
 * lose the place they were keeping.
 *
 * Watched rather than done once in `onMounted`, because arriving here by
 * client-side navigation mounts the page before `useAgentSession` has
 * answered — at which point there are no rows to choose from and a
 * mount-time pick silently resolves to nothing.
 */
watch(
  [hydrated, rows],
  () => {
    if (!hydrated.value || selectedVendorId.value || rows.value.length === 0) return

    const asked = typeof route.query.vendor === 'string' ? route.query.vendor : null
    const requested = asked && rows.value.some((r) => r.vendorId === asked) ? asked : null

    selectedVendorId.value = requested ?? attentionQueue.value[0]?.vendorId ?? null
  },
  { immediate: true },
)
</script>

<template>
  <div
    class="h-dvh flex flex-col bg-muted"
    data-testid="home-shell"
    :data-hydrated="hydrated"
  >
    <header class="border-b border-default bg-default px-4 py-3 flex items-center justify-between gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <h1 class="text-2xl font-bold shrink-0">Trace</h1>
        <!-- The run's state, not the product's tagline. Status arrives via
             StatusBadge's `status` prop so it's shape-encoded, not colour
             alone. -->
        <div v-if="!pending && !error" class="flex items-center gap-2 min-w-0">
          <UiStatusBadge
            variant="plain"
            :label="nodeTone(runState).label"
            :status="runState"
          />
          <p class="text-sm text-muted truncate" data-testid="run-summary">{{ runSummary }}</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <UButton
          v-if="attentionCount"
          size="sm"
          icon="i-lucide-circle-alert"
          data-testid="review-queue-action"
          @click="openQueue"
        >
          Review {{ attentionCount }}
        </UButton>
        <UButton
          v-if="sessionId"
          :to="`/session/${sessionId}`"
          variant="ghost"
          size="sm"
          icon="i-lucide-network"
        >
          View full audit graph
        </UButton>
        <UiColorModeToggle />
      </div>
    </header>

    <UAlert
      v-if="health?.database !== 'connected'"
      color="error"
      :title="`Database: ${health?.database ?? 'unknown'}`"
      variant="subtle"
      icon="i-lucide-database"
      class="m-3"
    />

    <p v-if="pending" class="p-4 text-sm text-muted" role="status">Loading…</p>

    <UAlert
      v-else-if="error"
      color="error"
      title="Could not load the audit workspace"
      :description="error.statusMessage ?? error.message"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      class="m-3"
    />

    <!--
      Three fixed tracks, never rearranged by what's selected: the detail
      column is always mounted and renders its own empty state, so choosing a
      vendor never reflows the table it was chosen from.
    -->
    <div
      v-else
      v-motion
      :initial="slideUp.initial"
      :enter="slideUp.enter"
      class="flex-1 grid gap-3 p-3 min-h-0 grid-cols-1 lg:grid-cols-[260px_1fr] xl:grid-cols-[260px_1fr_380px]"
    >
      <!-- Each panel scrolls itself; the page never does. -->
      <aside class="min-h-0 flex flex-col gap-3 overflow-y-auto">
        <HomeAgentCard
          :vendor-count="rows.length"
          :attention-count="attentionCount"
          :last-run-at="lastRunAt"
          @open-queue="openQueue"
        />
      </aside>

      <section class="min-h-0 overflow-auto rounded-panel border border-default bg-default">
        <HomeTableToolbar
          :filters="filters"
          :facets="facets"
          :active-count="activeFilterCount"
          :shown-count="filteredRows.length"
          :total-count="rows.length"
          @update:filters="applyFilters"
          @reset="resetFilters"
        />
        <HomeVendorTable
          :rows="filteredRows"
          :selected-vendor-id="selectedVendorId"
          :session-id="sessionId"
          @select="select"
          @reset="resetFilters"
        />
      </section>

      <aside class="min-h-0 overflow-y-auto rounded-panel border border-default bg-default">
        <HomeVendorDetailCard
          :vendor="selectedVendor"
          :history="selectedHistory"
          :history-pending="historyPending"
          :session-id="sessionId"
          :queue="attentionQueue"
          @close="clearSelection"
          @select="select"
        />
      </aside>
    </div>
  </div>
</template>
