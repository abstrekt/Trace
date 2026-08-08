<script setup lang="ts">
import { Handle, Position, useVueFlow } from "@vue-flow/core";
import type { GraphNode } from "~~/shared/utils/graph";

const props = defineProps<{
  data: GraphNode["data"];
  selected?: boolean;
}>();

const event = computed(() => props.data.event);

const { nodeTone, nodeChrome, confidenceTone } = useStatusTone();

/** Status is legible without clicking — FR2. */
const chrome = computed(() =>
  nodeChrome(event.value.status, props.data.superseded),
);
const tone = computed(() =>
  nodeTone(event.value.status, props.data.superseded),
);

const recommendation = computed(
  () => (event.value.output as { recommendation?: string })?.recommendation,
);

const reasoning = computed(
  () => (event.value.output as { reasoning?: string })?.reasoning,
);

const confidenceValue = computed(() => {
  const value = (event.value.output as { confidence?: number })?.confidence;
  return typeof value === "number" ? value : null;
});

const showConfidence = computed(
  () =>
    !props.data.superseded &&
    event.value.phase === "decide" &&
    event.value.status === "blocked" &&
    confidenceValue.value !== null,
);

/** Mirrors `cardHeightFor` in `shared/utils/graph.ts` — the layout module
 *  reserves a taller box for exactly this case. */
const isGatedDecide = computed(
  () =>
    !props.data.superseded &&
    event.value.phase === "decide" &&
    event.value.status === "blocked",
);

/** Blocked decide steps: a one-line reasoning teaser on the card itself. */
const reasoningPreview = computed(() => {
  if (props.data.superseded) return null;
  if (event.value.phase !== "decide" || event.value.status !== "blocked")
    return null;
  const text = reasoning.value;
  if (!text) return null;
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
});

/**
 * The one line a card leads with.
 *
 * A decision states itself; every other phase has a `summary` the fixtures
 * already write ("Retrieved 4 compliance documents", "Access unchanged. No
 * scopes revoked.") which was only ever visible in the detail panel. Using it
 * here means a card carries a fact about *this* step rather than repeating the
 * column it sits in.
 */
const summary = computed(() => {
  const value = (event.value.output as { summary?: string })?.summary;
  return typeof value === "string" ? value : null;
});

const cardLabel = computed(() =>
  recommendation.value
    ? recommendationLabel(recommendation.value)
    : summary.value,
);

/**
 * A decision is the card's subject; a summary is its footnote.
 *
 * They also differ in how much room they need. A recommendation is two words
 * ("Retain access") and belongs on one line. A summary is a sentence — and on
 * Perceive, Act and Observe it is the card's *only* content, since those
 * phases carry no recommendation and no reasoning, so nothing else competes
 * for the space and no chevron is drawn. Clipping it to one line meant sixty
 * cards reading "Retrieved 4 compli…", which is a fact about nothing. Two
 * lines fit inside the pinned `h-16` with room to spare: 48px of content box
 * against 32px of `text-xs`.
 */
const cardLabelClass = computed(() =>
  recommendation.value
    ? "text-sm font-medium truncate"
    : "text-xs text-muted line-clamp-2",
);

/** Whether the inline popover would have anything in it — a card with no
 *  reasoning and no recommendation offered a chevron that opened "No reasoning
 *  recorded for this step yet." */
const hasDetail = computed(() =>
  Boolean(reasoning.value || recommendation.value),
);

const { scaleIn } = useMotionPresets();

/**
 * The ends of the loop, which carry one terminal each rather than two.
 *
 * Read off `PHASE_SEQUENCE` rather than spelling `perceive`/`observe` here, so
 * the two stay whatever that array says the first and last steps are. Phase,
 * not edges: a step whose neighbour is merely hidden — **Show superseded
 * history** off — still *has* that connection, and dropping its socket would
 * claim otherwise. Only Perceive and Observe genuinely have nothing to join.
 */
const isChainEntry = computed(() => event.value.phase === PHASE_SEQUENCE[0]);
const isChainExit = computed(
  () => event.value.phase === PHASE_SEQUENCE[PHASE_SEQUENCE.length - 1],
);

/**
 * Phase hue on the rail — withheld wherever status has something to say.
 *
 * The two colour systems are kept mutually exclusive here rather than left to
 * the cascade. A blocked rail is amber because a human is needed, and a phase
 * tint underneath it would be a second signal in the one channel the gate
 * relies on. Superseded stands down too: history is grey on this canvas, and
 * a replaced step is no longer a live instance of its category.
 */
const railPhaseClass = computed(() => {
  if (props.data.superseded) return "";
  if (event.value.status === "blocked" || event.value.status === "running")
    return "";
  return PHASE_TONE[event.value.phase];
});

/** Blocked nodes carry an amber fill via NODE_CHROME — selection must not wipe it. */
const hasStatusFill = computed(
  () => event.value.status === "blocked" && !props.data.superseded,
);

