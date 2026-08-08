<script setup lang="ts">
import type { TraceEvent } from "~~/shared/types/events";
import type { VendorFilters } from "~/composables/useAuditRows";
import { activePath, perceivedRecord } from "~~/shared/utils/events";
import { apiMessage } from "~/machines/correction";
import {
  LAYOUT_LIMITS,
  vendorPaneHeightBounds,
} from "~/composables/useDebuggerLayout";

/**
 * Trace, whole.
 *
 * One route, three panels, and a centre column that switches between the two
 * ways of looking at the same run: the worklist table and the execution graph.
 * These were three pages (`/`, `/session/:id`,
 * `/session/:id/vendor/:vendorId`) whose only real differences were which
 * events they filtered to and which component drew them — the same
 * composables, the same step detail, the same correction watcher, written out
 * three times. Representation is a view, not a destination.
 *
 * The session id never appears in a URL: there is exactly one run, and
 * `/api/demo-session` is what names it.
 */
const { data: health } = await useFetch("/api/health");

// Seeds the run on first visit if the database is empty, so a cold URL never
// lands on an empty workspace (FR12).
const {
  data: demo,
  pending: demoPending,
  error: demoError,
} = await useFetch("/api/demo-session");

const sessionId = computed(() => demo.value?.id ?? "");
const {
  events,
  status,
  vendors,
  blockedEvent,
  refresh,
  pending: sessionPending,
  error: sessionError,
} = useAgentSession(sessionId.value);

const pending = computed(
  () => demoPending.value || (!!sessionId.value && sessionPending.value),
);
const error = computed(() => demoError.value ?? sessionError.value);

/**
 * The server's reason for a failed load. Read out of the response body rather
 * than off `statusMessage`, which is the HTTP reason phrase and therefore
 * empty on HTTP/2 — see `apiMessage`. A page that can't load is the worst
 * place to render a blank explanation.
 */
const loadErrorMessage = computed(
  () =>
    apiMessage(error.value) ||
    "The run could not be loaded. Reload to try again.",
);

/* -------------------------------------------------------------------------
 * View + selection, both carried in the URL
 * ---------------------------------------------------------------------- */

/**
 * Two representations of one run, and nothing else.
 *
 * "Debug this run" used to open a third — a single-vendor stepper on
 * `?view=steps` — which meant two different URLs both meaning "look at this
 * vendor", differing only in whether the surrounding lanes were drawn. The
 * graph already answers that question and keeps the vendor in the context of
 * the run it belongs to, so debugging is now the graph, panned to the lane.
 */
type View = "table" | "graph";
const VIEWS = ["table", "graph"] as const;

const VIEW_ITEMS = [
  { label: "Table", icon: "i-lucide-table", value: "table" },
  { label: "Graph", icon: "i-lucide-network", value: "graph" },
] as const;

const route = useRoute();
const router = useRouter();

const view = ref<View>("table");
const selectedVendorId = ref<string | null>(null);
const selectedEvent = ref<TraceEvent | null>(null);

/**
 * Both keys written together, always with `replace`: switching views and
 * clicking down a list of vendors is browsing one page, not visiting six, and
 * each step landing in history would make Back mean "the previous thing I
 * glanced at" instead of "the page before this one".
 *
 * `table` is omitted rather than spelled out — the default view shouldn't need
 * to be stated to be reached.
 */
function syncUrl() {
  const { vendor: _vendor, view: _view, ...rest } = route.query;
  const query: Record<string, string> = { ...(rest as Record<string, string>) };
  if (selectedVendorId.value) query.vendor = selectedVendorId.value;
  if (view.value !== "table") query.view = view.value;
  router.replace({ query });
}

/* -------------------------------------------------------------------------
 * Rows, filters, and the events they narrow
 * ---------------------------------------------------------------------- */

