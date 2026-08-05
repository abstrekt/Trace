<script setup lang="ts">
import type { SessionStatus, TraceEvent } from '~~/shared/types/events'
import type { vendorProgress } from '~~/shared/utils/session'

defineProps<{
  status: SessionStatus
  vendors: ReturnType<typeof vendorProgress>
  selectedId: string | null
}>()

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const { sessionTone, nodeTone } = useStatusTone()
const { slideUp } = useMotionPresets()
</script>

<template>
  <div class="p-5 space-y-4 text-sm">
    <div>
      <h2 class="font-semibold">Vendor access review</h2>
      <p class="text-muted mt-1">
        Audit each vendor's compliance record and revoke access where the
        documentation doesn't support it.
      </p>
    </div>

    <Transition name="fade" mode="out-in">
      <UiStatusBadge
        :key="status"
        data-testid="session-status"
        :label="sessionTone(status).label"
        :tone="sessionTone(status).badge"
        :icon="sessionTone(status).icon"
      />
    </Transition>

    <div>
      <h3 class="text-xs uppercase tracking-wide text-muted mb-2">
        Vendors ({{ vendors.length }})
      </h3>
      <ul v-motion :initial="slideUp.initial" :enter="slideUp.enter" class="space-y-1">
        <li v-for="vendor in vendors" :key="vendor.vendorId">
          <div
            v-if="vendor.decision"
            class="rounded border transition-colors duration-200"
            :class="[
              vendor.status === 'blocked' ? 'border-error' : 'border-transparent',
              vendor.decision.id === selectedId ? 'ring-2 ring-primary' : '',
            ]"
          >
            <button
              type="button"
              :data-testid="`vendor-${vendor.vendorId}`"
              class="w-full text-left rounded px-2 py-1.5 hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="emit('select', vendor.decision)"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-xs truncate">{{ vendor.vendorId }}</span>
                <UiStatusBadge
                  variant="plain"
                  class="shrink-0"
                  :label="nodeTone(vendor.status).label"
                  :status="vendor.status"
                />
              </div>
              <div class="flex items-center gap-1 mt-1" aria-hidden="true">
                <UiStatusShape
                  v-for="(phaseStatus, i) in vendor.phaseStatuses"
                  :key="i"
                  :status="phaseStatus"
                  :size="10"
                />
              </div>
              <div class="text-xs text-muted">
                {{ (vendor.decision.output as any)?.recommendation }} ·
                {{ vendor.phases }} of 4 steps
              </div>
            </button>
            <div v-if="vendor.status === 'blocked'" class="px-2 pb-1.5">
              <UButton
                size="xs"
                variant="subtle"
                icon="i-lucide-arrow-right"
                data-testid="review-decision"
                @click="emit('select', vendor.decision)"
              >
                Review decision
              </UButton>
            </div>
          </div>
        </li>
      </ul>
    </div>

    <p v-if="status === 'blocked'" class="text-xs">
      One decision is waiting on you. Open it to see the agent's reasoning and
      correct it.
    </p>
  </div>
</template>