const selectedClasses = computed(() => {
  if (!props.selected) return "";
  // Blocked cards already carry amber border + fill — cobalt selection ring reads as a
  // second, conflicting signal. Warning ring matches NODE_CHROME instead.
  const ringColor = hasStatusFill.value
    ? "ring-[var(--ui-warning)]"
    : "ring-[var(--graph-node-selected-ring)]";
  // Ring only. This used to append `shadow-[0_0_0_1px_…]` for a second outline,
  // which — `box-shadow` being one property — replaced the node's resting
  // shadow, so selecting a card was also the one thing that flattened it onto
  // the canvas.
  const ring = `ring-2 ring-inset ${ringColor}`;
  if (hasStatusFill.value) return ring;
  return `${ring} bg-elevated`;
});

/** Blocked is the moment this node needs a human — draw the eye once, not forever. */
const pulseBlocked = computed(() => chrome.value.pulse === true);

const selectAnimating = ref(false);
/** Cleared on unmount and re-entry: a lane re-renders while the pulse is
 *  running whenever a correction lands, and the old timer would otherwise fire
 *  into a card that no longer exists. */
let selectTimer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => props.selected,
  (isSelected) => {
    if (!isSelected) return;
    clearTimeout(selectTimer);
    selectAnimating.value = true;
    selectTimer = setTimeout(() => {
      selectAnimating.value = false;
    }, 200);
  },
);

/**
 * Inline expand/collapse, local to this card — separate from `selected`,
 * which is driven by Vue Flow's `@node-click` opening the side-panel
 * `NodeDetail`. The toggle button uses `@click.stop` so a quick glance at
 * the reasoning doesn't also hijack the side panel's selection; the two
 * affordances stay independent on purpose.
 */
const expanded = ref(false);
const cardRef = ref<HTMLElement | null>(null);
const popoverStyle = ref<{ top: string; left: string; width: string }>({
  top: "0px",
  left: "0px",
  width: "14rem",
});

const { viewport } = useVueFlow();

function updatePopoverPosition() {
  if (!cardRef.value || !expanded.value) return;
  const rect = cardRef.value.getBoundingClientRect();
  popoverStyle.value = {
    top: `${rect.bottom + 6}px`,
    left: `${rect.left}px`,
    width: "14rem",
  };
}

function toggleExpanded() {
  expanded.value = !expanded.value;
  if (expanded.value) nextTick(updatePopoverPosition);
}

watch(
  viewport,
  () => {
    if (expanded.value) updatePopoverPosition();
  },
  { deep: true },
);

watch(
  () => props.selected,
  (isSelected) => {
    if (isSelected) expanded.value = false;
  },
);

onMounted(() => {
  window.addEventListener("resize", updatePopoverPosition);
  window.addEventListener("scroll", updatePopoverPosition, true);
});

onUnmounted(() => {
  clearTimeout(selectTimer);
  window.removeEventListener("resize", updatePopoverPosition);
  window.removeEventListener("scroll", updatePopoverPosition, true);
});
</script>

