<script setup lang="ts">
import type { NodeTone } from '~/composables/useStatusTone'

const props = withDefaults(
  defineProps<{
    label: string
    /**
     * Classes from useStatusTone()'s badge/text field. Required when
     * `status` isn't given; ignored (status's own tone wins) otherwise.
     */
    tone?: string
    icon?: string
    /**
     * When set, renders a StatusShape derived from useStatusTone() instead
     * of (or alongside) `icon` — the shape carries status by silhouette, not
     * just color, so it survives greyscale/colorblindness.
     */
    status?: NodeTone
    /** `pill` = badge with background; `plain` = icon+text only. */
    variant?: 'pill' | 'plain'
    /** `compact` = 10px meta chip; `sm` = 12px for primary data cells (e.g. table Status). */
    size?: 'compact' | 'sm'
  }>(),
  { variant: 'pill', size: 'compact' },
)

const { toneFor } = useStatusTone()

const resolvedTone = computed(() => (props.status ? toneFor(props.status).text : props.tone!))

const plainSizeClass = computed(() =>
  props.size === 'sm' ? 'text-xs uppercase font-semibold' : 'text-[10px] uppercase font-semibold',
)
</script>

<template>
  <span
    class="inline-flex items-center gap-1 font-medium"
    :class="
      variant === 'pill'
        ? ['rounded-md px-2 py-1 text-xs', resolvedTone]
        : [plainSizeClass, resolvedTone]
    "
  >
    <UiStatusShape v-if="status" :status="status" :size="14" />
    <UIcon v-else-if="icon" :name="icon" class="size-3 shrink-0" aria-hidden="true" />
    {{ label }}
  </span>
</template>
