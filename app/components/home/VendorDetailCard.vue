<script setup lang="ts">
import type { VendorRow } from "~/composables/useAuditRows";

/**
 * One vendor, opened alongside the table: what this run concluded.
 *
 * Fetches nothing — a pure rendering of whatever it's handed.
 */
const props = defineProps<{
  vendor: VendorRow | null;
  /** Everyone still waiting on a human, in table order. */
  queue: VendorRow[];
}>();

defineEmits<{ select: [vendorId: string]; debug: [vendorId: string] }>();

const { nodeTone, rowTone, decisionTone, confidenceTone } = useStatusTone();
</script>

<template>
  <!-- The empty state names the queue instead of describing the widget: on a
       page where four vendors are parked at a gate, "select a vendor" is the
       one thing the operator doesn't need told. -->
  <div v-if="!vendor" class="h-full flex items-center justify-center p-6">
    <div class="max-w-56 text-center space-y-2">
      <UIcon
        :name="
          queue.length
            ? 'i-lucide-circle-alert'
            : 'i-lucide-mouse-pointer-click'
        "
        class="size-5"
        :class="queue.length ? nodeTone('blocked').text : 'text-muted'"
        aria-hidden="true"
      />
      <template v-if="queue.length">
        <p class="text-sm">
          {{ queue.length }}
          {{ queue.length === 1 ? "vendor is" : "vendors are" }} waiting on your
          review.
        </p>
        <UButton
          size="xs"
          variant="subtle"
          @click="$emit('select', queue[0]!.vendorId)"
        >
          Start with {{ queue[0]!.name }}
        </UButton>
      </template>
      <p v-else class="text-sm text-muted">
        Select a vendor to see its decision and past audit runs.
      </p>
    </div>
  </div>

  <div v-else class="p-4 space-y-4">
    <div class="flex items-start gap-2.5 min-w-0">
      <UiVendorLogo
        :vendor-id="vendor.vendorId"
        :name="vendor.name"
        :size="34"
      />
      <div class="min-w-0 space-y-1">
        <h2 class="text-lg font-semibold leading-tight">{{ vendor.name }}</h2>
        <div class="flex flex-wrap items-center gap-1">
          <UiStatusBadge
            :label="rowTone(vendor.status).label"
            :status="vendor.status"
          />
          <UiStatusBadge
            variant="pill"
            :label="tierLabel(vendor.tier)"
            tone="paper-status-chip paper-meta-tier"
          />
          <UiStatusBadge
            v-for="scope in vendor.accessScope"
            :key="scope"
            variant="pill"
            :label="scopeLabel(scope)"
            tone="paper-status-chip paper-meta-scope"
          />
        </div>
      </div>
    </div>

    <div class="rounded-panel border border-default bg-muted p-3 space-y-2">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">
        This run
      </p>
      <span class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <UiStatusBadge
          v-if="vendor.recommendation"
          variant="plain"
          :label="decisionTone(vendor.recommendation).label"
          :tone="decisionTone(vendor.recommendation).text"
          :icon="decisionTone(vendor.recommendation).icon"
        />
        <template v-if="vendor.correctedByOperator">
          <span aria-hidden="true" class="text-muted">·</span>
          <UiStatusBadge
            variant="plain"
            :label="actorLabel('human')"
            icon="i-lucide-user"
            tone="text-cobalt-600 dark:text-cobalt-300"
          />
        </template>
      </span>
      <p v-if="vendor.reasoning" class="text-sm text-muted">
        {{ vendor.reasoning }}
      </p>
      <div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <UiStatusBadge
          v-if="vendor.confidence !== undefined"
          variant="plain"
          :label="confidenceTone(vendor.confidence).label"
          :tone="confidenceTone(vendor.confidence).text"
          :icon="confidenceTone(vendor.confidence).icon"
        />
        <span v-if="vendor.confidence !== undefined" class="text-xs text-muted"
          >·</span
        >
        <span class="text-xs text-muted"
          >Decided {{ formatDay(vendor.decidedAt) }}</span
        >
      </div>
    </div>

    <UButton
      size="sm"
      variant="soft"
      color="primary"
      icon="i-lucide-hat-glasses"
      block
      :data-testid="`debug-detail-${vendor.vendorId}`"
      @click="$emit('debug', vendor.vendorId)"
    >
      Debug this run
    </UButton>
  </div>
</template>
