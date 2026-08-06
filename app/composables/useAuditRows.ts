import type { MaybeRefOrGetter } from 'vue'
import type { vendorProgress } from '~~/shared/utils/session'
import { vendorById } from '~~/fixtures/vendors'

/**
 * The homepage's audit table: one row per vendor in the current run, plus
 * every filter dimension those rows can be narrowed by.
 *
 * Rows join two sources that are deliberately kept apart elsewhere — the
 * event log (status, decision) and the vendor registry fixture (name, tier,
 * scopes). Neither knows about the other, so the join lives here rather than
 * inside a page.
 *
 * Sorting is **not** here on purpose. Which column a table is sorted by is a
 * property of that table's presentation, not of the data, so it stays local
 * to the component that renders the header row.
 *
 * ---------------------------------------------------------------------------
 * Type ladder (the whole app, not just this file)
 * ---------------------------------------------------------------------------
 * `text-xs`   badge labels, uppercase column headers, metadata chips — never
 *             a full sentence
 * `text-sm`   default body: table cells, list rows, panel prose
 * `text-base` card / panel headings
 * `text-lg`   detail-card vendor name
 * `text-2xl`  the page title "Trace"
 *
 * Banned: `text-[10px]`, `text-[11px]` — promote to `text-xs`. An arbitrary
 * size is a rung nobody else knows about, and the ladder only works if every
 * surface reads from the same one.
 */

type VendorProgress = ReturnType<typeof vendorProgress>[number]

export interface VendorRow {
  vendorId: string
  name: string
  tier: string
  accessScope: string[]
  status: 'blocked' | 'done' | 'running'
  recommendation?: string
  reasoning?: string
  decidedAt?: string | Date
  /** The `decide` event this row summarises — the handle anything that needs
   *  to address the decision itself (challenge, deep link) hangs off. */
  decisionEventId?: string
}

/**
 * Every dimension the table can be narrowed by. Declared in full up front:
 * a filter UI can choose not to expose a dimension, but it can't invent one,
 * because `filteredRows` is the only place filtering actually happens.
 *
 * An **empty array means "no filter"** for that dimension, not "match
 * nothing" — the natural reading of an untouched multi-select.
 */
export interface VendorFilters {
  vendorIds: string[]
  statuses: VendorRow['status'][]
  tiers: string[]
  scopes: string[]
  timeframe: 'all' | '7d' | '30d' | '90d'
}

/** One selectable filter value with the number of rows behind it. */
export interface FilterFacet<T = string> {
  value: T
  label: string
  count: number
}

export interface FilterFacets {
  vendors: FilterFacet[]
  tiers: FilterFacet[]
  scopes: FilterFacet[]
  statuses: FilterFacet<VendorRow['status']>[]
}

const DAY_MS = 86_400_000

const TIMEFRAME_DAYS: Record<Exclude<VendorFilters['timeframe'], 'all'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
}

function emptyFilters(): VendorFilters {
  return { vendorIds: [], statuses: [], tiers: [], scopes: [], timeframe: 'all' }
}

/**
 * `'all'` short-circuits *before* `Date.now()` is read. That ordering is the
 * point: the default is `'all'`, so no wall-clock value participates in the
 * server-rendered output, and the markup the client hydrates against can't
 * disagree with it because a few milliseconds elapsed in between.
 */
function withinTimeframe(row: VendorRow, timeframe: VendorFilters['timeframe']): boolean {
  if (timeframe === 'all') return true
  if (!row.decidedAt) return false
  return Date.now() - new Date(row.decidedAt).getTime() <= TIMEFRAME_DAYS[timeframe] * DAY_MS
}

/** Counts occurrences in source order, so facets don't shuffle between runs. */
function tally(values: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return counts
}

export function useAuditRows(vendors: MaybeRefOrGetter<VendorProgress[]>) {
  const { nodeTone } = useStatusTone()

  const rows = computed<VendorRow[]>(() =>
    toValue(vendors).map((v) => {
      const identity = vendorById(v.vendorId)
      const output = v.decision?.output as
        | { recommendation?: string; reasoning?: string }
        | undefined
      return {
        vendorId: v.vendorId,
        name: identity?.name ?? v.vendorId,
        tier: identity?.tier ?? '—',
        accessScope: identity?.accessScope ?? [],
        status: v.status,
        recommendation: output?.recommendation,
        reasoning: output?.reasoning,
        decidedAt: v.decision?.createdAt,
        decisionEventId: v.decision?.id,
      }
    }),
  )

  const filters = ref<VendorFilters>(emptyFilters())

  const filteredRows = computed(() => {
    const f = filters.value
    return rows.value.filter((row) => {
      if (f.vendorIds.length && !f.vendorIds.includes(row.vendorId)) return false
      if (f.statuses.length && !f.statuses.includes(row.status)) return false
      if (f.tiers.length && !f.tiers.includes(row.tier)) return false
      if (f.scopes.length && !row.accessScope.some((s) => f.scopes.includes(s))) return false
      return withinTimeframe(row, f.timeframe)
    })
  })

  /**
   * Counted over the *unfiltered* rows: a facet whose count changes as you
   * select it can't tell you what selecting it would do. Labels come from the
   * same helpers the table renders with, so a filter chip and the row it
   * matches can never word the same value differently.
   */
  const facets = computed<FilterFacets>(() => {
    const list = rows.value
    const tiers = tally(list.map((r) => r.tier))
    const scopes = tally(list.flatMap((r) => r.accessScope))
    const statuses = tally(list.map((r) => r.status))

    return {
      vendors: list.map((r) => ({ value: r.vendorId, label: r.name, count: 1 })),
      tiers: [...tiers].map(([value, count]) => ({ value, label: tierLabel(value), count })),
      scopes: [...scopes].map(([value, count]) => ({ value, label: scopeLabel(value), count })),
      statuses: [...statuses].map(([value, count]) => ({
        value: value as VendorRow['status'],
        label: nodeTone(value as VendorRow['status']).label,
        count,
      })),
    }
  })

  /** Selections applied, not dimensions touched — this is a badge number. */
  const activeFilterCount = computed(() => {
    const f = filters.value
    return (
      f.vendorIds.length +
      f.statuses.length +
      f.tiers.length +
      f.scopes.length +
      (f.timeframe === 'all' ? 0 : 1)
    )
  })

  function resetFilters() {
    filters.value = emptyFilters()
  }

  // Deliberately off `rows`, not `filteredRows`: the summary card states what
  // the run contains, and a total that moves when you filter isn't a total.
  const attentionCount = computed(() => rows.value.filter((r) => r.status === 'blocked').length)
  const lastRunAt = computed(() => rows.value[0]?.decidedAt)

  return {
    rows,
    filters,
    filteredRows,
    facets,
    activeFilterCount,
    resetFilters,
    attentionCount,
    lastRunAt,
  }
}
