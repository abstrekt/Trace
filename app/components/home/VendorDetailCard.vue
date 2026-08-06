<script setup lang="ts">
import type { VendorRow } from '~/composables/useAuditRows'
import type { VendorRunSummary } from '~~/shared/utils/session'
import { REVIEW_THRESHOLD } from '~~/fixtures/vendors'

/**
 * One vendor, opened alongside the table: what this run concluded, and every
 * run before it.
 *
 * Fetches nothing — history arrives as a prop so the page owns the request and
 * its cache, and this card stays a pure rendering of whatever it's handed.
 */
const props = defineProps<{
  vendor: VendorRow | null
  history?: VendorRunSummary[]
  historyPending: boolean
  sessionId: string
  /** Everyone still waiting on a human, in table order. */
  queue: VendorRow[]
}>()

defineEmits<{ close: []; select: [vendorId: string] }>()

/**
 * Where this vendor sits in the review queue, and who comes after it.
 *
 * Four vendors stop at the gate, so clearing one and being handed the next is
 * the actual operator loop. Without this the card ends at "Debug this run" and
 * the queue has to be reconstructed from the table by eye.
 */
const queueIndex = computed(() =>
  props.vendor ? props.queue.findIndex((v) => v.vendorId === props.vendor!.vendorId) : -1,
)

const nextInQueue = computed(() => {
  if (props.queue.length < 2) return null
  // Wraps: from the last gated vendor, "next" is the first one still open.
  const from = queueIndex.value === -1 ? -1 : queueIndex.value
  return props.queue[(from + 1) % props.queue.length] ?? null
})

const { nodeTone } = useStatusTone()

/**
 * Which run the "This run" section currently shows. `null` means "the
 * vendor's own current data" (the default); clicking a history row's body
 * swaps this to that run's summary without navigating away.
 */
const previewedRun = ref<VendorRunSummary | null>(null)

watch(
  () => props.vendor?.vendorId,
  () => {
    previewedRun.value = null
  },
)

interface RunOutput {
  recommendation?: string
  reasoning?: string
  confidence?: number
}

function runOutput(run: VendorRunSummary): RunOutput | undefined {
  return run.decision?.output as RunOutput | undefined
}

function runRecommendation(run: VendorRunSummary): string {
  const recommendation = runOutput(run)?.recommendation
  return recommendation ? recommendationLabel(recommendation) : '—'
}

const displayRecommendation = computed(() =>
  previewedRun.value ? runOutput(previewedRun.value)?.recommendation : props.vendor?.recommendation,
)
const displayReasoning = computed(() =>
  previewedRun.value ? runOutput(previewedRun.value)?.reasoning : props.vendor?.reasoning,
)
const displayDecidedAt = computed(() =>
  previewedRun.value ? previewedRun.value.decision?.createdAt : props.vendor?.decidedAt,
)
/** The card states what the agent concluded without stating how sure it was —
 *  which is the thing that decided whether a human was asked at all. */
const displayConfidence = computed(() =>
  previewedRun.value ? runOutput(previewedRun.value)?.confidence : props.vendor?.confidence,
)
</script>

