<template>
  <UApp>
    <!--
      Covers client-side navigation between pages while their awaited data
      resolves — the initial SSR load never shows a blank state (Nuxt
      suspends until `await useFetch` resolves server-side), but a client-side
      route change does, and this is the idiomatic Nuxt fix rather than
      hand-rolled pending state on every page.
    -->
    <NuxtLoadingIndicator />
    <NuxtPage />
  </UApp>
</template>
