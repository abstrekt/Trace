import type { MaybeRefOrGetter } from "vue";
import type { vendorProgress } from "~~/shared/utils/session";
import { vendorById } from "~~/fixtures/vendors";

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
 * `text-xs`      badge labels, table column headers, metadata chips, and the
 *                worklist table's whole body — dense enough that a status
 *                label fits its column on one line
 * `text-control` controls only — menu rows, filter chips, segmented tabs.
 *                13.5px, defined in `main.css`; it is not a prose size
 * `text-sm`      default body: list rows, panel prose
 * `text-base`    card / panel headings, and the "Trace" wordmark —
 *                deliberately not the largest thing on screen. The header's
 *                subject is the run's state, not the product's name.
 * `text-lg`      detail-card vendor name — the top of the ladder
 *
 * Banned: any arbitrary `text-[Npx]`. A size with no name is a rung nobody
 * else knows about, and the ladder only works if every surface reads from the
 * same one. If a genuinely new size is needed, give it a `--text-*` token in
 * `main.css` and a line here — that is where `text-control` came from.
 */

type VendorProgress = ReturnType<typeof vendorProgress>[number];

export interface VendorRow {
  vendorId: string;
  name: string;
  tier: string;
  accessScope: string[];
  status: "blocked" | "done" | "running";
  recommendation?: string;
  reasoning?: string;
  /** How sure the agent was. This is what the review gate keys on, so it's
   *  the one number that explains why a row is gated — see `REVIEW_THRESHOLD`. */
  confidence?: number;
  /** Not a table column: every decision in a run shares a day, so the column
   *  read identically fifteen times. Kept for the detail card's "Decided …". */
  decidedAt?: string | Date;
  /** The `decide` event this row summarises — the handle anything that needs
   *  to address the decision itself (challenge, deep link) hangs off. */
  decisionEventId?: string;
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
  /** Free-text match on vendor name. Replaces the per-vendor checkbox list:
   *  fifteen checkboxes is a taller control than the table it narrows. */
  query: string;
  statuses: VendorRow["status"][];
  tiers: string[];
  scopes: string[];
}

/** One selectable filter value with the number of rows behind it. */
export interface FilterFacet<T = string> {
  value: T;
  label: string;
  count: number;
}

export interface FilterFacets {
  tiers: FilterFacet[];
  scopes: FilterFacet[];
  statuses: FilterFacet<VendorRow["status"]>[];
}

function emptyFilters(): VendorFilters {
  return { query: "", statuses: [], tiers: [], scopes: [] };
}

/**
 * Rank for the default ordering: whoever needs a human comes first.
 *
 * The gated vendors sit at scattered positions in `fixtures/vendors.ts`, so
 * fixture order buries some of them below the fold. Ordering by attention
 * makes "these are waiting on you" a property of the table rather than an
 * accident of how the fixture was authored.
 */
export const STATUS_RANK: Record<VendorRow["status"], number> = {
  blocked: 0,
  running: 1,
  done: 2,
};

/** Counts occurrences in source order, so facets don't shuffle between runs. */
function tally(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

export function useAuditRows(vendors: MaybeRefOrGetter<VendorProgress[]>) {
  const { rowTone } = useStatusTone();

  const rows = computed<VendorRow[]>(() =>
    toValue(vendors).map((v) => {
      const identity = vendorById(v.vendorId);
      const output = v.decision?.output as
        | { recommendation?: string; reasoning?: string; confidence?: number }
        | undefined;
      return {
        vendorId: v.vendorId,
        name: identity?.name ?? v.vendorId,
        tier: identity?.tier ?? "—",
        accessScope: identity?.accessScope ?? [],
        status: v.status,
        recommendation: output?.recommendation,
        reasoning: output?.reasoning,
        confidence: output?.confidence,
        decidedAt: v.decision?.createdAt,
        decisionEventId: v.decision?.id,
      };
    }),
  );

  const filters = ref<VendorFilters>(emptyFilters());

  const filteredRows = computed(() => {
    const f = filters.value;
    const query = f.query.trim().toLowerCase();
    return rows.value.filter((row) => {
      if (query && !row.name.toLowerCase().includes(query)) return false;
      if (f.statuses.length && !f.statuses.includes(row.status)) return false;
      if (f.tiers.length && !f.tiers.includes(row.tier)) return false;
      if (f.scopes.length && !row.accessScope.some((s) => f.scopes.includes(s)))
        return false;
      return true;
    });
  });

  /**
   * Counted over the *unfiltered* rows: a facet whose count changes as you
   * select it can't tell you what selecting it would do. Labels come from the
   * same helpers the table renders with, so a filter chip and the row it
   * matches can never word the same value differently.
   */
  const facets = computed<FilterFacets>(() => {
    const list = rows.value;
    const tiers = tally(list.map((r) => r.tier));
    const scopes = tally(list.flatMap((r) => r.accessScope));
    const statuses = tally(list.map((r) => r.status));

    return {
      tiers: [...tiers].map(([value, count]) => ({
        value,
        label: tierLabel(value),
        count,
      })),
      scopes: [...scopes].map(([value, count]) => ({
        value,
        label: scopeLabel(value),
        count,
      })),
      statuses: [...statuses].map(([value, count]) => ({
        value: value as VendorRow["status"],
        label: rowTone(value as VendorRow["status"]).label,
        count,
      })),
    };
  });

  /** Selections applied, not dimensions touched — this is a badge number. */
  const activeFilterCount = computed(() => {
    const f = filters.value;
    return (
      (f.query.trim() ? 1 : 0) +
      f.statuses.length +
      f.tiers.length +
      f.scopes.length
    );
  });

  function resetFilters() {
    filters.value = emptyFilters();
  }

  /**
   * Everyone waiting on a human, in the order the table shows them.
   *
   * Derived from row status — the event log — not from `BLOCKED_VENDOR_IDS`.
   * The fixture constant states intent so the fixture test can assert the two
   * agree; a component reading it directly would go on claiming a vendor is
   * gated after an operator has cleared it.
   */
  const attentionQueue = computed(() =>
    rows.value.filter((r) => r.status === "blocked"),
  );

  // Deliberately off `rows`, not `filteredRows`: the summary card states what
  // the run contains, and a total that moves when you filter isn't a total.
  const attentionCount = computed(() => attentionQueue.value.length);

  /**
   * How many the agent got all the way through on its own.
   *
   * Stated rather than left to be subtracted: "15 vendors" beside "3 need
   * attention" describes a paused run, while "12 of 15 decided" describes one
   * that mostly worked and escalated the rest — which is what actually
   * happened, and the more useful thing to lead a header with.
   */
  const decidedCount = computed(
    () => rows.value.filter((r) => r.status === "done").length,
  );

  /** The most recent decision in the run — not `rows[0]`'s, which is just
   *  whichever vendor the fixture happens to list first. */
  const lastRunAt = computed(() => {
    let latest: Date | undefined;
    for (const row of rows.value) {
      if (!row.decidedAt) continue;
      const at = new Date(row.decidedAt);
      if (Number.isNaN(at.getTime())) continue;
      if (!latest || at > latest) latest = at;
    }
    return latest;
  });

  return {
    rows,
    filters,
    filteredRows,
    facets,
    activeFilterCount,
    resetFilters,
    attentionQueue,
    attentionCount,
    decidedCount,
    lastRunAt,
  };
}
