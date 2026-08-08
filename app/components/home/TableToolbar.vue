<script setup lang="ts">
import type { FilterFacets, VendorFilters } from "~/composables/useAuditRows";

const props = defineProps<{
  filters: VendorFilters;
  facets: FilterFacets;
  activeCount: number;
  shownCount: number;
  totalCount: number;
  showSupersededOption?: boolean;
  supersededCount?: number;
}>();

const showHistory = defineModel<boolean>("showHistory", { default: true });

const emit = defineEmits<{
  "update:filters": [VendorFilters];
  reset: [];
}>();

function onQueryChange(value: string | number) {
  emit("update:filters", { ...props.filters, query: String(value) });
}

function onStatusesChange(value: VendorFilters["statuses"]) {
  emit("update:filters", { ...props.filters, statuses: value });
}

function onTiersChange(value: string[]) {
  emit("update:filters", { ...props.filters, tiers: value });
}

function onScopesChange(value: string[]) {
  emit("update:filters", { ...props.filters, scopes: value });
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
      variant="none"
      size="sm"
      class="min-w-64 w-72"
      :ui="{
        base: 'h-[34px] rounded-[0.375rem] border border-default bg-default text-control text-default ring-0 shadow-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-primary',
        leadingIcon: 'size-3.5 text-[var(--paper-menu-icon)]',
      }"
      aria-label="Search vendors by name"
      @update:model-value="onQueryChange"
    />

    <UPopover>
      <template #default="{ open }">
        <UiFilterChip
          label="Status"
          :open="open"
          :active="filters.statuses.length > 0"
          :count="filters.statuses.length || undefined"
        />
      </template>
      <template #content>
        <UCheckboxGroup
          class="paper-filter-menu"
          :model-value="filters.statuses"
          :items="facets.statuses"
          value-key="value"
          label-key="label"
          size="sm"
          @update:model-value="onStatusesChange"
        >
          <template #label="{ item }">
            <span
              class="flex w-full items-center justify-between gap-4 text-control"
            >
              <span class="truncate">{{ item.label }}</span>
              <span class="text-xs text-muted tabular-nums">{{
                item.count
              }}</span>
            </span>
          </template>
        </UCheckboxGroup>
      </template>
    </UPopover>

    <UPopover>
      <template #default="{ open }">
        <UiFilterChip
          label="Tier"
          :open="open"
          :active="filters.tiers.length > 0"
          :count="filters.tiers.length || undefined"
        />
      </template>
      <template #content>
        <UCheckboxGroup
          class="paper-filter-menu"
          :model-value="filters.tiers"
          :items="facets.tiers"
          value-key="value"
          label-key="label"
          size="sm"
          @update:model-value="onTiersChange"
        >
          <template #label="{ item }">
            <span
              class="flex w-full items-center justify-between gap-4 text-control"
            >
              <span class="truncate">{{ item.label }}</span>
              <span class="text-xs text-muted tabular-nums">{{
                item.count
              }}</span>
            </span>
          </template>
        </UCheckboxGroup>
      </template>
    </UPopover>

    <UPopover>
      <template #default="{ open }">
        <UiFilterChip
          label="Access scope"
          :open="open"
          :active="filters.scopes.length > 0"
          :count="filters.scopes.length || undefined"
        />
      </template>
      <template #content>
        <UCheckboxGroup
          class="paper-filter-menu"
          :model-value="filters.scopes"
          :items="facets.scopes"
          value-key="value"
          label-key="label"
          size="sm"
          @update:model-value="onScopesChange"
        >
          <template #label="{ item }">
            <span
              class="flex w-full items-center justify-between gap-4 text-control"
            >
              <span class="truncate">{{ item.label }}</span>
              <span class="text-xs text-muted tabular-nums">{{
                item.count
              }}</span>
            </span>
          </template>
        </UCheckboxGroup>
      </template>
    </UPopover>

    <div class="ml-auto flex items-center gap-2">
      <p
        v-if="shownCount !== totalCount"
        class="text-xs text-muted tabular-nums"
      >
        {{ shownCount }} of {{ totalCount }}
      </p>
      <UButton
        v-if="activeCount"
        size="xs"
        variant="ghost"
        color="neutral"
        @click="$emit('reset')"
      >
        Clear {{ activeCount }}
      </UButton>
      <div
        v-if="activeCount && showSupersededOption"
        class="h-4 w-px bg-border"
        aria-hidden="true"
      />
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
    </div>
  </div>
</template>
