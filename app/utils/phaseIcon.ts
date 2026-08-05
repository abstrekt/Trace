import type { EventPhase } from '~~/shared/types/events'

/** One fixed icon per PDAO phase — legible independent of status color. */
export const PHASE_ICON: Record<EventPhase, string> = {
  perceive: 'i-lucide-eye',
  decide: 'i-lucide-git-fork',
  act: 'i-lucide-zap',
  observe: 'i-lucide-search',
}
