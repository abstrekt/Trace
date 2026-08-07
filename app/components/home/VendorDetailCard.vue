<script setup lang="ts">
import type { VendorRow } from '~/composables/useAuditRows'
import { REVIEW_THRESHOLD } from '~~/fixtures/vendors'

/**
 * One vendor, opened alongside the table: what this run concluded.
 *
 * Fetches nothing — a pure rendering of whatever it's handed.
 */
const props = defineProps<{
  vendor: VendorRow | null
  /** Everyone still waiting on a human, in table order. */
  queue: VendorRow[]
}>()

defineEmits<{ close: []; select: [vendorId: string]; debug: [vendorId: string] }>()

const { nodeTone } = useStatusTone()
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
        :class="queue.length ? nodeTone('blocked').text : 'text-muted'"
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
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">This run</p>
      <p v-if="vendor.recommendation" class="text-sm font-medium">
        {{ recommendationSentence(vendor.recommendation, vendor.accessScope) }}
      </p>
      <p v-if="vendor.reasoning" class="text-sm text-muted">{{ vendor.reasoning }}</p>
      <!-- The card states what the agent concluded *and* how sure it was —
           the confidence is what decided whether a human was asked at all.
           Weighted rather than tinted, matching the row this card opens from:
           the status badge above already carries the gate in amber. -->
      <p class="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
        <span
          v-if="vendor.confidence !== undefined"
          :class="vendor.confidence < REVIEW_THRESHOLD ? 'font-medium text-default' : ''"
        >{{ confidenceLabel(vendor.confidence) }}</span>
        <span v-if="vendor.confidence !== undefined" aria-hidden="true">·</span>
        <span>Decided {{ formatDay(vendor.decidedAt) }}</span>
      </p>
    </div>

    <UButton
      size="xs"
      variant="subtle"
      icon="i-lucide-bug"
      block
      :data-testid="`debug-detail-${vendor.vendorId}`"
      @click="$emit('debug', vendor.vendorId)"
    >
      Debug this run
    </UButton>
  </div>
</template>