<template>
  <!-- The empty state names the queue instead of describing the widget: on a
       page where four vendors are parked at a gate, "select a vendor" is the
       one thing the operator doesn't need told. -->
  <div v-if="!vendor" class="h-full flex items-center justify-center p-6">
    <div class="max-w-56 text-center space-y-2">
      <UIcon
        :name="queue.length ? 'i-lucide-circle-alert' : 'i-lucide-mouse-pointer-click'"
        class="size-5"
        :class="queue.length ? 'text-error' : 'text-muted'"
        aria-hidden="true"
      />
      <template v-if="queue.length">
        <p class="text-sm">
          {{ queue.length }} {{ queue.length === 1 ? 'vendor is' : 'vendors are' }} waiting on your
          review.
        </p>
        <UButton size="xs" variant="subtle" @click="$emit('select', queue[0]!.vendorId)">
          Start with {{ queue[0]!.name }}
        </UButton>
      </template>
      <p v-else class="text-sm text-muted">
        Select a vendor to see its decision and past audit runs.
      </p>
    </div>
  </div>

  <div v-else class="p-4 space-y-4">
    <div class="flex items-start justify-between gap-2">
      <div class="flex items-start gap-2.5 min-w-0">
        <UiVendorLogo :vendor-id="vendor.vendorId" :name="vendor.name" :size="34" />
        <div class="min-w-0 space-y-1">
          <h2 class="text-lg font-semibold leading-tight">{{ vendor.name }}</h2>
          <UiStatusBadge
            variant="plain"
            :label="nodeTone(vendor.status).label"
            :status="vendor.status"
          />
        </div>
      </div>
      <UButton
        size="xs"
        variant="ghost"
        color="neutral"
        icon="i-lucide-x"
        aria-label="Close vendor details"
        @click="$emit('close')"
      />
    </div>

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

    <div class="rounded-panel border border-default bg-muted p-3 space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <p class="text-xs font-semibold uppercase tracking-wide text-muted">
          {{ previewedRun ? `Run from ${formatDay(previewedRun.sessionCreatedAt)}` : 'This run' }}
        </p>
        <button
          v-if="previewedRun"
          type="button"
          class="text-xs text-primary hover:underline rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="previewedRun = null"
        >
          Back to current
        </button>
      </div>
      <p v-if="displayRecommendation" class="text-sm font-medium">
        {{ recommendationSentence(displayRecommendation, vendor.accessScope) }}
      </p>
      <p v-if="displayReasoning" class="text-sm text-muted">{{ displayReasoning }}</p>
      <p class="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
        <span
          v-if="displayConfidence !== undefined"
          :class="displayConfidence < REVIEW_THRESHOLD ? 'text-error font-medium' : ''"
        >{{ confidenceLabel(displayConfidence) }}</span>
        <span v-if="displayConfidence !== undefined" aria-hidden="true">·</span>
        <span>Decided {{ formatDay(displayDecidedAt) }}</span>
      </p>
    </div>

    <!-- Queue position, then the handoff. Only shown for a gated vendor: on a
         vendor that's already done, "2 of 4" would be describing a queue this
         card isn't in. -->
    <div v-if="queueIndex !== -1" class="space-y-2">
      <p class="text-xs text-muted" data-testid="queue-position">
        {{ queueIndex + 1 }} of {{ queue.length }} at the review gate
      </p>
      <UButton
        v-if="nextInQueue"
        size="xs"
        variant="subtle"
        color="neutral"
        icon="i-lucide-arrow-right"
        trailing
        block
        data-testid="next-in-queue"
        @click="$emit('select', nextInQueue.vendorId)"
      >
        Next: {{ nextInQueue.name }}
      </UButton>
    </div>

    <UButton
      :to="`/session/${sessionId}/vendor/${vendor.vendorId}`"
      size="xs"
      variant="subtle"
      icon="i-lucide-bug"
      block
    >
      Debug this run
    </UButton>

    <div class="space-y-2">
      <h3 class="text-xs font-semibold uppercase tracking-wide text-muted">Audit history</h3>

      <p v-if="historyPending && !history" class="text-sm text-muted" role="status">Loading…</p>

      <ul v-else-if="history?.length" class="space-y-1.5">
        <li v-for="run in history" :key="run.sessionId">
          <div
            class="flex items-center gap-1 rounded border border-default bg-default hover:bg-elevated transition-colors duration-200"
          >
            <button
              type="button"
              class="flex items-center gap-2 text-sm min-w-0 flex-1 rounded px-2 py-1.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="previewedRun = run"
            >
              <UiStatusShape :status="run.status" :size="10" />
              <span class="text-muted whitespace-nowrap">
                {{ formatDay(run.sessionCreatedAt) }}
              </span>
              <span class="font-medium truncate">{{ runRecommendation(run) }}</span>
            </button>
            <NuxtLink
              :to="`/session/${run.sessionId}/vendor/${vendor.vendorId}`"
              data-testid="history-run-open"
              aria-label="Open this run's full debug view"
              class="shrink-0 p-1.5 mr-1 rounded text-muted hover:text-default focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <UIcon name="i-lucide-arrow-right" class="size-3" aria-hidden="true" />
            </NuxtLink>
          </div>
        </li>
      </ul>

      <p v-else class="text-sm text-muted">No earlier runs for this vendor.</p>
    </div>
  </div>
</template>
