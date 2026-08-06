<script setup lang="ts">
import type { FilterFacets, VendorFilters } from '~/composables/useAuditRows'

/**
 * Narrows the audit table. Every dimension in `VendorFilters` gets a real,
 * keyboard-operable control here — multi-select checkboxes for vendor,
 * status, tier and access scope, plus a single-select for timeframe.
 *
 * `filters` is read-only to this component — every change leaves as a whole
 * new object on `update:filters`. Mutating the prop in place would let the
 * panel and the page disagree about what's applied, which is exactly the bug
 * a single owner of filter state exists to prevent.
 */
const props = defineProps<{
  filters: VendorFilters
  facets: FilterFacets
  activeCount: number
}>()

const emit = defineEmits<{
  'update:filters': [VendorFilters]
  reset: []
}>()

function onVendorsChange(value: string[]) {
  emit('update:filters', { ...props.filters, vendorIds: value })
}

function onStatusesChange(value: VendorFilters['statuses']) {
  emit('update:filters', { ...props.filters, statuses: value })
}

function onTiersChange(value: string[]) {
  emit('update:filters', { ...props.filters, tiers: value })
}

function onScopesChange(value: string[]) {
  emit('update:filters', { ...props.filters, scopes: value })
}

function onTimeframeChange(value: VendorFilters['timeframe']) {
  emit('update:filters', { ...props.filters, timeframe: value })
}

const TIMEFRAME_ITEMS: { label: string; value: VendorFilters['timeframe'] }[] = [
  { label: 'All time', value: 'all' },
  { label: 'Last 7d', value: '7d' },
  { label: 'Last 30d', value: '30d' },
  { label: 'Last 90d', value: '90d' },
]
</script>

<template>
  <section class="rounded-panel border border-default bg-default p-4 space-y-4">
    <div class="flex items-center justify-between gap-2">
      <h2 class="text-base font-semibold">Filters</h2>
      <UButton
        v-if="activeCount"
        size="xs"
        variant="ghost"
        color="neutral"
        @click="$emit('reset')"
      >
        Clear {{ activeCount }}
      </UButton>
    </div>

    <div class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">Vendor</p>
      <UCheckboxGroup
        :model-value="filters.vendorIds"
        :items="facets.vendors"
        value-key="value"
        label-key="label"
        size="sm"
        @update:model-value="onVendorsChange"
      >
        <template #label="{ item }">
          <span class="flex items-center justify-between gap-2 w-full text-sm">
            <span class="truncate text-muted">{{ item.label }}</span>
            <span class="text-xs text-muted tabular-nums">{{ item.count }}</span>
          </span>
        </template>
      </UCheckboxGroup>
    </div>

    <div class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">Status</p>
      <UCheckboxGroup
        :model-value="filters.statuses"
        :items="facets.statuses"
        value-key="value"
        label-key="label"
        size="sm"
        @update:model-value="onStatusesChange"
      >
        <template #label="{ item }">
          <span class="flex items-center justify-between gap-2 w-full text-sm">
            <span class="truncate text-muted">{{ item.label }}</span>
            <span class="text-xs text-muted tabular-nums">{{ item.count }}</span>
          </span>
        </template>
      </UCheckboxGroup>
    </div>

    <div class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">Tier</p>
      <UCheckboxGroup
        :model-value="filters.tiers"
        :items="facets.tiers"
        value-key="value"
        label-key="label"
        size="sm"
        @update:model-value="onTiersChange"
      >
        <template #label="{ item }">
          <span class="flex items-center justify-between gap-2 w-full text-sm">
            <span class="truncate text-muted">{{ item.label }}</span>
            <span class="text-xs text-muted tabular-nums">{{ item.count }}</span>
          </span>
        </template>
      </UCheckboxGroup>
    </div>

    <div class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">Access scope</p>
      <UCheckboxGroup
        :model-value="filters.scopes"
        :items="facets.scopes"
        value-key="value"
        label-key="label"
        size="sm"
        @update:model-value="onScopesChange"
      >
        <template #label="{ item }">
          <span class="flex items-center justify-between gap-2 w-full text-sm">
            <span class="truncate text-muted">{{ item.label }}</span>
            <span class="text-xs text-muted tabular-nums">{{ item.count }}</span>
          </span>
        </template>
      </UCheckboxGroup>
    </div>

    <div class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">Timeframe</p>
      <URadioGroup
        :model-value="filters.timeframe"
        :items="TIMEFRAME_ITEMS"
        size="sm"
        @update:model-value="onTimeframeChange"
      />
    </div>
  </section>
</template>
