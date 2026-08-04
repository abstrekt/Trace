<script setup lang="ts">
/**
 * Phase 1: deliberately raw. Two lists side by side make the exit criterion
 * visible at a glance — the active path (superseded excluded) and the full
 * audit trail (superseded included and marked).
 *
 * Vue Flow, panels, and design work land in Phase 4.
 */
const route = useRoute()
const sessionId = route.params.id as string

const { data, refresh } = await useFetch(`/api/sessions/${sessionId}`)

// `activePath` / `auditTrail` are auto-imported from shared/utils — the same
// implementation the server uses, so both derive the same view of history.
const events = computed(() => (data.value?.events ?? []) as unknown as TraceEvent[])
const active = computed(() => activePath(events.value))
const trail = computed(() => auditTrail(events.value))

const blockedDecide = computed(() =>
  active.value.find((e) => e.phase === 'decide' && e.status === 'blocked'),
)

const reasoning = ref('')
const submitting = ref(false)
const errorMessage = ref('')

async function submitCorrection() {
  if (!blockedDecide.value) return
  submitting.value = true
  errorMessage.value = ''
  try {
    await $fetch(
      `/api/sessions/${sessionId}/events/${blockedDecide.value.id}/correct`,
      { method: 'POST', body: { recommendation: 'retain', reasoning: reasoning.value } },
    )
    reasoning.value = ''
    await refresh()
  } catch (error: any) {
    errorMessage.value = error?.statusMessage ?? error?.message ?? 'Correction failed'
  } finally {
    submitting.value = false
  }
}

function shortId(id: string | null) {
  return id ? id.slice(0, 8) : '—'
}
</script>

<template>
  <UContainer class="py-10 space-y-8">
    <div>
      <NuxtLink to="/" class="text-sm underline">← back</NuxtLink>
      <h1 class="text-2xl font-bold mt-2">Session {{ shortId(sessionId) }}</h1>
      <p class="text-muted text-sm">Status: {{ data?.session?.status }}</p>
    </div>

    <section v-if="blockedDecide" class="space-y-2 border p-4 rounded">
      <h2 class="font-semibold">Correct the blocked decision</h2>
      <p class="text-sm text-muted">
        Agent recommended
        <strong>{{ (blockedDecide.output as any)?.recommendation }}</strong>
        — event {{ shortId(blockedDecide.id) }}
      </p>
      <textarea
        v-model="reasoning"
        rows="3"
        class="w-full border rounded p-2 text-sm"
        placeholder="Why is the agent wrong?"
      />
      <UButton
        :loading="submitting"
        :disabled="!reasoning.trim()"
        @click="submitCorrection"
      >
        Correct and replay from here
      </UButton>
      <p v-if="errorMessage" class="text-sm text-error">{{ errorMessage }}</p>
    </section>

    <div class="grid md:grid-cols-2 gap-8">
      <section>
        <h2 class="font-semibold mb-2">Active path ({{ active.length }})</h2>
        <ul class="space-y-2">
          <li v-for="e in active" :key="e.id" class="border rounded p-3 text-sm">
            <div class="font-mono text-xs text-muted">
              seq {{ e.sequence }} · {{ e.actor }} · branch {{ shortId(e.branchId) }}
            </div>
            <div class="font-semibold">{{ e.phase }} — {{ e.status }}</div>
            <pre class="text-xs whitespace-pre-wrap mt-1">{{ e.output }}</pre>
          </li>
        </ul>
      </section>

      <section>
        <h2 class="font-semibold mb-2">Audit trail ({{ trail.length }})</h2>
        <ul class="space-y-2">
          <li
            v-for="e in trail"
            :key="e.id"
            class="border rounded p-3 text-sm"
            :class="e.supersededBy ? 'opacity-60 border-dashed' : ''"
          >
            <div class="font-mono text-xs text-muted">
              seq {{ e.sequence }} · {{ e.actor }} · branch {{ shortId(e.branchId) }}
            </div>
            <div class="font-semibold">
              {{ e.phase }} — {{ e.status }}
              <span v-if="e.supersededBy" class="text-error">
                · superseded by {{ shortId(e.supersededBy) }}
              </span>
              <span v-if="e.forkedFrom" class="text-primary">
                · forked from {{ shortId(e.forkedFrom) }}
              </span>
            </div>
            <pre class="text-xs whitespace-pre-wrap mt-1">{{ e.output }}</pre>
          </li>
        </ul>
      </section>
    </div>
  </UContainer>
</template>
