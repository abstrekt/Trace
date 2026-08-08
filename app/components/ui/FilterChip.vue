<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string;
    active?: boolean;
    open?: boolean;
    count?: number;
    icon?: string;
  }>(),
  {
    active: false,
    open: false,
    icon: "i-lucide-list-filter",
  },
);
</script>

<template>
  <button
    type="button"
    class="inline-flex h-[34px] items-center gap-1.5 rounded-[0.375rem] border bg-default px-2.5 text-control leading-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    :class="
      open
        ? 'border-default bg-[var(--paper-menu-item-hover-bg)] text-default'
        : active
          ? 'border-accented font-medium text-default'
          : 'border-default text-muted hover:text-default'
    "
  >
    <UIcon :name="icon" class="size-3.5 shrink-0" aria-hidden="true" />
    <span>{{ label }}</span>
    <span v-if="count" class="tabular-nums text-muted">· {{ count }}</span>
    <UIcon
      name="i-lucide-chevron-down"
      class="size-3.5 shrink-0 text-[var(--paper-menu-icon)]"
      aria-hidden="true"
    />
  </button>
</template>
