const STORAGE_KEY = 'trace-debugger-layout'
const LEGACY_KEY = 'trace-panel-collapse'

const DEFAULTS: DebuggerLayoutState = {
  taskWidth: 260,
  auditWidth: 300,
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
 * Two side panels: their widths, and whether they're open.
 *
 * Deliberately smaller than it was. This carried a `detailHeight` for a
 * bottom-docked detail pane, a `graphOpen` for a collapsible centre column, an
 * `auditOpen` for a fourth column, three `*ColumnStyle` computeds, four
 * toggles and a deprecated `usePanelCollapse` — every one orphaned as those
 * layouts were replaced, and none with a call site left. Persisted state that
 * nothing reads is worse than none: it writes a shape the next reader has to
 * reason about before finding out it means nothing.
 */
export function useDebuggerLayout(options?: { defaults?: Partial<DebuggerLayoutState> }) {
  const routeDefaults = options?.defaults ?? {}
  const taskWidth = ref(routeDefaults.taskWidth ?? DEFAULTS.taskWidth)
  const auditWidth = ref(routeDefaults.auditWidth ?? DEFAULTS.auditWidth)
  const taskOpen = ref(routeDefaults.taskOpen ?? DEFAULTS.taskOpen)
  const detailOpen = ref(routeDefaults.detailOpen ?? DEFAULTS.detailOpen)

  onMounted(() => {
    const stored = readState(routeDefaults)
    taskWidth.value = stored.taskWidth
    auditWidth.value = stored.auditWidth
    taskOpen.value = stored.taskOpen
    detailOpen.value = stored.detailOpen
  })

  watch(
    [taskWidth, auditWidth, taskOpen, detailOpen],
    ([taskW, auditW, task, detail]) => {
      writeState({
        taskWidth: taskW,
        auditWidth: auditW,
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

  function resetTaskWidth() {
    taskWidth.value = DEFAULTS.taskWidth
  }

  function resetAuditWidth() {
    auditWidth.value = DEFAULTS.auditWidth
  }

  return {
    taskWidth,
    auditWidth,
    taskOpen,
    detailOpen,
    resizeTask,
    resizeAudit,
    resetTaskWidth,
    resetAuditWidth,
  }
}