const {
  rows,
  filteredRows,
  filters,
  facets,
  activeFilterCount,
  resetFilters,
  attentionQueue,
  attentionCount,
  decidedCount,
} = useAuditRows(vendors);

// The filter panel never mutates what it's given — it hands back a whole new
// object, and this is the only place filter state is written.
function applyFilters(next: VendorFilters) {
  filters.value = next;
}

/**
 * One filter model, both representations.
 *
 * The graph used to own a separate `attentionOnly` switch, which is the Status
 * facet under a second name — two controls that could disagree about what
 * "just the gated ones" means. Narrowing the table now narrows the lanes.
 */
const visibleVendorIds = computed(
  () => new Set(filteredRows.value.map((r) => r.vendorId)),
);

const vendorEvents = computed(() =>
  selectedVendorId.value
    ? events.value.filter((e) => e.vendorId === selectedVendorId.value)
    : [],
);

const graphEvents = computed(() =>
  events.value.filter((e) => visibleVendorIds.value.has(e.vendorId)),
);

const {
  nodes,
  pendingNodes,
  edges,
  vendorIds,
  lanes,
  showHistory,
  supersededCount,
} = useExecutionGraph(graphEvents);

const replay = useReplay(sessionId.value, refresh);

/** The gate count and the Status facet are the same fact, so the count applies
 *  the filter rather than owning a second one. */
function filterToAttention() {
  filters.value = { query: "", statuses: ["blocked"], tiers: [], scopes: [] };
}

/* -------------------------------------------------------------------------
 * Layout
 * ---------------------------------------------------------------------- */

const vendorSplitRef = ref<HTMLElement | null>(null);
const graphFullscreen = ref(false);

const {
  taskOpen,
  detailOpen,
  taskWidth,
  auditWidth,
  vendorPaneHeight,
  resizeTask,
  resizeAudit,
  resizeVendorPane,
  clampVendorPaneHeight,
  resetTaskWidth,
  resetAuditWidth,
  resetVendorPaneHeight,
} = useDebuggerLayout();

const vendorPaneBounds = computed(() =>
  vendorPaneHeightBounds(vendorSplitRef.value?.clientHeight),
);

function onResizeVendorPane(delta: number) {
  resizeVendorPane(delta, vendorSplitRef.value?.clientHeight);
}

watch(
  () => vendorSplitRef.value?.clientHeight,
  (height) => {
    if (height) clampVendorPaneHeight(height);
  },
);

/* -------------------------------------------------------------------------
 * Actions
 * ---------------------------------------------------------------------- */

const graphFocusNodeId = ref<string | null>(null);
const graphFocusVendorRequest = ref<{ vendorId: string; seq: number } | null>(
  null,
);
let focusSeq = 0;

function focusVendorLane(vendorId: string) {
  focusSeq++;
  graphFocusVendorRequest.value = { vendorId, seq: focusSeq };
}

function applyViewTransitions(next: View) {
  if (next === "table" && graphFullscreen.value) {
    graphFullscreen.value = false;
  }
  if (next === "graph" && taskOpen.value) {
    taskOpen.value = false;
  }
}

function setView(next: View) {
  applyViewTransitions(next);
  view.value = next;
  syncUrl();
  // Arriving at the canvas with a row already chosen should land on that
  // vendor's lane, not wherever the viewport happened to be. Set synchronously
  // — `GraphFocus` reads the request on mount, which is after this.
  if (next === "graph" && selectedVendorId.value) {
    focusVendorLane(selectedVendorId.value);
  }
}

function ensureDetailOpen() {
  if (!detailOpen.value) detailOpen.value = true;
}

/** A vendor row. Clears the step so the detail panel re-derives its default
 *  for whoever was just chosen. */
function selectVendor(vendorId: string) {
  selectedVendorId.value = vendorId;
  selectedEvent.value = null;
  ensureDetailOpen();
  syncUrl();
}

/** A generalisation match → that vendor's lane, framed and selected. The
 *  operator decides what to do with it; nothing is applied on their behalf. */
