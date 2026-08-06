const STORAGE_KEY = 'trace-debugger-layout'
const LEGACY_KEY = 'trace-panel-collapse'

const DEFAULTS: DebuggerLayoutState = {
  taskWidth: 260,
  auditWidth: 300,
  detailHeight: 280,
  taskOpen: true,
  auditOpen: true,
  detailOpen: true,
  graphOpen: true,
}

const LIMITS = {
  taskWidth: { min: 200, max: 420 },
  auditWidth: { min: 240, max: 480 },
  detailHeight: { min: 160, maxRatio: 0.6 },
} as const

interface DebuggerLayoutState {
  taskWidth: number
  auditWidth: number
  detailHeight: number
  taskOpen: boolean
  auditOpen: boolean
  detailOpen: boolean
  graphOpen: boolean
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
        detailHeight: parsed.detailHeight ?? base.detailHeight,
        taskOpen: parsed.taskOpen ?? base.taskOpen,
        auditOpen: parsed.auditOpen ?? base.auditOpen,
        detailOpen: parsed.detailOpen ?? base.detailOpen,
        graphOpen: parsed.graphOpen ?? base.graphOpen,
      }
    }
  } catch {
    // fall through to legacy migration
  }

  try {
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy) {
      const parsed = JSON.parse(legacy) as { task?: boolean; audit?: boolean }
      return {
        ...base,
        taskOpen: parsed.task ?? base.taskOpen,
        auditOpen: parsed.audit ?? base.auditOpen,
      }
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

/** Persists debugger panel sizes and visibility without adding dependencies. */
export function useDebuggerLayout(
  centerRef?: Ref<HTMLElement | null>,
  options?: { defaults?: Partial<DebuggerLayoutState> },
) {
  const routeDefaults = options?.defaults ?? {}
  const taskWidth = ref(routeDefaults.taskWidth ?? DEFAULTS.taskWidth)
  const auditWidth = ref(routeDefaults.auditWidth ?? DEFAULTS.auditWidth)
  const detailHeight = ref(routeDefaults.detailHeight ?? DEFAULTS.detailHeight)
  const taskOpen = ref(routeDefaults.taskOpen ?? DEFAULTS.taskOpen)
  const auditOpen = ref(routeDefaults.auditOpen ?? DEFAULTS.auditOpen)
  const detailOpen = ref(routeDefaults.detailOpen ?? DEFAULTS.detailOpen)
  const graphOpen = ref(routeDefaults.graphOpen ?? DEFAULTS.graphOpen)

  onMounted(() => {
    const stored = readState(routeDefaults)
    taskWidth.value = stored.taskWidth
    auditWidth.value = stored.auditWidth
    detailHeight.value = stored.detailHeight
    taskOpen.value = stored.taskOpen
    auditOpen.value = stored.auditOpen
    detailOpen.value = stored.detailOpen
    graphOpen.value = stored.graphOpen
  })

  watch(
    [taskWidth, auditWidth, detailHeight, taskOpen, auditOpen, detailOpen, graphOpen],
    ([taskW, auditW, detailH, task, audit, detail, graph]) => {
      writeState({
        taskWidth: taskW,
        auditWidth: auditW,
        detailHeight: detailH,
        taskOpen: task,
        auditOpen: audit,
        detailOpen: detail,
        graphOpen: graph,
      })
    },
  )

  function maxDetailHeight() {
    const height = centerRef?.value?.clientHeight ?? 0
    if (height <= 0) return 480
    return Math.max(LIMITS.detailHeight.min, height * LIMITS.detailHeight.maxRatio)
  }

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

  function resizeDetail(delta: number) {
    detailHeight.value = clamp(
      detailHeight.value - delta,
      LIMITS.detailHeight.min,
      maxDetailHeight(),
    )
  }

  function resetTaskWidth() {
    taskWidth.value = DEFAULTS.taskWidth
  }

  function resetAuditWidth() {
    auditWidth.value = DEFAULTS.auditWidth
  }

  function resetDetailHeight() {
    detailHeight.value = DEFAULTS.detailHeight
  }

  function toggleTask() {
    taskOpen.value = !taskOpen.value
  }

  function toggleAudit() {
    auditOpen.value = !auditOpen.value
  }

  function toggleDetail() {
    detailOpen.value = !detailOpen.value
  }

  function toggleGraph() {
    graphOpen.value = !graphOpen.value
  }

  const COLLAPSED_RAIL = 32

  const taskColumnStyle = computed(() =>
    taskOpen.value ? { width: `${taskWidth.value}px` } : { width: `${COLLAPSED_RAIL}px` },
  )

  const auditColumnStyle = computed(() =>
    auditOpen.value ? { width: `${auditWidth.value}px` } : { width: `${COLLAPSED_RAIL}px` },
  )

  const detailColumnStyle = computed(() =>
    detailOpen.value ? { height: `${detailHeight.value}px` } : { height: `${COLLAPSED_RAIL}px` },
  )

  return {
    taskWidth,
    auditWidth,
    detailHeight,
    taskOpen,
    auditOpen,
    detailOpen,
    graphOpen,
    taskColumnStyle,
    auditColumnStyle,
    detailColumnStyle,
    toggleTask,
    toggleAudit,
    toggleDetail,
    toggleGraph,
    resizeTask,
    resizeAudit,
    resizeDetail,
    resetTaskWidth,
    resetAuditWidth,
    resetDetailHeight,
  }
}

/** @deprecated Use useDebuggerLayout */
export function usePanelCollapse() {
  const layout = useDebuggerLayout()
  const gridClass = computed(() => {
    const parts = ['grid-cols-1']
    if (layout.taskOpen.value && layout.auditOpen.value) parts.push('lg:grid-cols-[260px_1fr_300px]')
    else if (layout.taskOpen.value) parts.push('lg:grid-cols-[260px_1fr]')
    else if (layout.auditOpen.value) parts.push('lg:grid-cols-[1fr_300px]')
    else parts.push('lg:grid-cols-[1fr]')
    return parts.join(' ')
  })
  return {
    taskOpen: layout.taskOpen,
    auditOpen: layout.auditOpen,
    toggleTask: layout.toggleTask,
    toggleAudit: layout.toggleAudit,
    gridClass,
  }
}
