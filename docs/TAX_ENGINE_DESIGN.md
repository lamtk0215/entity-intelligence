# Tax Engine Design

**Status:** Stage 0 Architecture (Stage 3 implementation)

## Layered Separation
1. **Deterministic Calculation Engine:** Pure TypeScript functions for financial aggregation, WHT delta comparison (only when verified rates exist), currency normalization checks, and Pillar Two EUR 750M 2-of-4-year threshold screening.
2. **Jurisdiction Tax Rules Database:** Versioned JSON rules extending existing `data/verified/rules/` and `data/staging/rules/`. Every rule requires `ruleId`, `jurisdiction`, `taxType`, `legalReference`, `sourceUrl`, `effectiveStartDate`, `effectiveEndDate`, `lastReviewedDate`, `confidenceLevel`, `reviewer`, `ruleVersion`.
3. **Evidence & Assumptions Engine:** Tracks supporting documents, missing data flags, and unresolved assumptions.
4. **Professional Review Workflow:** Verification states (`Verified`, `Potentially eligible`, `Not eligible based on verified rule`, `Insufficient information`, `Professional review required`, `Not supported`).
5. **Future AI Research Layer (Stage 6):** Deferred; no external AI APIs in MVP.

## Core Safeguard
If a tax rule is not verified, the UI MUST display: `NOT VERIFIED — PROFESSIONAL RESEARCH REQUIRED`.
No fictional statutory tax rates or fabricated benchmarking comparables are permitted.
