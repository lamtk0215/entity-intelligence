# Database Schema — IndexedDB (`ers-local-db`, v1)

**Status:** Stage 0 Design (not yet implemented)  
**Engine:** IndexedDB (browser-local, persistent across refreshes, isolated per origin).

---

## Object Stores

| Store | Key Path | Indexes | Purpose |
| :--- | :--- | :--- | :--- |
| `groups` | `id` | `isDemo`, `updatedAt` | Top-level corporate group metadata (isolates user groups from `GLOBAL HORIZON GROUP` demo). |
| `scenarios` | `id` | `groupId`, `isBaseline`, `updatedAt` | Immutable baseline (`Existing Structure`) and forked scenario versions (`Scenario A/B/C`). |
| `entities` | `id` | `groupId`, `scenarioId`, `jurisdiction`, `classification`, `status` | Legal entity master + operational/substance attributes per scenario. |
| `relationships` | `id` | `groupId`, `scenarioId`, `sourceEntityId`, `targetEntityId`, `type`, `financialYear` | Separate graph edges (Ownership, Trade, Services, Royalty/IP, Dividend, Loan, Guarantee, Other). |
| `taxRules` | `id` | `jurisdiction`, `taxType`, `verificationStatus` | Versioned jurisdiction rules with legal reference, source URL, effective dates, and confidence level. |
| `assessments` | `id` | `groupId`, `scenarioId`, `entityId`, `category` | WHT/treaty, substance, PE, IP/DEMPE, TP, FSIE, Pillar Two screening records. |
| `rationalization` | `id` | `groupId`, `scenarioId`, `entityId` | Inefficiency & feasibility scores, weights snapshot, rationale, recommendations, exit tax checklist items. |
| `actions` | `id` | `groupId`, `scenarioId`, `entityId`, `status` | Implementation planner tasks, dependencies, due dates, approvals, and evidence links. |
| `evidence` | `id` | `groupId`, `linkedObjectId`, `verificationState` | Document references, page/location pointers, and human verification states. |
| `auditLog` | `id` | `groupId`, `scenarioId`, `timestamp` | Append-only log of user actions, previous/new values, and affected calculations/scenarios. |
| `layouts` | `scenarioId` | — | Saved React Flow node positions, zoom/pan viewport, and collapsed branch IDs. |

## Key Data Integrity Rules

1. One pair of entities `(sourceEntityId, targetEntityId)` may have **multiple relationships** of different types or financial years; adding a Trade edge never overwrites an Ownership edge.
2. Every financial figure carries `{ amount, currency, financialYear }`.
3. `isDemo: true` records are strictly tagged and never merged into user-created groups.
4. JSON Backup exports the entire database with `{ schemaVersion, exportedAt, appVersion, stores }` and validates via Zod before Restore.
