<script setup lang="ts">
/**
 * Phase 3: still deliberately raw, but grouped by vendor — five chains in one
 * flat list stopped being readable.
 *
 * Vue Flow, the three-panel layout, and any real design work are Phase 4.
 */
const route = useRoute()
const sessionId = route.params.id as string

const { data, refresh } = await useFetch(`/api/sessions/${sessionId}`)

const events = computed(() => (data.value?.events ?? []) as unknown as TraceEvent[])

/** Vendors in the order the agent worked them. */
const vendorIds = computed(() => [...new Set(events.value.map((e) => e.vendorId))])

const blockedDecide = computed(() =>
  activePath(events.value).find((e) => e.phase === 'decide' && e.status === 'blocked'),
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

function recommendationOf(event: TraceEvent) {
  return (event.output as { recommendation?: string })?.recommendation
}
</script>

<template>
  <UContainer class="py-10 space-y-8">
    <div>
      <NuxtLink to="/" class="text-sm underline">← back</NuxtLink>
      <h1 class="text-2xl font-bold mt-2">Vendor access review</h1>
      <p class="text-muted text-sm">
        Session {{ shortId(sessionId) }} · {{ data?.session?.status }} ·
        {{ vendorIds.length }} vendors · {{ events.length }} events
      </p>
    </div>

    <section v-if="blockedDecide" class="space-y-2 border rounded p-4">
      <h2 class="font-semibold">Blocked — {{ blockedDecide.vendorId }}</h2>
      <p class="text-sm text-muted">
        Agent recommends
        <strong>{{ recommendationOf(blockedDecide) }}</strong>
        at {{ (blockedDecide.output as any)?.confidence }} confidence.
      </p>
      <p class="text-sm">{{ (blockedDecide.output as any)?.reasoning }}</p>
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

    <section v-for="vendorId in vendorIds" :key="vendorId" class="space-y-2">
      <h2 class="font-semibold border-b pb-1">{{ vendorId }}</h2>

      <div class="grid md:grid-cols-2 gap-6">
        <div>
          <h3 class="text-xs uppercase tracking-wide text-muted mb-2">
            Active path ({{ activePath(events, vendorId).length }})
          </h3>
          <ul class="space-y-2">
            <li
              v-for="e in activePath(events, vendorId)"
              :key="e.id"
              class="border rounded p-2 text-sm"
            >
              <div class="font-mono text-xs text-muted">
                seq {{ e.sequence }} · {{ e.actor }} · {{ shortId(e.branchId) }}
              </div>
              <div class="font-semibold">
                {{ e.phase }} — {{ e.status }}
                <span v-if="recommendationOf(e)">· {{ recommendationOf(e) }}</span>
              </div>
            </li>
          </ul>
        </div>

        <div>
          <h3 class="text-xs uppercase tracking-wide text-muted mb-2">
            Audit trail ({{ auditTrail(events, vendorId).length }})
          </h3>
          <ul class="space-y-2">
            <li
              v-for="e in auditTrail(events, vendorId)"
              :key="e.id"
              class="border rounded p-2 text-sm"
              :class="e.supersededBy ? 'opacity-60 border-dashed' : ''"
            >
              <div class="font-mono text-xs text-muted">
                seq {{ e.sequence }} · {{ e.actor }} · {{ shortId(e.branchId) }}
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
            </li>
          </ul>
        </div>
      </div>
    </section>
  </UContainer>
</template>