function openVendorLane(vendorId: string) {
  selectVendor(vendorId);
  focusVendorLane(vendorId);
}

function clearSelection() {
  selectedVendorId.value = null;
  selectedEvent.value = null;
  syncUrl();
}

/** A graph node or an audit row. Moves the vendor selection with the step, so
 *  switching back to the table lands on the row you were reading. */
function selectStep(event: TraceEvent) {
  selectedEvent.value = event;
  if (selectedVendorId.value !== event.vendorId) {
    selectedVendorId.value = event.vendorId;
    syncUrl();
  }
  ensureDetailOpen();
}

/** Activity row → graph with that step framed and selected. */
function openActivityInGraph(event: TraceEvent) {
  selectedEvent.value = event;
  if (selectedVendorId.value !== event.vendorId) {
    selectedVendorId.value = event.vendorId;
  }
  graphFocusNodeId.value = event.id;
  ensureDetailOpen();
  setView("graph");
}

/**
 * "Debug this run" — the same destination as the Graph toggle, with the row's
 * vendor selected and its lane framed. It is the graph rather than a view of
 * its own because a debugger's job is to show the step *in* the run: the lanes
 * either side are what make a superseded branch or a stalled neighbour legible
 * at all.
 */
function debugVendor(vendorId: string) {
  selectedVendorId.value = vendorId;
  selectedEvent.value = null;
  ensureDetailOpen();
  setView("graph");
}

/* -------------------------------------------------------------------------
 * Detail panel
 * ---------------------------------------------------------------------- */

const selectedVendor = computed(
  () => rows.value.find((r) => r.vendorId === selectedVendorId.value) ?? null,
);

/**
 * What the step panel shows when no step has been clicked.
 *
 * Once a vendor is chosen the detail follows *that vendor's* chain in every
 * view — blocked first, then the decision, then whatever ran — so the panel,
 * the URL and the lane the graph pans to never name three different vendors.
 * The head of the review queue is only the fallback for having nothing
 * selected at all.
 */
const defaultEvent = computed(() => {
  const chain = activePath(vendorEvents.value);
  return (
    chain.find((e) => e.status === "blocked") ??
    chain.find((e) => e.phase === "decide") ??
    chain[0] ??
    blockedEvent.value ??
    null
  );
});

const detailEvent = computed(() => selectedEvent.value ?? defaultEvent.value);
const detailRecord = computed(() =>
  detailEvent.value
    ? perceivedRecord(events.value, detailEvent.value.vendorId)
    : null,
);
const effectiveSelectedId = computed(() => detailEvent.value?.id ?? null);

/** A challenge or correction draft belongs to one step. Moving the panel to
 *  another node without resetting would mount the thread on the wrong event. */
const CORRECTION_UI_STATES = new Set([
  "discussing",
  "editing",
  "submitting",
  "rejected",
  "conflict",
  "notFound",
  "failed",
  "stale",
]);

watch(
  () => detailEvent.value?.id,
  (nextId) => {
    const { eventId } = replay.context.value;
    if (!eventId || nextId === eventId) return;
    if (!CORRECTION_UI_STATES.has(replay.state.value)) return;
    replay.reset();
  },
);

/* -------------------------------------------------------------------------
 * Headings and announcements
 * ---------------------------------------------------------------------- */

/**
 * Corrections an operator has made. Every correction writes exactly one
 * `human` event — the replacement decision — while its replayed continuation
 * stays `agent`, so this counts overrides rather than rows touched.
 *
 * Stated in the Run overview panel because nowhere else in the chrome says
 * it: the toast fades and the graph marks only the edge you happen to be
 * looking at, and "your change is in the record" is the one claim this
 * product has to keep making.
 */
const correctionCount = computed(
  () => events.value.filter((e) => e.actor === "human").length,
);

