<script setup lang="ts">
import { vendorById } from '~~/fixtures/vendors'
import type { VendorRunSummary } from '~~/shared/utils/session'

const { data: health } = await useFetch('/api/health')

// Seeds the whole workspace on first visit if the database is empty, so a
// cold URL never lands on an empty workspace (FR12).
const { data: demo, pending: demoPending, error: demoError } = await useFetch('/api/demo-session')

const sessionId = computed(() => demo.value?.id ?? '')
const { events, vendors, pending: sessionPending, error: sessionError } =
  useAgentSession(sessionId.value)

const pending = computed(() => demoPending.value || (!!sessionId.value && sessionPending.value))
const error = computed(() => demoError.value ?? sessionError.value)

const { nodeTone } = useStatusTone()
const { slideUp } = useMotionPresets()

interface VendorRow {
  vendorId: string
  name: string
  tier: string
  accessScope: string[]
  status: 'blocked' | 'done' | 'running'
  recommendation?: string
  reasoning?: string
  decidedAt?: string | Date
}

const rows = computed<VendorRow[]>(() =>
  vendors.value.map((v) => {
    const identity = vendorById(v.vendorId)
    const output = v.decision?.output as
      | { recommendation?: string; reasoning?: string }
      | undefined
    return {
      vendorId: v.vendorId,
      name: identity?.name ?? v.vendorId,
      tier: identity?.tier ?? '—',
      accessScope: identity?.accessScope ?? [],
      status: v.status,
      recommendation: output?.recommendation,
      reasoning: output?.reasoning,
      decidedAt: v.decision?.createdAt,
    }
  }),
)

const attentionCount = computed(() => rows.value.filter((r) => r.status === 'blocked').length)
const lastRunAt = computed(() => rows.value[0]?.decidedAt)

