<script setup lang="ts">
import type { NuxtError } from "#app";

/**
 * The one page that isn't the run.
 *
 * Without this, an unhandled throw or a bad path falls through to Nuxt's
 * default error page — unbranded, and offering a reviewer no way back to the
 * thing they came to look at. Trace has exactly one destination, so the way
 * back is never ambiguous: `/`.
 */
const props = defineProps<{ error: NuxtError }>();

const isNotFound = computed(() => props.error?.statusCode === 404);

const title = computed(() =>
  isNotFound.value ? "No such page" : "Something went wrong",
);

/**
 * The server's own sentence when it wrote one, and never the framework's.
 * `statusMessage` is the HTTP reason phrase, which is empty on HTTP/2 — the
 * same trap `apiMessage` documents — so an empty string counts as absent.
 */
const detail = computed(() => {
  const message =
    props.error?.statusMessage?.trim() || props.error?.message?.trim();
  if (isNotFound.value) {
    return "Trace is a single run at one route. Whatever this address was, it is not part of it.";
  }
  return (
    message || "The page could not be rendered. Reloading usually clears it."
  );
});
</script>

<template>
  <div class="h-dvh flex flex-col bg-muted">
    <header class="border-b border-default bg-default px-4 py-3">
      <h1 class="text-base font-semibold">Trace</h1>
    </header>

    <main class="flex-1 flex items-center justify-center p-6">
      <div class="max-w-[46ch] space-y-3 text-center">
        <UIcon
          :name="isNotFound ? 'i-lucide-compass' : 'i-lucide-triangle-alert'"
          class="size-6"
          :class="isNotFound ? 'text-muted' : 'text-warning'"
          aria-hidden="true"
        />
        <h2 class="text-lg font-semibold leading-tight">{{ title }}</h2>
        <p class="text-sm text-muted">{{ detail }}</p>
        <p v-if="error?.statusCode" class="text-xs text-muted tabular-nums">
          Error {{ error.statusCode }}
        </p>
        <UButton
          icon="i-lucide-arrow-left"
          size="sm"
          @click="clearError({ redirect: '/' })"
        >
          Back to the run
        </UButton>
      </div>
    </main>
  </div>
</template>
