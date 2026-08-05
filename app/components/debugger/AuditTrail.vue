<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'

const props = defineProps<{ events: TraceEvent[]; selectedId: string | null }>()
const emit = defineEmits<{ select: [event: TraceEvent] }>()

/** Chronological, superseded entries included and marked — FR9–FR11. */
const entries = computed(() => auditTrail(props.events))

function shortId(id: string | null) {
  return id ? id.slice(0, 8) : '—'
}
</script>

<template>
  <div class="p-4 text-sm">
    <h2 class="font-semibold mb-1">Audit trail</h2>
    <p data-testid="audit-summary" class="text-xs text-muted mb-3">
      {{ entries.length }} events ·
      {{ entries.filter((e) => e.supersededBy).length }} superseded
    </p>

    <TransitionGroup tag="ol" name="audit-item" class="space-y-1.5">
      <li v-for="entry in entries" :key="entry.id">
        <button
          type="button"
          class="w-full text-left rounded border px-2 py-1.5 hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :class="[
            entry.supersededBy ? 'border-dashed bg-muted' : 'border-default',
            entry.id === selectedId ? 'ring-2 ring-primary' : '',
          ]"
          @click="emit('select', entry)"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium capitalize">{{ entry.phase }}</span>
            <span
              class="text-[10px] uppercase font-semibold shrink-0"
              :class="entry.actor === 'human' ? 'text-primary' : 'text-muted'"
            >
              {{ entry.actor }}
            </span>
          </div>

          <div class="text-xs text-muted font-mono truncate">
            {{ entry.vendorId }} · seq {{ entry.sequence }}
          </div>

          <div v-if="entry.supersededBy" class="text-[11px] text-error">
            superseded by {{ shortId(entry.supersededBy) }}
          </div>
          <div v-else-if="entry.forkedFrom" class="text-[11px] text-primary">
            corrects {{ shortId(entry.forkedFrom) }}
          </div>
        </button>
      </li>
    </TransitionGroup>
  </div>
</template>
