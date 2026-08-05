<script setup lang="ts">
import type { SessionStatus, TraceEvent } from '~~/shared/types/events'
import type { vendorProgress } from '~~/shared/utils/session'

/**
 * Task framing, not a chat. There's no live model in the MVP, and a fake
 * conversation would misrepresent what the agent actually is.
 */
defineProps<{
  status: SessionStatus
  vendors: ReturnType<typeof vendorProgress>
  selectedId: string | null
}>()

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const statusTone: Record<SessionStatus, string> = {
  planning: 'neutral',
  running: 'info',
  blocked: 'error',
  done: 'success',
}
</script>

<template>
  <div class="p-4 space-y-4 text-sm">
    <div>
      <h2 class="font-semibold">Vendor access review</h2>
      <p class="text-muted mt-1">
        Audit each vendor's compliance record and revoke access where the
        documentation doesn't support it.
      </p>
    </div>

    <UBadge
      data-testid="session-status"
      :color="(statusTone[status] as any)"
      variant="subtle"
    >
      {{ status }}
    </UBadge>

    <div>
      <h3 class="text-xs uppercase tracking-wide text-muted mb-2">
        Vendors ({{ vendors.length }})
      </h3>
      <ul class="space-y-1">
        <li v-for="vendor in vendors" :key="vendor.vendorId">
          <button
            v-if="vendor.decision"
            type="button"
            :data-testid="`vendor-${vendor.vendorId}`"
            class="w-full text-left rounded px-2 py-1.5 border hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="[
              vendor.status === 'blocked' ? 'border-red-500' : 'border-transparent',
              vendor.decision.id === selectedId ? 'ring-2 ring-primary' : '',
            ]"
            @click="emit('select', vendor.decision)"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-xs truncate">{{ vendor.vendorId }}</span>
              <span
                class="text-[10px] uppercase font-semibold shrink-0"
                :class="vendor.status === 'blocked' ? 'text-red-600' : 'text-muted'"
              >
                {{ vendor.status }}
              </span>
            </div>
            <div class="text-xs text-muted">
              {{ (vendor.decision.output as any)?.recommendation }} ·
              {{ vendor.phases }} of 4 steps
            </div>
          </button>
        </li>
      </ul>
    </div>

    <p v-if="status === 'blocked'" class="text-xs">
      One decision is waiting on you. Open it to see the agent's reasoning and
      correct it.
    </p>
  </div>
</template>
