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
  }>(),
  { variant: 'pill' },
)

const { toneFor } = useStatusTone()

const resolvedTone = computed(() => (props.status ? toneFor(props.status).text : props.tone!))
</script>

<template>
  <!--
    Sentence case, one size, and never wrapping.

    It used to be `uppercase` at two sizes — `text-[10px]` for meta chips and
    `text-xs` for the table. Uppercase is fine on a single short word and
    hostile to a phrase: `NEEDS ATTENTION` came out 117px wide against the 65px
    the table's Status cell had, so the one status an operator sees on every
    visit was the one breaking the row height. The 10px rung is banned by the
    type ladder in `useAuditRows.ts` besides, and with both sizes on `text-xs`
    the prop had nothing left to choose between.
  -->
  <span
    class="inline-flex items-center gap-1 whitespace-nowrap font-medium"
    :class="
      variant === 'pill'
        ? ['rounded-md px-2 py-1 text-xs', resolvedTone]
        : ['text-xs font-semibold', resolvedTone]
    "
  >
    <UiStatusShape v-if="status" :status="status" :size="14" />
    <UIcon v-else-if="icon" :name="icon" class="size-3 shrink-0" aria-hidden="true" />
    {{ label }}
  </span>
</template>