/**
 * Compensating actions — a correction whose act already ran, reversed
 * without erasing that it happened (see `decisions.md`, "Compensating
 * actions"). The product's most distinctive mechanic had no surface in the
 * Run overview stats at all; this is that surface.
 */
const reversedCount = computed(
  () => events.value.filter((e) => e.compensates).length,
);

/**
 * When this run began — the earliest event's timestamp. Not `useAuditRows`'
 * old `lastRunAt` (max of decidedAt — the *most recent* decision, a
 * different fact). Seed data stamps every event `session start + index × 1s`
 * purely to break insert-order ties (see `server/utils/seed.ts`), so the
 * very first event's `createdAt` *is* the session's real creation instant —
 * an honest value, not a derived one.
 */
const runStartedAt = computed(() => {
  let earliest: Date | undefined;
  for (const e of events.value) {
    const at = new Date(e.createdAt);
    if (Number.isNaN(at.getTime())) continue;
    if (!earliest || at < earliest) earliest = at;
  }
  return earliest;
});

/**
 * The run in one line: what the agent finished on its own, what it stopped on,
 * and what you changed.
 *
 * Prose for the sr-only live region only — the same facts render as segments
 * in the Run overview panel, where the gate count is the filter it
 * already is elsewhere. Leads with the decided count rather than with
 * "Paused" — twelve of fifteen decided is a run that mostly worked and
 * escalated the rest, which is both more accurate and more use than a status
 * word.
 */
const runSummary = computed(() => {
  const parts = [
    `${decidedCount.value} of ${rows.value.length} vendors decided`,
  ];
  if (attentionCount.value > 0) {
    parts.push(`${attentionCount.value} waiting at the review gate`);
  }
  if (correctionCount.value > 0) {
    parts.push(`${correctionCount.value} corrected by you`);
  }
  return `${parts.join(", ")}.`;
});

const centerTitle = computed(() =>
  view.value === "graph" ? "Execution graph" : "Worklist",
);

/** Both views count the same narrowed set, and say so the same way — the graph
 *  used to report a bare lane count that read as a total. */
const centerMeta = computed(() => {
  const shown =
    view.value === "graph" ? vendorIds.value.length : filteredRows.value.length;
  return shown === rows.value.length
    ? `${rows.value.length} vendors`
    : `${shown} of ${rows.value.length} vendors`;
});

const branchAnnouncement = ref("");
const correctionAnnouncement = computed(() =>
  replay.failure.value
    ? replay.failure.value.message
    : branchAnnouncement.value,
);

/* -------------------------------------------------------------------------
 * Reactions to loaded and refreshed data
 * ---------------------------------------------------------------------- */

watch(events, (list) => {
  if (!selectedEvent.value) return;
  selectedEvent.value =
    list.find((e) => e.id === selectedEvent.value!.id) ?? null;
});

/** Vendor to jump to after a correction refresh — cleared once handled. */
const pendingCorrectionJump = ref<string | null>(null);

watch(
  () => replay.state.value,
  (current, previous) => {
    if (current === "applied" && previous === "submitting") {
      const corrected = events.value.find(
        (e) => e.id === replay.context.value.eventId,
      );
      if (corrected) pendingCorrectionJump.value = corrected.vendorId;
      // The toast is raised at the API boundary in `useReplay`, which is the
      // only place that sees what the correction actually did. This carries
      // the same sentence to the live region so a screen reader hears the
      // outcome rather than a generic "applied".
      branchAnnouncement.value = `Correction applied. ${replay.lastOutcome.value}`;
    }
    if (current === "idle" && previous === "refreshing") {
      if (pendingCorrectionJump.value) {
        const vendorId = pendingCorrectionJump.value;
        pendingCorrectionJump.value = null;
        const liveDecide = activePath(events.value, vendorId).find(
          (e) => e.phase === "decide",
        );
        if (liveDecide) {
          selectedEvent.value = liveDecide;
          graphFocusNodeId.value = liveDecide.id;
        }
      }
      branchAnnouncement.value = "";
    }
  },
);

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

