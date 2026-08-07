<script setup lang="ts">
import type { NodeTone } from '~/composables/useStatusTone'

withDefaults(defineProps<{ status: NodeTone; size?: number }>(), { size: 14 })
</script>

<template>
  <!--
    Status carried by silhouette, not just hue — legible in greyscale or to
    someone who can't distinguish red from green. Always paired with a text
    label at the call site, so this stays decorative rather than
    double-announcing the same information.
  -->
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 16 16"
    fill="none"
    class="shrink-0"
    aria-hidden="true"
  >
    <!-- done — circled check (matches Lucide circle-check / table status chip) -->
    <template v-if="status === 'done'">
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.75" />
      <path
        d="M6 8l1.75 1.75L10 6.5"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </template>

    <!-- running — ring with a moving arc. CSS animation, not SMIL, so the
         global prefers-reduced-motion switch in main.css reaches it. -->
    <template v-else-if="status === 'running'">
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.75" opacity="0.35" />
      <path
        d="M8 1.75a6.25 6.25 0 0 1 6.25 6.25"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        class="animate-status-spin"
      />
    </template>

    <!-- pending — dashed ring -->
    <circle
      v-else-if="status === 'pending'"
      cx="8"
      cy="8"
      r="6.25"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-dasharray="2 2.5"
    />

    <!-- blocked — warning triangle -->
    <template v-else-if="status === 'blocked'">
      <path
        d="M8 1.5 14.5 13.5H1.5L8 1.5Z"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path
        d="M8 5.5v3.25M8 10.25h.01"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
      />
    </template>

    <!-- superseded — crossed disc -->
    <template v-else>
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.5" />
      <line x1="4" y1="4" x2="12" y2="12" stroke="currentColor" stroke-width="1.5" />
    </template>
  </svg>
</template>
