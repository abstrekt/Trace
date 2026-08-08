import type { Ref } from "vue";

/**
 * Two representations of one run, and nothing else.
 *
 * "Debug this run" used to open a third — a single-vendor stepper on
 * `?view=steps` — which meant two different URLs both meaning "look at this
 * vendor", differing only in whether the surrounding lanes were drawn. The
 * graph already answers that question and keeps the vendor in the context of
 * the run it belongs to, so debugging is now the graph, panned to the lane.
 */
export type View = "table" | "graph";
export const VIEWS = ["table", "graph"] as const;

/**
 * The view/URL half of `index.vue`'s state: which representation is showing,
 * and keeping the URL's `?view=`/`?vendor=` in sync with it. Vendor selection
 * itself lives in `usePageSelection` — `syncUrl` takes the vendor id as a
 * parameter rather than reading a shared ref, so the two composables don't
 * need to know about each other's internals.
 */
export function usePageUrlSync(props: {
  graphFullscreen: Ref<boolean>;
  taskOpen: Ref<boolean>;
}) {
  const route = useRoute();
  const router = useRouter();

  const view = ref<View>("table");

  /**
   * Both keys written together, always with `replace`: switching views and
   * clicking down a list of vendors is browsing one page, not visiting six, and
   * each step landing in history would make Back mean "the previous thing I
   * glanced at" instead of "the page before this one".
   *
   * `table` is omitted rather than spelled out — the default view shouldn't need
   * to be stated to be reached.
   */
  function syncUrl(vendorId: string | null) {
    const { vendor: _vendor, view: _view, ...rest } = route.query;
    const query: Record<string, string> = {
      ...(rest as Record<string, string>),
    };
    if (vendorId) query.vendor = vendorId;
    if (view.value !== "table") query.view = view.value;
    router.replace({ query });
  }

  function applyViewTransitions(next: View) {
    if (next === "table" && props.graphFullscreen.value) {
      props.graphFullscreen.value = false;
    }
    if (next === "graph" && props.taskOpen.value) {
      props.taskOpen.value = false;
    }
  }

  /**
   * The pure view switch: transitions, the ref, the URL. The caller (`index.vue`)
   * layers the graph-focus side effect on top, since that needs the vendor
   * selection this composable doesn't hold.
   */
  function setView(next: View, vendorId: string | null) {
    applyViewTransitions(next);
    view.value = next;
    syncUrl(vendorId);
  }

  /**
   * The table is server-rendered and has no client-only component to prove
   * hydration completed (the way `.vue-flow__node` does for the graph), so a
   * click on the SSR'd markup can land before Vue attaches its handlers. Kept as
   * a visible signal that hydration finished.
   */
  const hydrated = ref(false);

  onMounted(() => {
    const asked = route.query.view;
    if (typeof asked === "string" && VIEWS.includes(asked as View))
      view.value = asked as View;
    applyViewTransitions(view.value);
    hydrated.value = true;
  });

  return { view, syncUrl, setView, hydrated };
}
