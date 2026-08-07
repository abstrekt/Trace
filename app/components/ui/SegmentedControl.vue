<script setup lang="ts">
export interface SegmentedControlItem {
  label: string
  value: string
  icon?: string
  count?: number
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    items: SegmentedControlItem[]
    class?: string
    testIdPrefix?: string
  }>(),
  {},
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const listRef = ref<HTMLDivElement | null>(null)

function select(value: string) {
  emit('update:modelValue', value)
}

function onKeydown(event: KeyboardEvent, index: number) {
  const buttons = listRef.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
  if (!buttons?.length) return

  let next = index
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault()
    next = (index + 1) % buttons.length
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault()
    next = (index - 1 + buttons.length) % buttons.length
  } else if (event.key === 'Home') {
    event.preventDefault()
    next = 0
  } else if (event.key === 'End') {
    event.preventDefault()
    next = buttons.length - 1
  } else {
    return
  }

  const item = props.items[next]
  if (item) {
    select(item.value)
    buttons[next]?.focus()
  }
}
</script>

<template>
  <div
    ref="listRef"
    role="tablist"
    class="inline-flex items-center gap-0.75 p-0.75 paper-segment-track"
    :class="props.class"
  >
    <button
      v-for="(item, index) in items"
      :key="item.value"
      type="button"
      role="tab"
      :aria-selected="modelValue === item.value"
      :tabindex="modelValue === item.value ? 0 : -1"
      class="inline-flex items-center gap-1.5 px-3.25 py-1.5 text-[13px] leading-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      :class="modelValue === item.value ? 'paper-segment-active' : 'paper-segment-inactive'"
      :data-testid="testIdPrefix ? `${testIdPrefix}-${item.value}` : undefined"
      @click="select(item.value)"
      @keydown="onKeydown($event, index)"
    >
      <UIcon v-if="item.icon" :name="item.icon" class="size-3.5 shrink-0" aria-hidden="true" />
      {{ item.label }}
      <span
        v-if="item.count !== undefined"
        class="text-[11px] font-semibold tabular-nums paper-segment-count"
      >
        {{ item.count }}
      </span>
    </button>
  </div>
</template>
