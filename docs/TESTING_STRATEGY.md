# Testing Strategy

**Status:** Stage 0 Plan (Vitest already configured at root)

## Test Suites
1. **Existing ATLAS Tests:** `engine/deadline-calculator.test.ts`, `engine/status-evaluator.test.ts`, `validation/scenarios/corporate-tax-scenarios.test.ts`, `validation/gates.ts`.
2. **Ownership Calculation Tests (Stage 1):** 100% direct, multi-layer (`80% × 60% = 48%`), parallel diamond paths, minority interests, voting vs. economic divergence, cross-shareholding, circular cycles, date-effective filtering, `>100%` conflict warnings.
3. **Financial & Scenario Tests (Stage 4):** Multi-currency guards (block consolidated total if FX missing), zero revenue, negative expenses, recurring vs. one-off savings, payback calculation guards, baseline immutability check.
4. **Tax Intelligence Tests (Stage 3):** Domestic vs. treaty WHT status gating, missing treaty/expired rule, unverified rule banner enforcement, FSIE/Pillar Two missing-data flags.
5. **Import & Backup Validation Tests (Stage 1–2):** Zod rejection of malformed JSON backups, duplicate entity & invalid edge detection.

## CI Execution
`npm run typecheck && npm test && npm run validate:gates && npm run build:bundle` (root) + `npm run build` (`frontend/`).
