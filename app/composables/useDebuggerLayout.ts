const STORAGE_KEY = 'trace-debugger-layout'
const LEGACY_KEY = 'trace-panel-collapse'

export const VENDOR_PANE_LIMITS = {
  min: 120,
  max: 520,
  /** Activity pane keeps at least this much height when resizing. */
  activityMin: 120,
} as const

const DEFAULTS: DebuggerLayoutState = {
  taskWidth: 260,
  auditWidth: 300,
  vendorPaneHeight: 280,
  taskOpen: true,
  detailOpen: true,
}

const LIMITS = {
  taskWidth: { min: 200, max: 420 },
  auditWidth: { min: 240, max: 480 },
} as const

interface DebuggerLayoutState {
  taskWidth: number
  auditWidth: number
  vendorPaneHeight: number
  taskOpen: boolean
  detailOpen: boolean
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function readState(overrides?: Partial<DebuggerLayoutState>): DebuggerLayoutState {
  const base = { ...DEFAULTS, ...overrides }

  if (!import.meta.client) return base

  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DebuggerLayoutState>
      return {
        taskWidth: parsed.taskWidth ?? base.taskWidth,
        auditWidth: parsed.auditWidth ?? base.auditWidth,
        vendorPaneHeight: parsed.vendorPaneHeight ?? base.vendorPaneHeight,
        taskOpen: parsed.taskOpen ?? base.taskOpen,
        detailOpen: parsed.detailOpen ?? base.detailOpen,
      }
    }
  } catch {
    // fall through to legacy migration
  }

  try {
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy) {
      const parsed = JSON.parse(legacy) as { task?: boolean }
      return { ...base, taskOpen: parsed.task ?? base.taskOpen }
    }
  } catch {
    // ignore
  }

  return base
}

function writeState(state: DebuggerLayoutState) {
  if (!import.meta.client) return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

/**
 * Side panel widths, vendor/activity split height, and open state.
 */
export function useDebuggerLayout(options?: { defaults?: Partial<DebuggerLayoutState> }) {
  const routeDefaults = options?.defaults ?? {}
  const taskWidth = ref(routeDefaults.taskWidth ?? DEFAULTS.taskWidth)
  const auditWidth = ref(routeDefaults.auditWidth ?? DEFAULTS.auditWidth)
  const vendorPaneHeight = ref(routeDefaults.vendorPaneHeight ?? DEFAULTS.vendorPaneHeight)
  const taskOpen = ref(routeDefaults.taskOpen ?? DEFAULTS.taskOpen)
  const detailOpen = ref(routeDefaults.detailOpen ?? DEFAULTS.detailOpen)

  onMounted(() => {
    const stored = readState(routeDefaults)
    taskWidth.value = stored.taskWidth
    auditWidth.value = stored.auditWidth
    vendorPaneHeight.value = stored.vendorPaneHeight
    taskOpen.value = stored.taskOpen
    detailOpen.value = stored.detailOpen
  })

  watch(
    [taskWidth, auditWidth, vendorPaneHeight, taskOpen, detailOpen],
    ([taskW, auditW, vendorH, task, detail]) => {
      writeState({
        taskWidth: taskW,
        auditWidth: auditW,
        vendorPaneHeight: vendorH,
        taskOpen: task,
        detailOpen: detail,
      })
    },
  )

  function resizeTask(delta: number) {
    taskWidth.value = clamp(
      taskWidth.value + delta,
      LIMITS.taskWidth.min,
      LIMITS.taskWidth.max,
    )
  }

  function resizeAudit(delta: number) {
    auditWidth.value = clamp(
      auditWidth.value - delta,
      LIMITS.auditWidth.min,
      LIMITS.auditWidth.max,
    )
  }

  function resizeVendorPane(delta: number, containerHeight?: number) {
    const maxFromContainer = containerHeight
      ? containerHeight - VENDOR_PANE_LIMITS.activityMin
      : VENDOR_PANE_LIMITS.max
    vendorPaneHeight.value = clamp(
      vendorPaneHeight.value + delta,
      VENDOR_PANE_LIMITS.min,
      Math.min(VENDOR_PANE_LIMITS.max, maxFromContainer),
    )
  }

  function resetTaskWidth() {
    taskWidth.value = DEFAULTS.taskWidth
  }

  function resetAuditWidth() {
    auditWidth.value = DEFAULTS.auditWidth
  }

  function resetVendorPaneHeight() {
    vendorPaneHeight.value = DEFAULTS.vendorPaneHeight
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
    resetTaskWidth,
    resetAuditWidth,
    resetVendorPaneHeight,
  }
}
