<script setup lang="ts">
import { useVueFlow } from '@vue-flow/core'

const props = defineProps<{ nodeId: string | null }>()

const { fitView } = useVueFlow()
const hasFocused = ref(false)

watch(
  () => props.nodeId,
  async (id) => {
    if (!id || hasFocused.value) return
    hasFocused.value = true
    await nextTick()
    await fitView({ nodes: [id], padding: 0.4, duration: 200 })
  },
  { immediate: true },
)
</script>

<template />
