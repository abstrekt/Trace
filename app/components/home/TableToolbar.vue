<script setup lang="ts">
import type { FilterFacets, VendorFilters } from '~/composables/useAuditRows'

/**
 * Narrows the audit table, from directly above it.
 *
 * Replaces the sidebar `FilterPanel`: five stacked groups in a fixed 280px
 * track were taller than the table they filtered, and put the controls a full
 * column away from the rows they act on. Each dimension keeps a real,
 * keyboard-operable control — the checkbox groups moved into popovers
 * unchanged.
 *
 * `filters` is read-only to this component — every change leaves as a whole
 * new object on `update:filters`. Mutating the prop in place would let the
 * toolbar and the page disagree about what's applied, which is exactly the bug
 * a single owner of filter state exists to prevent.
 */
const props = defineProps<{
  filters: VendorFilters
  facets: FilterFacets
  activeCount: number
  /** Rows after filtering, and the run's total — the count only means
   *  something as a fraction. */
  shownCount: number
  totalCount: number
  /** Graph-only: superseded branch toggle lives with lane-narrowing filters. */
  showSupersededOption?: boolean
  supersededCount?: number
}>()

const showHistory = defineModel<boolean>('showHistory', { default: true })

const emit = defineEmits<{
  'update:filters': [VendorFilters]
  reset: []
}>()

function onQueryChange(value: string | number) {
  emit('update:filters', { ...props.filters, query: String(value) })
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
</script>

<template>
  <div
    class="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-default bg-default px-4 py-2.5"
  >
    <UInput
      :model-value="filters.query"
      placeholder="Search vendors"
      icon="i-lucide-search"
      size="sm"
      class="w-56"
      aria-label="Search vendors by name"
      @update:model-value="onQueryChange"
    />

    <UPopover>
      <UButton
        size="sm"
        variant="subtle"
        color="neutral"
        trailing-icon="i-lucide-chevron-down"
        :class="filters.statuses.length ? 'text-primary' : ''"
      >
        Status<template v-if="filters.statuses.length"> · {{ filters.statuses.length }}</template>
      </UButton>
      <template #content>
        <div class="p-3">
          <UCheckboxGroup
            :model-value="filters.statuses"
            :items="facets.statuses"
            value-key="value"
            label-key="label"
            size="sm"
            @update:model-value="onStatusesChange"
          >
            <template #label="{ item }">
              <span class="flex items-center justify-between gap-4 w-full text-sm">
                <span class="truncate">{{ item.label }}</span>
                <span class="text-xs text-muted tabular-nums">{{ item.count }}</span>
              </span>
            </template>
          </UCheckboxGroup>
        </div>
      </template>
    </UPopover>

    <UPopover>
      <UButton
        size="sm"
        variant="subtle"
        color="neutral"
        trailing-icon="i-lucide-chevron-down"
        :class="filters.tiers.length ? 'text-primary' : ''"
      >
        Tier<template v-if="filters.tiers.length"> · {{ filters.tiers.length }}</template>
      </UButton>
      <template #content>
        <div class="p-3">
          <UCheckboxGroup
            :model-value="filters.tiers"
            :items="facets.tiers"
            value-key="value"
            label-key="label"
            size="sm"
            @update:model-value="onTiersChange"
          >
            <template #label="{ item }">
              <span class="flex items-center justify-between gap-4 w-full text-sm">
                <span class="truncate">{{ item.label }}</span>
                <span class="text-xs text-muted tabular-nums">{{ item.count }}</span>
              </span>
            </template>
          </UCheckboxGroup>
        </div>
      </template>
    </UPopover>

    <UPopover>
      <UButton
        size="sm"
        variant="subtle"
        color="neutral"
        trailing-icon="i-lucide-chevron-down"
        :class="filters.scopes.length ? 'text-primary' : ''"
      >
        Access scope<template v-if="filters.scopes.length"> · {{ filters.scopes.length }}</template>
      </UButton>
      <template #content>
        <div class="p-3">
          <UCheckboxGroup
            :model-value="filters.scopes"
            :items="facets.scopes"
            value-key="value"
            label-key="label"
            size="sm"
            @update:model-value="onScopesChange"
          >
            <template #label="{ item }">
              <span class="flex items-center justify-between gap-4 w-full text-sm">
                <span class="truncate">{{ item.label }}</span>
                <span class="text-xs text-muted tabular-nums">{{ item.count }}</span>
              </span>
            </template>
          </UCheckboxGroup>
        </div>
      </template>
    </UPopover>

    <UCheckbox
      v-if="showSupersededOption"
      v-model="showHistory"
      size="sm"
      label="Show superseded history"
    >
      <template v-if="supersededCount" #label>
        Show superseded history
        <span class="text-xs text-muted">({{ supersededCount }})</span>
      </template>
    </UCheckbox>

    <div class="ml-auto flex items-center gap-2">
      <!-- Only once it's a fraction of the whole: "15 of 15" is noise. -->
      <p v-if="shownCount !== totalCount" class="text-xs text-muted tabular-nums">
        {{ shownCount }} of {{ totalCount }}
      </p>
      <UButton v-if="activeCount" size="xs" variant="ghost" color="neutral" @click="$emit('reset')">
        Clear {{ activeCount }}
      </UButton>
    </div>
  </div>
</template>
