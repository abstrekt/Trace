<script setup lang="ts">
const { data: health } = await useFetch('/api/health')

// Seeds on first visit if the database is empty, so a cold URL never lands on
// an empty workspace (FR12).
const { data: session, error } = await useFetch('/api/demo-session')

const { slideUp } = useMotionPresets()
</script>

<template>
  <UContainer class="py-16">
    <div v-motion :initial="slideUp.initial" :enter="slideUp.enter" class="space-y-4">
      <h1 class="text-3xl font-bold">Trace</h1>
      <p class="text-muted">
        Agent execution debugger — Perceive → Decide → Act → Observe.
      </p>

      <UAlert
        v-if="health?.database !== 'connected'"
        color="error"
        :title="`Database: ${health?.database ?? 'unknown'}`"
        variant="subtle"
      />

      <template v-if="session">
        <p class="text-sm text-muted">
          A vendor access review is waiting.
          <span v-if="session.seeded">Seeded on first visit.</span>
        </p>
        <UButton :to="`/session/${session.id}`">Open the review</UButton>
      </template>

      <UAlert
        v-else-if="error"
        color="error"
        title="Could not load a session"
        :description="error.statusMessage ?? error.message"
        variant="subtle"
      />
    </div>
  </UContainer>
</template>
