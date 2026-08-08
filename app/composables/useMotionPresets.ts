/**
 * Shared `v-motion` variants — one vocabulary for entrance motion instead of
 * every component inventing its own durations and easings.
 *
 * Transform-only, deliberately no `opacity`: a contrast check samples actual
 * rendered pixels, and an opacity fade over a button with a verified
 * AA-contrast color briefly measures as a failing blend mid-transition. That
 * was caught by the axe-core browser suite, which has since been removed
 * along with Playwright — so the rule is now upheld by these presets rather
 * than by a test, which is the reason it is written down here.
 *
 * `prefers-reduced-motion` is handled once, globally, in `main.css` (it
 * collapses all transition/animation durations), so presets here don't need
 * to branch on it individually.
 */
export function useMotionPresets() {
  const slideUp = {
    initial: { y: 8 },
    enter: { y: 0, transition: { duration: 220, ease: "easeOut" } },
  };

  const scaleIn = {
    initial: { scale: 0.94 },
    enter: { scale: 1, transition: { duration: 180, ease: "easeOut" } },
  };

  return { slideUp, scaleIn };
}
