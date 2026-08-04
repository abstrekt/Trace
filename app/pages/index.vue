<script setup lang="ts">
const { data: health } = await useFetch('/api/health')

const creating = ref(false)

async function createSession() {
  creating.value = true
  try {
    const session = await $fetch('/api/sessions', { method: 'POST' })
    await navigateTo(`/session/${session.id}`)
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <UContainer class="py-16">
    <div class="space-y-4">
      <h1 class="text-3xl font-bold">Trace</h1>
      <p class="text-muted">
        Agent execution debugger — Perceive → Decide → Act → Observe.
      </p>

      <UAlert
        :color="health?.database === 'connected' ? 'success' : 'error'"
        :title="`Database: ${health?.database ?? 'unknown'}`"
        variant="subtle"
      />

      <UButton :loading="creating" @click="createSession">
        Create session
      </UButton>

      <p class="text-sm text-muted">
        Phase 1 walking skeleton — seeds one blocked vendor case.
      </p>
    </div>
  </UContainer>
</template>
