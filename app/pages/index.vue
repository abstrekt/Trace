<script setup lang="ts">
const { data: health } = await useFetch('/api/health')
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
    </div>
  </UContainer>
</template>
