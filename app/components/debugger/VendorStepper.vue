<script setup lang="ts">
import type { EventPhase, TraceEvent } from '~~/shared/types/events'
import type { GraphNode, PendingNode } from '~~/shared/utils/graph'
import { PHASE_SEQUENCE } from '~~/shared/utils/graph'

const props = defineProps<{
  nodes: GraphNode[]
  pendingNodes: PendingNode[]
  selectedId: string | null
}>()

const emit = defineEmits<{ select: [event: TraceEvent] }>()

const { nodeTone, nodeChrome } = useStatusTone()

const liveNodes = computed(() => props.nodes.filter((n) => !n.data.superseded))

const supersededNodes = computed(() =>
  [...props.nodes.filter((n) => n.data.superseded)].sort(
    (a, b) => b.data.generation - a.data.generation,
  ),
)

const supersededOpen = ref(supersededNodes.value.length > 0)

function liveForPhase(phase: EventPhase) {
  return liveNodes.value.find((n) => n.data.event.phase === phase)
}

function pendingForPhase(phase: EventPhase) {
  return props.pendingNodes.find((n) => n.data.phase === phase)
}

function selectNode(node: GraphNode) {
  emit('select', node.data.event)
}

function stepCardClasses(node: GraphNode) {
  const chrome = nodeChrome(node.data.event.status, node.data.superseded)
  const selected = node.id === props.selectedId
  return [
    chrome.border,
    selected ? 'ring-1 ring-inset ring-border-accented bg-elevated' : '',
    chrome.pulse ? 'animate-blocked-pulse' : '',
  ]
}
</script>

<template>
  <div class="flex h-full flex-col justify-center p-4">
    <div class="mx-auto w-full max-w-3xl">
      <div
        class="grid gap-x-2 gap-y-3"
        :style="{ gridTemplateColumns: `repeat(${PHASE_SEQUENCE.length}, minmax(0, 1fr))` }"
      >
        <template v-for="(phase, index) in PHASE_SEQUENCE" :key="phase">
          <div class="flex flex-col items-center gap-2">
            <div
              v-if="phase === 'decide' && supersededNodes.length"
              class="w-full max-w-45"
            >
              <button
                type="button"
                class="mb-1 flex w-full items-center justify-between gap-2 rounded-[--ui-radius] border border-default bg-muted px-2 py-1 text-xs text-muted hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                :aria-expanded="supersededOpen"
                @click="supersededOpen = !supersededOpen"
              >
                <span>{{ supersededNodes.length }} superseded</span>
                <UIcon
                  :name="supersededOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                  class="size-3.5 shrink-0"
                  aria-hidden="true"
                />
              </button>
              <div v-show="supersededOpen" class="flex flex-col gap-1.5">
                <button
                  v-for="node in supersededNodes"
                  :key="node.id"
                  type="button"
                  class="w-full rounded-panel border bg-default px-3 py-2 text-left transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  :class="stepCardClasses(node)"
                  @click="selectNode(node)"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="inline-flex items-center gap-1.5 text-sm font-semibold capitalize text-muted">
                      <UIcon :name="PHASE_ICON[node.data.event.phase]" class="size-3.5 shrink-0" />
                      {{ node.data.event.phase }}
                    </span>
                    <div class="flex items-center gap-1">
                      <span class="text-xs text-muted tabular-nums">Gen {{ node.data.generation }}</span>
                      <UiStatusShape status="superseded" :size="16" class="text-muted" />
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div class="relative flex w-full items-center justify-center">
              <div
                v-if="index > 0"
                class="absolute right-1/2 top-1/2 h-px w-full -translate-y-1/2 bg-border"
                aria-hidden="true"
              />
              <div class="relative z-1 w-full max-w-45">
                <button
                  v-if="liveForPhase(phase)"
                  type="button"
                  class="w-full rounded-panel border bg-default px-3 py-2 text-left transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  :class="stepCardClasses(liveForPhase(phase)!)"
                  @click="selectNode(liveForPhase(phase)!)"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="inline-flex items-center gap-1.5 text-sm font-semibold capitalize">
                      <UIcon :name="PHASE_ICON[phase]" class="size-3.5 shrink-0" />
                      {{ phase }}
                    </span>
                    <UiStatusShape
                      :status="liveForPhase(phase)!.data.event.status"
                      :size="16"
                      :class="nodeTone(liveForPhase(phase)!.data.event.status).text"
                    />
                  </div>
                  <div class="mt-0.5 text-xs text-muted">
                    {{ actorLabel(liveForPhase(phase)!.data.event.actor) }}
                  </div>
                </button>
                <div
                  v-else-if="pendingForPhase(phase)"
                  class="rounded-panel border bg-muted px-3 py-2 w-full text-left"
                  :class="
                    pendingForPhase(phase)!.data.gated && phase === 'act'
                      ? 'border-primary'
                      : 'border-dashed border-muted'
                  "
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="inline-flex items-center gap-1.5 text-sm font-semibold capitalize text-muted">
                      <UIcon :name="PHASE_ICON[phase]" class="size-3.5 shrink-0" />
                      {{ phase }}
                    </span>
                    <UiStatusShape status="pending" :size="16" class="text-muted" />
                  </div>
                  <div class="mt-0.5 text-xs text-muted">
                    {{
                      pendingForPhase(phase)!.data.gated && phase === 'act'
                        ? 'awaiting review'
                        : 'not yet run'
                    }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>

    <p class="sr-only" role="status">
      Single-vendor stepper,
      {{ liveNodes.length }} live steps
      <template v-if="supersededNodes.length">
        , {{ supersededNodes.length }} superseded
      </template>
    </p>
  </div>
</template>
