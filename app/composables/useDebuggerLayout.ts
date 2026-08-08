const STORAGE_KEY = "trace-debugger-layout";
const LEGACY_KEY = "trace-panel-collapse";

/**
 * The bounds each pane is clamped to.
 *
 * Exported because the resize handles report them as `aria-valuemin` /
 * `aria-valuemax` — a focusable `role="separator"` has to say what range it is
 * moving through, and reading them from here is what stops the announced range
 * from drifting from the one `clamp` actually enforces.
 */
export const LAYOUT_LIMITS = {
  taskWidth: { min: 200, max: 280 },
  auditWidth: { min: 250, max: 400 },
  vendorPaneHeight: {
    min: 120,
    max: 520,
    /** Activity pane keeps at least this much height when resizing. */
    activityMin: 120,
  },
} as const;

const DEFAULTS: DebuggerLayoutState = {
  taskWidth: 260,
  auditWidth: 380,
  vendorPaneHeight: 280,
  taskOpen: true,
  detailOpen: true,
};

interface DebuggerLayoutState {
  taskWidth: number;
  auditWidth: number;
  vendorPaneHeight: number;
  taskOpen: boolean;
  detailOpen: boolean;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Vendor/activity split bounds — activity capped at 50% of the container. */
export function vendorPaneHeightBounds(containerHeight?: number) {
  const limits = LAYOUT_LIMITS.vendorPaneHeight;
  if (!containerHeight) {
    return { min: limits.min, max: limits.max };
  }
  const half = containerHeight * 0.5;
  const vendorMin = Math.max(limits.min, half);
  const vendorMax = Math.min(limits.max, containerHeight - limits.activityMin);
  return { min: vendorMin, max: Math.max(vendorMin, vendorMax) };
}

function normalizeState(state: DebuggerLayoutState): DebuggerLayoutState {
  return {
    taskWidth: clamp(
      state.taskWidth,
      LAYOUT_LIMITS.taskWidth.min,
      LAYOUT_LIMITS.taskWidth.max,
    ),
    auditWidth: clamp(
      state.auditWidth,
      LAYOUT_LIMITS.auditWidth.min,
      LAYOUT_LIMITS.auditWidth.max,
    ),
    vendorPaneHeight: clamp(
      state.vendorPaneHeight,
      LAYOUT_LIMITS.vendorPaneHeight.min,
      LAYOUT_LIMITS.vendorPaneHeight.max,
    ),
    taskOpen: state.taskOpen,
    detailOpen: state.detailOpen,
  };
}

function readState(): DebuggerLayoutState {
  const base = { ...DEFAULTS };

  if (!import.meta.client) return base;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DebuggerLayoutState>;
      return normalizeState({
        taskWidth: parsed.taskWidth ?? base.taskWidth,
        auditWidth: parsed.auditWidth ?? base.auditWidth,
        vendorPaneHeight: parsed.vendorPaneHeight ?? base.vendorPaneHeight,
        taskOpen: parsed.taskOpen ?? base.taskOpen,
        detailOpen: parsed.detailOpen ?? base.detailOpen,
      });
    }
  } catch {
    // fall through to legacy migration
  }

  try {
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as { task?: boolean };
      return { ...base, taskOpen: parsed.task ?? base.taskOpen };
    }
  } catch {
    // ignore
  }

  return base;
}

function writeState(state: DebuggerLayoutState) {
  if (!import.meta.client) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/**
 * Side panel widths, vendor/activity split height, and open state.
 */
export function useDebuggerLayout() {
  const taskWidth = ref(DEFAULTS.taskWidth);
  const auditWidth = ref(DEFAULTS.auditWidth);
  const vendorPaneHeight = ref(DEFAULTS.vendorPaneHeight);
  const taskOpen = ref(DEFAULTS.taskOpen);
  const detailOpen = ref(DEFAULTS.detailOpen);

  onMounted(() => {
    const stored = readState();
    taskWidth.value = stored.taskWidth;
    auditWidth.value = stored.auditWidth;
    vendorPaneHeight.value = stored.vendorPaneHeight;
    taskOpen.value = stored.taskOpen;
    detailOpen.value = stored.detailOpen;
  });

  watch(
    [taskWidth, auditWidth, vendorPaneHeight, taskOpen, detailOpen],
    ([taskW, auditW, vendorH, task, detail]) => {
      writeState({
        taskWidth: taskW,
        auditWidth: auditW,
        vendorPaneHeight: vendorH,
        taskOpen: task,
        detailOpen: detail,
      });
    },
  );

  function resizeTask(delta: number) {
    const { min, max } = LAYOUT_LIMITS.taskWidth;
    const next = taskWidth.value + delta;
    if (next < min) {
      taskOpen.value = false;
      taskWidth.value = min;
      return;
    }
    taskWidth.value = clamp(next, min, max);
  }

  function resizeAudit(delta: number) {
    const { min, max } = LAYOUT_LIMITS.auditWidth;
    const next = auditWidth.value - delta;
    if (next < min) {
      detailOpen.value = false;
      auditWidth.value = min;
      return;
    }
    auditWidth.value = clamp(next, min, max);
  }

  function resizeVendorPane(delta: number, containerHeight?: number) {
    const bounds = vendorPaneHeightBounds(containerHeight);
    vendorPaneHeight.value = clamp(
      vendorPaneHeight.value + delta,
      bounds.min,
      bounds.max,
    );
  }

  function clampVendorPaneHeight(containerHeight?: number) {
    if (!containerHeight) return;
    const bounds = vendorPaneHeightBounds(containerHeight);
    vendorPaneHeight.value = clamp(
      vendorPaneHeight.value,
      bounds.min,
      bounds.max,
    );
  }

  function resetTaskWidth() {
    taskWidth.value = DEFAULTS.taskWidth;
  }

  function resetAuditWidth() {
    auditWidth.value = DEFAULTS.auditWidth;
  }

  function resetVendorPaneHeight() {
    vendorPaneHeight.value = DEFAULTS.vendorPaneHeight;
  }

  return {
    taskWidth,
    auditWidth,
    vendorPaneHeight,
    taskOpen,
    detailOpen,
    resizeTask,
    resizeAudit,
    resizeVendorPane,
    clampVendorPaneHeight,
    resetTaskWidth,
    resetAuditWidth,
    resetVendorPaneHeight,
  };
}