function truncate(text: string | undefined, max = 90) {
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max)}…` : text
}

// Lazy, cached per vendor — the history panel is opt-in per row, so there's
// no reason to fetch all 15 historical runs before anyone's asked to see one.
const openHistoryVendorId = ref<string | null>(null)
const historyCache = ref<Record<string, VendorRunSummary[]>>({})
const historyLoading = ref(false)

async function toggleHistory(vendorId: string) {
  if (openHistoryVendorId.value === vendorId) {
    openHistoryVendorId.value = null
    return
  }
  openHistoryVendorId.value = vendorId
  if (historyCache.value[vendorId]) return

  historyLoading.value = true
  try {
    const res = await $fetch(`/api/vendors/${vendorId}/history`)
    historyCache.value[vendorId] = res.runs
  } finally {
    historyLoading.value = false
  }
}

const openHistory = computed(() =>
  openHistoryVendorId.value ? historyCache.value[openHistoryVendorId.value] : undefined,
)

// This page has no client-only component to prove hydration completed (the
// way `.vue-flow__node` does on the session pages) — a click on the SSR'd
// table can otherwise land before Vue attaches its handlers. This gives e2e
// tests a real signal to wait on instead of a guessed timeout.
const hydrated = ref(false)
onMounted(() => {
  hydrated.value = true
})
</script>

<template>
  <UContainer class="py-12">
    <div
      v-motion
      :initial="slideUp.initial"
      :enter="slideUp.enter"
      class="max-w-4xl space-y-6"
      :data-hydrated="hydrated"
    >
      <div class="flex items-start justify-between gap-4">
        <div class="space-y-1">
          <p class="text-xs font-semibold uppercase tracking-wide text-muted">
            Agent execution debugger
          </p>
          <h1 class="text-3xl font-bold">Trace</h1>
        </div>
        <UiColorModeToggle />
      </div>

      <UAlert
        v-if="health?.database !== 'connected'"
        color="error"
        :title="`Database: ${health?.database ?? 'unknown'}`"
        variant="subtle"
        icon="i-lucide-database"
      />

      <p v-if="pending" class="text-sm text-muted" role="status">Loading…</p>

      <UAlert
        v-else-if="error"
        color="error"
        title="Could not load the audit workspace"
        :description="error.statusMessage ?? error.message"
        variant="subtle"
        icon="i-lucide-triangle-alert"
      />

      <template v-else-if="demo">
        <div class="rounded-panel border border-default bg-default p-5 space-y-4">
          <div class="space-y-1">
            <h2 class="font-semibold text-lg">Vendor Access Audit</h2>
            <p class="text-sm text-muted">
              Quarterly review of vendor compliance documentation — SOC 2, DPA, and tax
              filings — for continued processor-tier access. {{ AGENT_NAME }} runs the review
              and pauses for you when its own confidence drops.
            </p>
          </div>

          <dl class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <div>
              <dt class="text-xs text-muted">Vendors</dt>
              <dd class="font-medium">{{ rows.length }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted">Needs attention</dt>
              <dd class="font-medium" :class="attentionCount ? 'text-error' : ''">
                {{ attentionCount }}
              </dd>
            </div>
            <div v-if="lastRunAt">
              <dt class="text-xs text-muted">Last run</dt>
              <dd class="font-medium">{{ new Date(lastRunAt).toLocaleDateString() }}</dd>
            </div>
          </dl>
        </div>

        <div class="rounded-panel border border-default bg-default overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="border-b border-default text-left text-xs text-muted uppercase tracking-wide">
                <tr>
                  <th class="px-4 py-2 font-medium">Vendor</th>
                  <th class="px-4 py-2 font-medium">Agent</th>
                  <th class="px-4 py-2 font-medium">Summary</th>
                  <th class="px-4 py-2 font-medium">Time</th>
                  <th class="px-4 py-2 font-medium">Status</th>
                  <th class="px-4 py-2 font-medium">Tags</th>
                  <th class="px-4 py-2 font-medium sr-only">Actions</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="row in rows" :key="row.vendorId">
                  <tr
                    class="border-b border-default last:border-b-0 hover:bg-elevated/50 cursor-pointer"
                    :data-testid="`audit-row-${row.vendorId}`"
                    @click="toggleHistory(row.vendorId)"
                  >
                    <td class="px-4 py-3 font-medium">{{ row.name }}</td>
                    <td class="px-4 py-3 text-muted text-xs">{{ AGENT_NAME }}</td>
                    <td class="px-4 py-3 text-muted max-w-md">
                      <span v-if="row.recommendation" class="text-default font-medium">{{
                        recommendationLabel(row.recommendation)
                      }}</span>
                      <span v-if="row.reasoning"> · {{ truncate(row.reasoning) }}</span>
                    </td>
                    <td class="px-4 py-3 text-muted whitespace-nowrap">
                      {{ row.decidedAt ? new Date(row.decidedAt).toLocaleDateString() : '—' }}
                    </td>
                    <td class="px-4 py-3">
                      <UiStatusBadge variant="plain" :label="nodeTone(row.status).label" :status="row.status" />
                    </td>
                    <td class="px-4 py-3">
                      <div class="flex flex-wrap gap-1">
                        <UBadge color="neutral" variant="subtle" size="sm">
                          {{ tierLabel(row.tier) }}
                        </UBadge>
                        <UBadge
                          v-for="scope in row.accessScope"
                          :key="scope"
                          color="neutral"
                          variant="subtle"
                          size="sm"
                        >
                          {{ scopeLabel(scope) }}
                        </UBadge>
                      </div>
                    </td>
                    <td class="px-4 py-3 text-right">
                      <UButton
                        :to="`/session/${sessionId}/vendor/${row.vendorId}`"
                        size="xs"
                        icon="i-lucide-bug"
                        variant="subtle"
                        :data-testid="`debug-${row.vendorId}`"
                        @click.stop
                      >
                        Debug
                      </UButton>
                    </td>
                  </tr>
                  <tr v-if="openHistoryVendorId === row.vendorId" :key="`${row.vendorId}-history`">
                    <td colspan="7" class="px-4 py-3 bg-muted border-b border-default">
                      <p class="text-xs font-medium text-muted mb-2">
                        Audit history — {{ row.name }}
                      </p>
                      <p v-if="historyLoading && !openHistory" class="text-xs text-muted">
                        Loading…
                      </p>
                      <ul v-else-if="openHistory" class="space-y-1.5">
                        <li v-for="run in openHistory" :key="run.sessionId">
                          <NuxtLink
                            :to="`/session/${run.sessionId}/vendor/${row.vendorId}`"
                            class="flex items-center gap-2 text-xs rounded px-2 py-1.5 border border-default bg-default hover:bg-elevated transition-colors duration-200"
                          >
                            <UiStatusShape :status="run.status" :size="10" />
                            <span class="text-muted whitespace-nowrap">
                              {{ new Date(run.sessionCreatedAt).toLocaleDateString() }}
                            </span>
                            <span class="font-medium">
                              {{
                                (run.decision?.output as { recommendation?: string } | undefined)
                                  ?.recommendation
                                  ? recommendationLabel(
                                    (run.decision!.output as { recommendation: string }).recommendation,
                                  )
                                  : '—'
                              }}
                            </span>
                            <UIcon name="i-lucide-arrow-right" class="size-3 ml-auto text-muted" aria-hidden="true" />
                          </NuxtLink>
                        </li>
                      </ul>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <UButton :to="`/session/${sessionId}`" variant="ghost" size="sm" icon="i-lucide-network">
            View full audit graph
          </UButton>
        </div>
      </template>
    </div>
  </UContainer>
</template>
