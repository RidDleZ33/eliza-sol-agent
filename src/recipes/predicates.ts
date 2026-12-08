// Generic gate predicate engine (Phase 37A-2).
// One implementation shared by the live evaluator (RecipesEvaluator) and
// replay (tape/backtest.ts) — parity by construction, not by duplicated logic.
//
// Semantics (locked in STATUS.md 37a-1 decision table):
//   - value present  -> compare; fail closed with reason `field:value`
//   - value ABSENT on a TAPE_ONLY field (nuke_ratio, vol_1h) -> skip the
//     predicate once and log `gate_unavailable:<field>` (absent = not checked)
//   - value ABSENT on any other field -> fail closed (`field:undefined`),
//     matching existing gate semantics
//   - unknown field  -> fail closed (`field:unknown`); the compiler no longer
//     silently drops gates
//
// Dependency-free: callers inject a `log` callback so neither this module nor
// backtest pulls the desk logger stack into the tape toolchain.

export interface GatePredicate {
  field: string;
  op: string;
  value?: number | string | boolean;
}

// Canonical gate-field -> CandidateFacts key map. Gates are authored in the
// editor under gate-field names; facts carry typed keys. Identity for all
// fields today; the map is the seam that keeps the engine generic.
export const GATE_FACT_KEYS: Record<string, string> = {
  liq_usd: "liq_usd",
  holders: "holders",
  top10: "top10_rate",
  creator_close: "creator_status",
  pool_age_sec: "pool_age_sec",
  nuke_ratio: "nuke_ratio",
  vol_1h: "vol_1h",
};

// Gates whose data is not reliably present in the live payload at gate time.
// Live: absent -> log once + skip (backtest still enforces them).
// Do NOT add pool_age_sec: it is WIRE-LIVE per the 37a-1 table.
export const TAPE_ONLY_FIELDS: ReadonlySet<string> = new Set(["nuke_ratio", "vol_1h"]);

// (field, op) pairs still owned by FilterConfig on the live path. Callers
// pass these as `skip` so the legacy filter block and the generic loop never
// double-fire. Pair-granular on purpose: an unhandled op on a legacy field
// (e.g. `liq_usd eq`) must NOT be silently dropped — it falls to the
// predicate engine. Keys are `field:op`.
export const LEGACY_HANDLED: ReadonlySet<string> = new Set([
  "liq_usd:gte",
  "liq_usd:lte",
  "holders:gte",
  "top10:present",
  "creator_close:present",
]);

// Compile gate entries (schema shape) into predicates. Pure data transform;
// lives here so compile.ts and the db recompile-fallback share one path.
export function predicatesFromGates(
  gates: { field: string; op: string; value?: number | string | boolean }[]
): GatePredicate[] {
  return (gates ?? []).map((g) => {
    const p: GatePredicate = { field: g.field, op: g.op };
    if (g.value !== undefined) p.value = g.value;
    return p;
  });
}

export interface GateFacts {
  [field: string]: number | string | boolean | null | undefined;
}

export type GateLog = (msg: string, meta?: Record<string, unknown>) => void;

export interface PredicateOutcome {
  pass: boolean;
  reasons: string[];
}

function hasValue(v: unknown): boolean {
  return v !== undefined && v !== null;
}

function asNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

// Derive pool_age_sec from pool_created_at_ms at evaluation time when the
// direct field is absent. Keeps live semantics "age measured at the moment
// of decision" and lets backtest supply either form.
function resolveField(facts: GateFacts, factKey: string): unknown {
  const direct = facts[factKey];
  if (hasValue(direct)) return direct;
  if (factKey === "pool_age_sec") {
    const created = asNumber(facts["pool_created_at_ms"]);
    if (created !== null) return (Date.now() - created) / 1000;
  }
  return undefined;
}

export function evalGatePredicates(
  facts: GateFacts,
  predicates: GatePredicate[],
  opts: { skip?: Set<string>; log?: GateLog } = {}
): PredicateOutcome {
  const { skip, log } = opts;
  const reasons: string[] = [];

  for (const p of predicates) {
    if (skip?.has(`${p.field}:${p.op}`)) continue;

    const factKey = GATE_FACT_KEYS[p.field];
    if (factKey === undefined) {
      // Unknown field: fail closed with reason (compiler contract: no silent drops).
      reasons.push(`${p.field}:unknown`);
      return { pass: false, reasons };
    }

    const v = resolveField(facts, factKey);

    if (!hasValue(v)) {
      if (TAPE_ONLY_FIELDS.has(p.field)) {
        // Locked TAPE-ONLY-GATE semantics: absent live value is not checked.
        log?.(`gate_unavailable:${p.field}`, { field: p.field });
        continue;
      }
      reasons.push(`${p.field}:undefined`);
      return { pass: false, reasons };
    }

    switch (p.op) {
      case "gte":
      case "lte": {
        const n = asNumber(v);
        const t = asNumber(p.value);
        if (n === null || t === null) {
          reasons.push(`${p.field}:${String(v)}`);
          return { pass: false, reasons };
        }
        if (p.op === "gte" ? n < t : n > t) {
          reasons.push(`${p.field}:${String(n)}`);
          return { pass: false, reasons };
        }
        break;
      }
      case "eq": {
        // eslint-disable-next-line eqeqeq
        if (v != p.value) {
          reasons.push(`${p.field}:${String(v)}`);
          return { pass: false, reasons };
        }
        break;
      }
      case "present":
        // value already resolved as present above
        break;
      case "absent": {
        reasons.push(`${p.field}:present`);
        return { pass: false, reasons };
      }
      default:
        reasons.push(`${p.field}:unknown_op:${p.op}`);
        return { pass: false, reasons };
    }
  }

  return { pass: reasons.length === 0, reasons };
}

// Build backtest gate facts from tape rows (entry tick + migration clock).
// Field names follow GATE field names so the SAME predicate list applies
// live and in replay. Null columns arrive as absent (-> skip semantics).
export function buildBacktestGateFacts(input: {
  entryObservedAtMs: number;
  clockMs: number;
  tickPairCreatedAtMs?: number | null;
  liqUsd?: number | null;
  vol1hUsd?: number | null;
  nukeRatio?: number | null;
}): GateFacts {
  const facts: GateFacts = {};

  const liq = asNumber(input.liqUsd);
  if (liq !== null) facts.liq_usd = liq;

  const vol = asNumber(input.vol1hUsd);
  if (vol !== null) facts.vol_1h = vol;

  const nuke = asNumber(input.nukeRatio);
  if (nuke !== null) facts.nuke_ratio = nuke;

  // 37a-1 parity: age measured at the gate moment (clock + delay = entry).
  const poolCreated =
    asNumber(input.tickPairCreatedAtMs) ?? asNumber(input.clockMs);
  if (poolCreated !== null) {
    facts.pool_age_sec = (input.entryObservedAtMs - poolCreated) / 1000;
  }

  return facts;
}