/**
 * Opening on the vendor that needs a human is the whole point of the page, but
 * only *after* hydration: a default chosen during SSR would put the server's
 * idea of the selection into markup the client then has to agree with. An
 * explicit `?vendor=` wins over that default — that's a shared or reloaded
 * link, and dropping it on a different row would lose the place it names.
 */
watch(
  [hydrated, rows],
  () => {
    if (!hydrated.value || selectedVendorId.value || rows.value.length === 0)
      return;

    const asked =
      typeof route.query.vendor === "string" ? route.query.vendor : null;
    const requested =
      asked && rows.value.some((r) => r.vendorId === asked) ? asked : null;

    selectedVendorId.value =
      requested ?? attentionQueue.value[0]?.vendorId ?? null;

    // A pasted or reloaded "Debug this run" link has to land framed on its
    // lane, the same as clicking through to it does. `setView` can't do this
    // one — on arrival the vendor isn't resolved until the session responds,
    // which is here.
    if (view.value === "graph" && selectedVendorId.value) {
      focusVendorLane(selectedVendorId.value);
    }
  },
  { immediate: true },
);
</script>

<template>
  <div
    class="h-dvh flex flex-col overflow-hidden bg-muted"
    data-testid="home-shell"
    :data-hydrated="hydrated"
  >
    <header
      v-show="!graphFullscreen"
      class="border-b border-default bg-default px-4 py-3 flex items-center justify-between gap-4"
    >
      <div class="flex items-center gap-3 min-w-0">
        <div class="flex items-center gap-2 shrink-0">
          <!-- Waypoints, not a generic mark — the product name and the
               execution graph both are literally a traced path through
               nodes. -->
          <span
            class="flex size-7 shrink-0 items-center justify-center rounded-[--ui-radius] bg-primary text-inverted"
            aria-hidden="true"
          >
            <UIcon name="i-lucide-waypoints" class="size-4" />
          </span>
          <h1 class="text-base font-semibold">Trace</h1>
        </div>

        <div class="h-6 w-px shrink-0 bg-border" aria-hidden="true" />

        <!-- Product identity only — the run's own state (decided/gated/
             corrected) moved into the Run overview panel, which now
             carries what this used to state here. -->
        <p class="text-sm text-muted truncate">
          An execution debugger for AI agents
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UiColorModeToggle />
      </div>
    </header>

    <p aria-live="polite" class="sr-only">{{ pending ? "" : runSummary }}</p>
    <p aria-live="assertive" class="sr-only">{{ correctionAnnouncement }}</p>

    <UAlert
      v-if="health?.database !== 'connected'"
      color="error"
      :title="`Database: ${health?.database ?? 'unknown'}`"
      variant="subtle"
      icon="i-lucide-database"
      class="m-3"
    />

    <!-- Mirrors the real three-column shape below rather than a bare
         "Loading…" line, so the layout doesn't jump once data lands. -->
    <div
      v-if="pending"
      class="flex-1 flex flex-col lg:flex-row gap-0 overflow-hidden p-3 min-h-0"
      role="status"
      aria-label="Loading audit workspace"
    >
      <div
        class="shrink-0 min-h-0 rounded-panel border border-default bg-default overflow-hidden mb-3 lg:mb-0 w-full p-4 space-y-3"
        :style="{ width: `${taskWidth}px` }"
      >
        <USkeleton class="h-3.5 w-20" />
        <USkeleton class="h-3 w-full" />
        <USkeleton class="h-3 w-4/5" />
        <USkeleton class="h-20 w-full rounded-panel" />
      </div>

      <div
        class="flex-1 min-w-0 min-h-0 rounded-panel border border-default bg-default overflow-hidden mb-3 lg:mx-3 lg:mb-0 p-4 space-y-3"
      >
        <USkeleton class="h-3.5 w-32" />
        <USkeleton class="h-full w-full rounded-panel" />
      </div>

      <div
        class="shrink-0 min-h-0 rounded-panel border border-default bg-default overflow-hidden w-full p-4 space-y-3"
        :style="{ width: `${auditWidth}px` }"
      >
        <USkeleton class="h-3.5 w-24" />
        <USkeleton class="h-24 w-full rounded-panel" />
        <USkeleton class="h-24 w-full rounded-panel" />
      </div>
    </div>

    <UAlert
      v-else-if="error"
      color="error"
      title="Could not load the audit workspace"
      :description="loadErrorMessage"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      class="m-3"
    />

    <div
      v-else
      class="flex-1 flex flex-col lg:flex-row gap-0 overflow-hidden p-3 min-h-0"
    >
      <!-- Agent panel -->
      <aside
        v-show="!graphFullscreen"
        class="shrink-0 min-h-0 flex flex-col rounded-panel border border-default bg-default overflow-hidden mb-3 lg:mb-0 w-full lg:w-(--panel-width) lg:transition-[width] lg:duration-200 lg:ease-out"
        :style="{ '--panel-width': taskOpen ? `${taskWidth}px` : '2rem' }"
      >
        <DebuggerPanelShell
          v-model:open="taskOpen"
          eyebrow="Run overview"
          collapse-edge="left"
        >
          <HomeAgentCard
            :vendor-count="rows.length"
            :decided-count="decidedCount"
            :attention-count="attentionCount"
            :correction-count="correctionCount"
            :reversed-count="reversedCount"
            :started-at="runStartedAt"
            @open-queue="filterToAttention"
          />
        </DebuggerPanelShell>
      </aside>

      <DebuggerPanelResizeHandle
        v-if="taskOpen && !graphFullscreen"
        direction="horizontal"
        label="Resize agent panel"
        :value="taskWidth"
        :min="LAYOUT_LIMITS.taskWidth.min"
        :max="LAYOUT_LIMITS.taskWidth.max"
        @resize="resizeTask"
        @reset="resetTaskWidth"
      />

      <!-- Centre column: one run, three representations -->
      <main
        class="flex-1 min-w-0 min-h-0 flex flex-col gap-0 mb-3 lg:mb-0"
        :class="{
          'lg:ml-2': !graphFullscreen && !taskOpen,
          'lg:mr-2': !detailOpen,
        }"
      >
        <section
          class="flex-1 min-h-0 flex flex-col rounded-panel border border-default overflow-hidden bg-default"
        >
          <DebuggerPanelShell
            :collapsible="false"
            :title="centerTitle"
            :meta="centerMeta"
            :scroll-body="false"
            class="h-full"
          >
            <template #toolbar>
              <UiSegmentedControl
                label="Representation"
                :model-value="view"
                :items="[...VIEW_ITEMS]"
                test-id-prefix="view"
                @update:model-value="setView($event as View)"
              />
            </template>

            <div class="flex flex-col h-full min-h-0">
              <HomeTableToolbar
                class="shrink-0"
                :filters="filters"
                :facets="facets"
                :active-count="activeFilterCount"
                :shown-count="filteredRows.length"
                :total-count="rows.length"
                :show-superseded-option="
                  view === 'graph' && supersededCount > 0
                "
                v-model:show-history="showHistory"
                :superseded-count="supersededCount"
                @update:filters="applyFilters"
                @reset="resetFilters"
              />

              <div v-if="view === 'table'" class="flex-1 min-h-0 overflow-auto">
                <HomeVendorTable
                  :rows="filteredRows"
                  :selected-vendor-id="selectedVendorId"
                  @select="selectVendor"
                  @debug="debugVendor"
                  @reset="resetFilters"
                />
              </div>

              <div v-else class="flex-1 min-h-0">
                <DebuggerExecutionGraph
                  v-model:fullscreen="graphFullscreen"
                  :nodes="nodes"
                  :pending-nodes="pendingNodes"
                  :edges="edges"
                  :vendor-ids="vendorIds"
                  :lanes="lanes"
                  :events="graphEvents"
                  :selected-id="effectiveSelectedId"
                  :focus-node-id="graphFocusNodeId"
                  :focus-vendor-request="graphFocusVendorRequest"
                  :fit-view="false"
                  @select="selectStep"
                  @reset="resetFilters"
                />
              </div>
            </div>
          </DebuggerPanelShell>
        </section>
      </main>

      <DebuggerPanelResizeHandle
        v-if="detailOpen"
        direction="horizontal"
        label="Resize detail panel"
        :value="auditWidth"
        :min="LAYOUT_LIMITS.auditWidth.min"
        :max="LAYOUT_LIMITS.auditWidth.max"
        @resize="resizeAudit"
        @reset="resetAuditWidth"
      />

      <!-- Right column: the vendor on the worklist, the step in a debugger -->
      <aside
        id="node-detail"
        tabindex="-1"
        class="shrink-0 min-h-0 flex flex-col rounded-panel border border-default bg-default overflow-hidden w-full lg:w-(--panel-width) lg:self-stretch lg:transition-[width] lg:duration-200 lg:ease-out"
        :style="{ '--panel-width': detailOpen ? `${auditWidth}px` : '2rem' }"
      >
        <DebuggerPanelShell
          v-model:open="detailOpen"
          :eyebrow="view === 'table' ? 'Vendor summary' : 'Step details'"
          collapse-edge="right"
          rail-label="Vendor summary"
          :scroll-body="view !== 'table'"
          class="h-full"
        >
          <template v-if="view === 'table'">
            <div ref="vendorSplitRef" class="flex h-full min-h-0 flex-col">
              <!--
                `scroll-shadow-y`: this pane is a fixed height with the vendor
                card scrolling inside it, so a long rationale is cut off at the
                bottom edge mid-sentence with nothing saying there is more. The
                shadow appears only while content is actually past the edge —
                see main.css.
              -->
              <div
                class="shrink-0 min-h-0 overflow-y-auto scroll-shadow-y"
                :style="{ height: `${vendorPaneHeight}px` }"
              >
                <HomeVendorDetailCard
                  :vendor="selectedVendor"
                  :queue="attentionQueue"
                  @select="selectVendor"
                  @debug="debugVendor"
                />
              </div>

              <div
                class="min-h-0 flex-1 overflow-hidden flex flex-col border-t border-default"
              >
                <DebuggerPanelResizeHandle
                  direction="vertical"
                  inline
                  label="Resize vendor decision section"
                  :value="vendorPaneHeight"
                  :min="vendorPaneBounds.min"
                  :max="vendorPaneBounds.max"
                  @resize="onResizeVendorPane"
                  @reset="resetVendorPaneHeight"
                />
                <div class="min-h-0 flex-1 overflow-hidden">
                  <!--
                    Server-rendered. This was `<ClientOnly>` because the vendor
                    `USelect` inside it hydrated with a different child count
                    than SSR produced — that select is gone (the page owns the
                    vendor scope), and nothing left here is client-only:
                    `useLocalTimeDisplay` renders the UTC clock until mount by
                    design. The activity log is now in the initial HTML instead
                    of behind a "Loading activity…" flash.
                  -->
                  <DebuggerAuditTrail
                    :events="events"
                    :vendor-scope="selectedVendorId"
                    @open-in-graph="openActivityInGraph"
                  />
                </div>
              </div>
            </div>
          </template>
          <DebuggerNodeDetail
            v-else
            :event="detailEvent"
            :replay="replay"
            :record="detailRecord"
            :events="events"
            :challenge-enabled="demo?.challengeEnabled ?? false"
            @select="selectStep"
            @select-vendor="openVendorLane"
          />
        </DebuggerPanelShell>
      </aside>
    </div>
  </div>
</template>
