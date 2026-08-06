<script setup lang="ts">
import type { TraceEvent } from '~~/shared/types/events'
import type { vendorProgress } from '~~/shared/utils/session'
import { vendorById } from '~~/fixtures/vendors'
import { STATUS_RANK } from '~/composables/useAuditRows'

const props = defineProps<{
  vendors: ReturnType<typeof vendorProgress>
  selectedId: string | null
}>()

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const attentionOnly = defineModel<boolean>('attentionOnly', { default: false })

const { slideUp } = useMotionPresets()

const sortedVendors = computed(() =>
  [...props.vendors].sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]),
)

function vendorName(vendorId: string) {
  return vendorById(vendorId)?.name ?? vendorId
}

function rowLabel(vendor: (typeof props.vendors)[number]) {
  const name = vendorName(vendor.vendorId)
  return vendor.status === 'blocked' ? `${name}, needs attention` : name
}
</script>

<template>
  <div class="p-4 space-y-4 text-sm">
    <USwitch
      v-model="attentionOnly"
      label="Needs attention only"
      size="sm"
      color="error"
      data-testid="attention-only-filter"
      :class="[
        'w-full rounded-[--ui-radius] border bg-muted px-3 py-2 transition-colors duration-200',
        attentionOnly ? 'border-error/40' : 'border-default',
      ]"
      :ui="{
        root: 'flex-row-reverse items-center justify-between gap-3',
        wrapper: 'ms-0',
        label: 'text-sm font-medium',
      }"
    />

    <p class="text-muted">
      Audit each vendor's compliance record and revoke access where the
      documentation doesn't support it.
    </p>

    <ul v-motion :initial="slideUp.initial" :enter="slideUp.enter" class="space-y-1">
        <li v-for="vendor in sortedVendors" :key="vendor.vendorId">
          <div
            v-if="vendor.decision"
            class="rounded border border-default border-l-2 transition-colors duration-200"
            :class="[
              vendor.status === 'blocked' ? 'border-l-red-500' : 'border-l-default',
              vendor.decision.id === selectedId ? 'bg-elevated' : '',
            ]"
          >
            <button
              type="button"
              :data-testid="`vendor-${vendor.vendorId}`"
              :aria-label="rowLabel(vendor)"
              class="w-full text-left rounded px-2 py-1.5 hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="emit('select', vendor.decision)"
            >
              <span class="text-sm truncate">{{ vendorName(vendor.vendorId) }}</span>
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
          </div>
        </li>
      </ul>
  </div>
</template>
