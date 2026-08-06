<script setup lang="ts">
import type { VendorRow } from '~/composables/useAuditRows'
import type { VendorRunSummary } from '~~/shared/utils/session'

/**
 * One vendor, opened alongside the table: what this run concluded, and every
 * run before it.
 *
 * Fetches nothing — history arrives as a prop so the page owns the request and
 * its cache, and this card stays a pure rendering of whatever it's handed.
 */
defineProps<{
  vendor: VendorRow | null
  history?: VendorRunSummary[]
  historyPending: boolean
  sessionId: string
}>()

defineEmits<{ close: [] }>()

const { nodeTone } = useStatusTone()

function runRecommendation(run: VendorRunSummary): string {
  const output = run.decision?.output as { recommendation?: string } | undefined
  return output?.recommendation ? recommendationLabel(output.recommendation) : '—'
}
</script>

<template>
  <div v-if="!vendor" class="h-full flex items-center justify-center p-6">
    <div class="max-w-50 text-center space-y-2">
      <UIcon name="i-lucide-mouse-pointer-click" class="size-5 text-muted" aria-hidden="true" />
      <p class="text-sm text-muted">Select a vendor to see its decision and past audit runs.</p>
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
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">This run</p>
      <p v-if="vendor.recommendation" class="text-sm font-medium">
        {{ recommendationSentence(vendor.recommendation, vendor.accessScope) }}
      </p>
      <p v-if="vendor.reasoning" class="text-sm text-muted">{{ vendor.reasoning }}</p>
      <p class="text-xs text-muted">Decided {{ formatDay(vendor.decidedAt) }}</p>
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
          <NuxtLink
            :to="`/session/${run.sessionId}/vendor/${vendor.vendorId}`"
            class="flex items-center gap-2 text-sm rounded px-2 py-1.5 border border-default bg-default hover:bg-elevated transition-colors duration-200"
          >
            <UiStatusShape :status="run.status" :size="10" />
            <span class="text-muted whitespace-nowrap">
              {{ formatDay(run.sessionCreatedAt) }}
            </span>
            <span class="font-medium truncate">{{ runRecommendation(run) }}</span>
            <UIcon
              name="i-lucide-arrow-right"
              class="size-3 ml-auto shrink-0 text-muted"
              aria-hidden="true"
            />
          </NuxtLink>
        </li>
      </ul>

      <p v-else class="text-sm text-muted">No earlier runs for this vendor.</p>
    </div>
  </div>
</template>
