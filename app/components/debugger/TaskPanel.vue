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

/**
 * Explicit classes rather than Nuxt UI's semantic `color` prop: axe-core
 * measured the `error`/`subtle` pairing at 3.3:1 and a `success`/`solid`
 * badge elsewhere at 2.21:1, both short of the 4.5:1 AA floor. Verified
 * combinations only, not assumed ones.
 */
const statusTone: Record<SessionStatus, string> = {
  planning: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200',
  running: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
  blocked: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
  done: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200',
}

const { slideUp } = useMotionPresets()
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

    <Transition name="fade" mode="out-in">
      <span
        :key="status"
        data-testid="session-status"
        class="inline-flex rounded-md px-2 py-1 text-xs font-medium"
        :class="statusTone[status]"
      >
        {{ status }}
      </span>
    </Transition>

    <div>
      <h3 class="text-xs uppercase tracking-wide text-muted mb-2">
        Vendors ({{ vendors.length }})
      </h3>
      <ul v-motion :initial="slideUp.initial" :enter="slideUp.enter" class="space-y-1">
        <li v-for="vendor in vendors" :key="vendor.vendorId">
          <button
            v-if="vendor.decision"
            type="button"
            :data-testid="`vendor-${vendor.vendorId}`"
            class="w-full text-left rounded px-2 py-1.5 border transition-colors duration-200 hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
                :class="vendor.status === 'blocked' ? 'text-red-700 dark:text-red-400' : 'text-muted'"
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