<template>
  <!--
    `bg-default` is load-bearing, not decoration: without a fill, the canvas's
    dot Background renders straight through the card and the node never
    separates from the surface it sits on.
  -->
  <div
    ref="cardRef"
    v-motion
    :initial="scaleIn.initial"
    :enter="scaleIn.enter"
    class="graph-node relative flex border bg-default w-45 text-left transition-colors duration-200 cursor-pointer"
    :class="[
      chrome.border,
      // Pinned, not content-derived: `shared/utils/graph.ts` positions every
      // card against these two heights, and a lane only reads as a row when
      // its cards share a bottom edge as well as a top one.
      isGatedDecide ? 'h-24' : 'h-16',
      selectedClasses,
      selectAnimating ? 'animate-node-select' : '',
      pulseBlocked ? 'animate-blocked-pulse' : '',
    ]"
  >
    <!--
      Four handles, all named. A supersedes edge joins two cards in the *same*
      column, so routing it Right→Left forced it 175px backwards: the bezier's
      control points swept 340px, bulging into the gutters either side and
      crossing the band of both cards — under them, since Vue Flow draws edges
      beneath nodes. Bottom→Top makes that connection the short vertical hop it
      actually is. Ids are required once a node has more than one handle per
      type, and the edges name them explicitly.
    -->
    <Handle
      id="left"
      type="target"
      :position="Position.Left"
      :class="{ 'graph-terminal-hidden': isChainEntry }"
    />
    <Handle id="top" type="target" :position="Position.Top" />

    <!--
      Icon rail.

      The phase icon used to sit inline, first thing on the header row, sharing
      that line with the one fact the card carries. Pulling it into a band of
      its own is what gives every node the same leading silhouette at any zoom —
      the shape you scan a canvas by before any of the type is readable — and it
      hands the whole content row back to the fact.

      Tinted by phase, and only by phase — `PHASE_TONE` picks a hue for the
      category of step, `railPhaseClass` stands it down the moment status has a
      claim on the same 36px. The column header above the canvas carries the
      same four hues, which is what makes this a legend rather than decoration.
    -->
    <div
      class="graph-node-rail flex w-9 shrink-0 items-center justify-center border-r text-muted"
      :class="[chrome.rail, railPhaseClass]"
    >
      <!-- 20px in a 36px rail. At 16px the glyph read as a bullet beside the
           text rather than as the card's own mark, which is the job the rail
           took it off the content row to do. -->
      <UIcon
        :name="PHASE_ICON[event.phase]"
        class="size-5 shrink-0"
        :aria-label="event.phase"
      />
    </div>

    <!--
      Status, pinned to the corner rather than sat in the header row.

      Still legible without clicking (FR2) and still not color-alone — the icon
      shape carries it. What moves is where: overhanging the card's corner is
      where an n8n node reports what its last run did, and it reads at a glance
      across a lane of fifteen without competing with the row's text for space.
      Superseded wins over status: a replaced step isn't blocked any more, it's
      history, and saying "blocked" would imply it still needs action.
    -->
    <span
      class="graph-node-status absolute -top-1.5 -right-1.5 z-10 inline-flex size-4.5 items-center justify-center rounded-full"
      :title="tone.label"
    >
      <UIcon
        :name="tone.icon"
        class="size-3 shrink-0"
        :class="tone.badgeText ?? tone.text"
        aria-hidden="true"
      />
    </span>

    <div class="flex min-w-0 flex-1 flex-col justify-center px-2.5 py-2">
      <!--
        The phase name is *not* repeated here. A sticky column header above the
        canvas already says PERCEIVE / DECIDE / ACT / OBSERVE and tracks the
        pan, so printing it again on all sixty cards was the graph's single
        largest source of ink that says nothing. The rail is the scanning
        anchor, and this line carries the decision — the one thing on a Decide
        card worth reading at a glance.
      -->
      <div class="flex items-center justify-between gap-2">
        <span v-if="cardLabel" class="min-w-0" :class="cardLabelClass">
          {{ cardLabel }}
        </span>
        <div class="flex items-center gap-1 shrink-0">
          <span
            v-if="data.superseded && data.generation > 0"
            class="text-xs text-muted tabular-nums"
          >
            Gen {{ data.generation }}
          </span>

          <!--
            Local expand/collapse for a quick reasoning glance, additive to
            (not a replacement for) selecting the node to open the full
            `NodeDetail` side panel — see `toggleExpanded` above for why this
            stops propagation.
          -->
          <button
            v-if="!selected && hasDetail"
            type="button"
            class="rounded p-0.5 -m-0.5 text-muted hover:bg-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :aria-expanded="expanded"
            :aria-label="
              expanded ? 'Collapse step details' : 'Expand step details'
            "
            @click.stop="toggleExpanded"
          >
            <UIcon
              :name="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
              class="size-3.5 shrink-0"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      <!--
        `text-muted` measured 4.35:1 on the blocked node's red tint — a hairline
        AA miss, since that token is tuned for a neutral background, not a red
        one. tone.text carries that override, sourced from useStatusTone so it
        can't drift out of sync with the badge above.
      -->
      <!--
        Only a human is named. "Agent" was on every one of sixty cards — one
        fact restated until it carried no signal, which is exactly why the
        worklist table dropped its own Agent column. An operator's name on a
        card is the deviation, and deviations are what this canvas is for.
      -->
      <div
        v-if="event.actor === 'human'"
        class="text-xs mt-0.5 font-medium"
        :class="data.superseded ? 'text-muted' : 'text-primary'"
      >
        {{ actorLabel(event.actor) }}
      </div>
      <p v-if="showConfidence && confidenceValue !== null" class="mt-0.5">
        <UiStatusBadge
          variant="plain"
          :label="confidenceTone(confidenceValue).label"
          :tone="confidenceTone(confidenceValue).text"
          :icon="confidenceTone(confidenceValue).icon"
        />
      </p>
      <p
        v-if="reasoningPreview"
        class="text-xs mt-0.5 line-clamp-2"
        :class="tone.text"
      >
        {{ reasoningPreview }}
      </p>
    </div>

    <Handle
      id="right"
      type="source"
      :position="Position.Right"
      :class="{ 'graph-terminal-hidden': isChainExit }"
    />
    <Handle id="bottom" type="source" :position="Position.Bottom" />

    <!--
      Teleported so Vue Flow's overflow-hidden pane can't clip it. Position
      tracks the card through pan/zoom via viewport + scroll listeners.
    -->
    <Teleport to="body">
      <div
        v-if="expanded"
        v-motion
        :initial="scaleIn.initial"
        :enter="scaleIn.enter"
        class="fixed z-[9999] rounded-panel border bg-default px-3 py-2 text-xs shadow-lg"
        :class="chrome.border"
        :style="popoverStyle"
      >
        <p v-if="recommendation" class="font-semibold">
          {{ recommendationLabel(recommendation) }}
        </p>
        <p v-if="reasoning" class="mt-1 text-muted line-clamp-3">
          {{ reasoning }}
        </p>
        <p v-if="!recommendation && !reasoning" class="text-muted">
          No reasoning recorded for this step yet.
        </p>
      </div>
    </Teleport>
  </div>
</template>
