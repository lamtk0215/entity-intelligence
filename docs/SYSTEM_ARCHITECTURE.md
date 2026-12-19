# System Architecture — Entity Rationalization Studio

**Status:** Stage 0 Proposed Architecture

---

## 1. Existing Repository Baseline

- **Root package (`package.json`):** TypeScript 5.7, Zod 3.23, Vitest 2.1, `tsx`. Contains:
  - `engine/` — deterministic deadline calculator, status evaluator, types + Vitest tests.
  - `validation/` — Zod schemas, validation gates, corporate tax scenario tests.
  - `data/` — verified & staged JSON rules and sources for `hk`, `ae`, `au`, `uk`.
  - `scripts/build-bundle.ts` — compiles verified/staged data into frontend public bundle.
- **Frontend (`frontend/package.json`):** React 18.3, Vite 6.0 (`base: './'` for GitHub Pages), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`.
- **CI/CD:** `.github/workflows/ci-validate.yml` and `.github/workflows/deploy-pages.yml` (Node 22, root `typecheck + test + validate:gates + build:bundle`, frontend `npm ci && npm run build`, deploys `frontend/dist` to GitHub Pages).

## 2. Proposed Architecture (Local-First Modular Monolith)

```text
frontend/src/
  studio/                       # Entity Rationalization Studio (new)
    db/                         # IndexedDB wrapper (idb), schema migrations, backup/restore
    engine/                     # Deterministic ownership graph, financial modeling, scoring
    types/                      # Normalized TypeScript interfaces & Zod schemas
    state/                      # React state/context for active group, scenario, undo/redo
    components/
      layout/                   # Desktop sidebar/canvas/inspector, tablet & mobile nav
      overview/                 # Group Overview dashboard
      structure/                # React Flow (@xyflow/react) interactive canvas
      entities/                 # Entity Intelligence CRUD & table
      relationships/            # Relationship Manager & inspector
      import/                   # Stage 2 import & human verification pipeline
      tax/                      # Stage 3 tax intelligence views
      rationalization/          # Stage 4 scoring, redundancy & exit checklists
      scenarios/                # Stage 4 side-by-side scenario studio
      implementation/           # Stage 5 action tracker
      reports/                  # XLSX (SheetJS/exceljs) & PDF (jsPDF) exporters
      settings/                 # JSON backup/restore, demo loader, data deletion
    data/
      demoGlobalHorizon.ts      # Isolated fictional GLOBAL HORIZON GROUP dataset
  components/                   # Existing ATLAS views (preserved)
  data/                         # Existing ATLAS data models (preserved)
```

## 3. Dependency Additions (Planned per Stage)

- **Stage 1 (Core MVP):** `@xyflow/react` (interactive diagrams), `idb` (typed IndexedDB), `xlsx` or `exceljs` (client-side Excel export), `jspdf` + `jspdf-autotable` (client-side PDF export), `vite-plugin-pwa` (PWA manifest/service worker).
- **Stage 2 (Import):** `pdfjs-dist` (local PDF text extraction), `tesseract.js` (optional lazy-loaded local OCR).

## 4. Extensibility for Future Enterprise Backend

All persistence passes through a repository interface (`StudioStorageAdapter`) currently backed by IndexedDB. A future SaaS phase can swap in a REST/GraphQL backend adapter without rewriting UI or calculation engines.
