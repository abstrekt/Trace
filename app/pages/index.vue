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
  attentionCount,
  lastRunAt,
} = useAuditRows(vendors)

const selectedVendorId = ref<string | null>(null)
const selectedVendor = computed(
  () => rows.value.find((r) => r.vendorId === selectedVendorId.value) ?? null,
)

function select(vendorId: string) {
  selectedVendorId.value = vendorId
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
  // Opening on the vendor that needs a human is the whole point of the page,
  // but only *after* hydration: a default chosen during SSR would put the
  // server's idea of the selection into markup the client then has to agree
  // with. Doing it here means there's one selection, made once, on the client.
  selectedVendorId.value = rows.value.find((r) => r.status === 'blocked')?.vendorId ?? null
})
</script>

<template>
  <div
    class="h-dvh flex flex-col bg-muted"
    data-testid="home-shell"
    :data-hydrated="hydrated"
  >
    <header class="border-b border-default bg-default px-4 py-3 flex items-center justify-between gap-4">
      <div class="flex items-baseline gap-3">
        <h1 class="text-2xl font-bold">Trace</h1>
        <p class="text-xs font-semibold uppercase tracking-wide text-muted">
          Agent execution debugger
        </p>
      </div>

      <div class="flex items-center gap-2">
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
      class="flex-1 grid gap-3 p-3 min-h-0 grid-cols-1 lg:grid-cols-[280px_1fr] xl:grid-cols-[280px_1fr_380px]"
    >
      <!-- Each panel scrolls itself; the page never does. -->
      <aside class="min-h-0 flex flex-col gap-3 overflow-y-auto">
        <HomeAgentCard
          :vendor-count="rows.length"
          :attention-count="attentionCount"
          :last-run-at="lastRunAt"
        />
        <HomeFilterPanel
          :filters="filters"
          :facets="facets"
          :active-count="activeFilterCount"
          @update:filters="applyFilters"
          @reset="resetFilters"
        />
      </aside>

      <section class="min-h-0 overflow-y-auto rounded-panel border border-default bg-default">
        <HomeVendorTable
          :rows="filteredRows"
          :selected-vendor-id="selectedVendorId"
          :session-id="sessionId"
          @select="select"
        />
      </section>

      <aside class="min-h-0 overflow-y-auto rounded-panel border border-default bg-default">
        <HomeVendorDetailCard
          :vendor="selectedVendor"
          :history="selectedHistory"
          :history-pending="historyPending"
          :session-id="sessionId"
          @close="selectedVendorId = null"
        />
      </aside>
    </div>
  </div>
</template>
