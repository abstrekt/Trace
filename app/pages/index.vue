<script setup lang="ts">
import type { EventPhase } from '~~/shared/types/events'

const { data: health } = await useFetch('/api/health')

// Seeds on first visit if the database is empty, so a cold URL never lands on
// an empty workspace (FR12).
const { data: session, error, pending } = await useFetch('/api/demo-session')

const { slideUp } = useMotionPresets()

const PHASES: { phase: EventPhase; label: string }[] = [
  { phase: 'perceive', label: 'Perceive' },
  { phase: 'decide', label: 'Decide' },
  { phase: 'act', label: 'Act' },
  { phase: 'observe', label: 'Observe' },
]
</script>

<template>
  <UContainer class="py-16">
    <div v-motion :initial="slideUp.initial" :enter="slideUp.enter" class="max-w-xl space-y-6">
      <div class="flex items-start justify-between gap-4">
        <div class="space-y-2">
          <p class="text-xs font-semibold uppercase tracking-wide text-muted">
            Agent execution debugger
          </p>
          <h1 class="text-3xl font-bold">Trace</h1>
          <p class="text-muted">
            Supervise a vendor compliance audit as it runs, correct the agent's
            reasoning at a checkpoint, and replay from that state.
          </p>
        </div>
        <UiColorModeToggle />
      </div>

      <ol class="flex flex-wrap items-center gap-x-1 gap-y-2 text-sm">
        <template v-for="(step, i) in PHASES" :key="step.phase">
          <li class="inline-flex items-center gap-1.5 rounded-md border border-default bg-default px-2.5 py-1.5">
            <UIcon :name="PHASE_ICON[step.phase]" class="size-3.5 text-muted" aria-hidden="true" />
            {{ step.label }}
          </li>
          <UIcon
            v-if="i < PHASES.length - 1"
            name="i-lucide-arrow-right"
            class="size-3.5 text-muted shrink-0"
            aria-hidden="true"
          />
        </template>
      </ol>

      <UAlert
        v-if="health?.database !== 'connected'"
        color="error"
        :title="`Database: ${health?.database ?? 'unknown'}`"
        variant="subtle"
        icon="i-lucide-database"
      />

      <p v-if="pending" class="text-sm text-muted" role="status">Loading…</p>

      <div
        v-else-if="session"
        class="rounded-panel border border-default bg-default p-4 space-y-3"
      >
        <p class="text-sm text-muted">
          A vendor access review is waiting.
          <span v-if="session.seeded">Seeded on first visit.</span>
        </p>
        <UButton :to="`/session/${session.id}`" icon="i-lucide-arrow-right" trailing>
          Open the review
        </UButton>
      </div>

      <UAlert
        v-else-if="error"
        color="error"
        title="Could not load a session"
        :description="error.statusMessage ?? error.message"
        variant="subtle"
        icon="i-lucide-triangle-alert"
      />
    </div>
  </UContainer>
</template>
