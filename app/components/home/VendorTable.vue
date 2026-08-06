<script setup lang="ts">
import type { VendorRow } from '~/composables/useAuditRows'

/**
 * Every vendor in the current run, one row each.
 *
 * A row selects; it no longer expands. History used to unfold inline beneath
 * the row, which pushed the rest of the table down and meant comparing two
 * vendors' histories was impossible — that view now lives in the detail card,
 * and this component only ever reports which vendor the operator is looking at.
 */
defineProps<{
  rows: VendorRow[]
  selectedVendorId: string | null
  sessionId: string
}>()

defineEmits<{ select: [vendorId: string] }>()

const { nodeTone } = useStatusTone()

function truncate(text: string | undefined, max = 90) {
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max)}…` : text
}
</script>

<template>
  <table class="w-full text-sm">
    <thead
      class="sticky top-0 z-10 border-b border-default bg-default text-left text-xs text-muted uppercase tracking-wide"
    >
      <tr>
        <th class="px-4 py-2 font-medium">Vendor</th>
        <th class="px-4 py-2 font-medium">Summary</th>
        <th class="px-4 py-2 font-medium">Time</th>
        <th class="px-4 py-2 font-medium">Status</th>
        <th class="px-4 py-2 font-medium">Tags</th>
        <th class="px-4 py-2 font-medium sr-only">Actions</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="row in rows"
        :key="row.vendorId"
        class="border-b border-default last:border-b-0 cursor-pointer transition-colors duration-200"
        :class="selectedVendorId === row.vendorId ? 'bg-elevated' : 'hover:bg-elevated/50'"
        :data-testid="`audit-row-${row.vendorId}`"
        @click="$emit('select', row.vendorId)"
      >
        <td class="px-4 py-3 font-medium">
          <span class="flex items-center gap-2">
            <UiVendorLogo :vendor-id="row.vendorId" :name="row.name" :size="26" />
            <span>{{ row.name }}</span>
          </span>
        </td>
        <!-- The widest column: the summary is the only cell carrying a
             sentence, so it gets the room the Agent column used to take. -->
        <td class="px-4 py-3 text-muted w-[38%]">
          <span v-if="row.recommendation" class="text-default font-medium">{{
            recommendationLabel(row.recommendation)
          }}</span>
          <span v-if="row.reasoning"> · {{ truncate(row.reasoning) }}</span>
        </td>
        <td class="px-4 py-3 text-muted whitespace-nowrap">{{ formatDay(row.decidedAt) }}</td>
        <td class="px-4 py-3">
          <UiStatusBadge
            variant="plain"
            :label="nodeTone(row.status).label"
            :status="row.status"
          />
        </td>
        <td class="px-4 py-3">
          <div class="flex flex-wrap gap-1">
            <UBadge color="neutral" variant="subtle" size="sm">
              {{ tierLabel(row.tier) }}
            </UBadge>
            <UBadge
              v-for="scope in row.accessScope"
              :key="scope"
              color="neutral"
              variant="subtle"
              size="sm"
            >
              {{ scopeLabel(scope) }}
            </UBadge>
          </div>
        </td>
        <td class="px-4 py-3 text-right">
          <UButton
            :to="`/session/${sessionId}/vendor/${row.vendorId}`"
            size="xs"
            icon="i-lucide-bug"
            variant="subtle"
            :data-testid="`debug-${row.vendorId}`"
            @click.stop
          >
            Debug
          </UButton>
        </td>
      </tr>
    </tbody>
  </table>
</template>
