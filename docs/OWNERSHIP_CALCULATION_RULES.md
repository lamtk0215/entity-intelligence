# Ownership Calculation Rules

**Status:** Stage 0 Specification (to be implemented & unit-tested in Stage 1)

---

## 1. Core Distinctions

The engine MUST keep these four concepts separate:
1. **Legal Ownership (`ownershipPct`):** Direct registered shareholding percentage on an ownership edge.
2. **Voting Control (`votingPct`):** Direct voting rights percentage (may differ by share class).
3. **Indirect Economic Interest:** Sum of products along all **simple (acyclic)** directed ownership paths from ancestor `A` to target `C`.
4. **Beneficial Ownership:** Legal/factual determination requiring human review; never auto-inferred from shareholding alone.

## 2. Deterministic Algorithm

Given directed ownership edges `E` for a specific `(scenarioId, financialYear / effectiveDate)`:

- **Multi-path aggregation:** For ancestor `A` and descendant `C`, enumerate all simple paths `P = (e_1, e_2, ..., e_k)` using DFS with a path-local `visited` set (preventing infinite loops).
  - Path contribution: `Π (e_i.ownershipPct / 100)`
  - Total effective economic interest: `Σ contribution(P)` (clamped/flagged if `> 100%`, indicating conflicting input data).
- **Non-double-counting:** Because each edge is traversed only inside simple paths and summed once per distinct path, overlapping indirect chains (e.g., `A -> B -> D` and `A -> C -> D`) are accurately summed without double-counting shared prefixes.
- **Circular ownership & cross-shareholding detection:** Maintain DFS recursion stack. Any back-edge `u -> v` where `v` is in the active stack records a `CIRCULAR_OWNERSHIP` cycle warning with the exact node sequence for specialist review.
- **Non-controlling interest (NCI):** `100% - aggregateDirectIncomingOwnership` (flagged if incoming sum `!= 100%` or exceeds `100%`).
- **Traceability:** Every computed effective percentage returns `{ fromEntityId, toEntityId, effectivePct, paths: [{ nodeIds, edgeIds, pathPct }], warnings }`.

## 3. Required Vitest Cases (Stage 1)

- 100% direct ownership
- Multi-layer chain (`80% × 60% = 48%`)
- Multiple parallel paths (diamond graph)
- Minority interest & differing voting vs. economic percentages
- Cross-shareholding (`A -> B` and `B -> A`)
- Circular 3-node cycle (`A -> B -> C -> A`)
- Over-100% incoming ownership conflict warning
- Date-filtered ownership changes over time
