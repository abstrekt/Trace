<script setup lang="ts">
/**
 * A vendor's stand-in logo: initials on a colour derived from its id.
 *
 * The colour is hashed here rather than stored on the fixture on purpose.
 * `VendorFixture` is consumed by the seed script, the server seeder and the
 * orchestrator, and asserted by the fixture unit tests — adding a presentation
 * field to it would push a UI concern through four non-UI call sites. Hashing
 * instead means a vendor added tomorrow gets a colour for free, and the same
 * vendor gets the same colour on the server and in the browser.
 */
const props = withDefaults(
  defineProps<{ vendorId: string; name: string; size?: number }>(),
  { size: 28 },
);

/**
 * Foreground/background pairs, each verified past 4.5:1 in *both* modes —
 * white on a -800 ground in light, a -900 ink on a -200 ground in dark.
 * Written as literal class strings so Tailwind's scanner can see them.
 */
const PALETTE = [
  "bg-blue-800 text-white dark:bg-blue-200 dark:text-blue-900",
  "bg-emerald-800 text-white dark:bg-emerald-200 dark:text-emerald-900",
  "bg-amber-800 text-white dark:bg-amber-200 dark:text-amber-900",
  "bg-rose-800 text-white dark:bg-rose-200 dark:text-rose-900",
  "bg-violet-800 text-white dark:bg-violet-200 dark:text-violet-900",
  "bg-cyan-800 text-white dark:bg-cyan-200 dark:text-cyan-900",
] as const;

/** djb2 — cheap, stable, and identical on every platform. */
function hash(value: string): number {
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = (h * 33) ^ value.charCodeAt(i);
  return Math.abs(h);
}

const initials = computed(() => {
  const words = props.name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const letters =
    words.length === 1 ? words[0]!.slice(0, 2) : words[0]![0]! + words[1]![0]!;
  return letters.toUpperCase();
});

const tone = computed(() => PALETTE[hash(props.vendorId) % PALETTE.length]!);
</script>

<template>
  <!-- Decorative: the vendor's name is always rendered next to this, so
       announcing the same initials again would just be noise. -->
  <span
    aria-hidden="true"
    class="inline-flex shrink-0 items-center justify-center rounded-md font-semibold leading-none tracking-tight"
    :class="tone"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      fontSize: `${Math.round(size * 0.4)}px`,
    }"
  >
    {{ initials }}
  </span>
</template>
