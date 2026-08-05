const STORAGE_KEY = 'trace-panel-collapse'

interface PanelCollapseState {
  task: boolean
  audit: boolean
}

function readState(): PanelCollapseState {
  if (!import.meta.client) return { task: true, audit: true }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { task: true, audit: true }
    const parsed = JSON.parse(raw) as Partial<PanelCollapseState>
    return {
      task: parsed.task ?? true,
      audit: parsed.audit ?? true,
    }
  } catch {
    return { task: true, audit: true }
  }
}

function writeState(state: PanelCollapseState) {
  if (!import.meta.client) return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

/** Persists left/right panel visibility without adding @vueuse/core. */
export function usePanelCollapse() {
  const taskOpen = ref(true)
  const auditOpen = ref(true)

  onMounted(() => {
    const stored = readState()
    taskOpen.value = stored.task
    auditOpen.value = stored.audit
  })

  watch([taskOpen, auditOpen], ([task, audit]) => {
    writeState({ task, audit })
  })

  function toggleTask() {
    taskOpen.value = !taskOpen.value
  }

  function toggleAudit() {
    auditOpen.value = !auditOpen.value
  }

  const gridClass = computed(() => {
    const parts = ['grid-cols-1']
    if (taskOpen.value && auditOpen.value) parts.push('lg:grid-cols-[260px_1fr_300px]')
    else if (taskOpen.value) parts.push('lg:grid-cols-[260px_1fr]')
    else if (auditOpen.value) parts.push('lg:grid-cols-[1fr_300px]')
    else parts.push('lg:grid-cols-[1fr]')
    return parts.join(' ')
  })

  return { taskOpen, auditOpen, toggleTask, toggleAudit, gridClass }
}
