<script setup lang="ts">
import type { NodeTone } from "~/composables/useStatusTone";

const props = withDefaults(
  defineProps<{
    label: string;
    tone?: string;
    icon?: string;
    status?: NodeTone;
    variant?: "pill" | "plain";
  }>(),
  { variant: undefined },
);

const { toneFor } = useStatusTone();

const effectiveVariant = computed(() => {
  if (props.variant) return props.variant;
  return props.status ? "pill" : "plain";
});

const resolvedTone = computed(() => {
  if (props.status) {
    const entry = toneFor(props.status);
    return effectiveVariant.value === "pill" ? entry.badge : entry.text;
  }
  return props.tone ?? "";
});

const resolvedIcon = computed(() => {
  if (props.icon) return props.icon;
  if (props.status) return toneFor(props.status).icon;
  return undefined;
});
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 whitespace-nowrap font-medium"
    :class="
      effectiveVariant === 'pill'
        ? ['px-2 py-0.5 text-xs', resolvedTone]
        : ['text-xs font-medium', resolvedTone]
    "
  >
    <UIcon
      v-if="resolvedIcon"
      :name="resolvedIcon"
      class="size-3 shrink-0"
      aria-hidden="true"
    />
    {{ label }}
  </span>
</template>
