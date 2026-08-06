<script setup lang="ts">
import type { FilterFacets, VendorFilters } from '~/composables/useAuditRows'

/**
 * Narrows the audit table. Placeholder for now: it renders the facets and
 * their counts so the dimensions are visible and countable, but nothing here
 * is selectable yet.
 *
 * `filters` is read-only to this component — every change leaves as a whole
 * new object on `update:filters`. Mutating the prop in place would let the
 * panel and the page disagree about what's applied, which is exactly the bug
 * a single owner of filter state exists to prevent.
 */
defineProps<{
  filters: VendorFilters
  facets: FilterFacets
  activeCount: number
}>()

defineEmits<{
  'update:filters': [VendorFilters]
  reset: []
}>()

const GROUPS = [
  { key: 'vendors', label: 'Vendor' },
  { key: 'statuses', label: 'Status' },
  { key: 'tiers', label: 'Tier' },
  { key: 'scopes', label: 'Access scope' },
] as const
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

    <div v-for="group in GROUPS" :key="group.key" class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">{{ group.label }}</p>
      <ul class="space-y-1">
        <li
          v-for="facet in facets[group.key]"
          :key="facet.value"
          class="flex items-center justify-between gap-2 text-sm"
        >
          <span class="truncate text-muted">{{ facet.label }}</span>
          <span class="text-xs text-muted tabular-nums">{{ facet.count }}</span>
        </li>
      </ul>
    </div>

    <div class="space-y-1.5">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">Timeframe</p>
      <p class="text-sm text-muted">
        {{ filters.timeframe === 'all' ? 'All time' : `Last ${filters.timeframe}` }}
      </p>
    </div>
  </section>
</template>
