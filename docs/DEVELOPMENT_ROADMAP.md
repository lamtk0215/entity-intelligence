# Development Roadmap

**Process per stage:** `PLAN -> IMPLEMENT -> TEST -> VALIDATE -> DOCUMENT -> COMMIT`

- **Stage 0 — Repository Audit & Architecture (Current):** Completed audit of existing `atlas-tax-intelligence` repo, defined IndexedDB schema & ownership rules, created `/docs` structure.
- **Stage 1 — Core MVP:** App shell (desktop/tablet/mobile), Overview dashboard, Entity CRUD, Relationship Manager, `@xyflow/react` Group Structure Studio (3 visual modes, drag-to-link & tap-to-connect, undo/redo), deterministic Ownership Calculation Engine + Vitest suite, IndexedDB persistence, `GLOBAL HORIZON GROUP` fictional demo loader, JSON backup/restore, multi-sheet XLSX export, basic PDF export, PWA manifest.
- **Stage 2 — Structure Import:** File upload, XLSX/CSV/JSON parsing, PDF text extraction (`pdfjs-dist`), local image OCR (`tesseract.js` lazy-loaded), human verification UI, validation summary, chart reconstruction.
- **Stage 3 — Tax Intelligence:** Jurisdiction data model & rule versioning, payment-level WHT & treaty analyzer, substance assessment, PE questionnaire, IP/DEMPE assessment, HK FSIE framework, Pillar Two threshold screener, Risk Register, evidence tracking.
- **Stage 4 — Rationalization & Scenarios:** Dormant/redundancy triggers, transparent dual scoring (inefficiency & feasibility), customizable weights, Before/After scenario studio (isolated snapshots), financial modeling with FX guards, exit tax checklists.
- **Stage 5 — Professional Deliverables:** Full 16-sheet Excel working papers, 13-section executive PDF report, Implementation Planner, audit log UI.
- **Stage 6 — Enterprise Future:** New Entity Setup Advisor, advanced treaty/MLI & PRC Circular 7, full GloBE calculations, server-side AI agents, PPTX export, cloud backend & multi-user RBAC.
