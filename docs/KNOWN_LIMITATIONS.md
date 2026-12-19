# Known Limitations

1. **Local-only storage (MVP):** No cloud sync, multi-user collaboration, centralized admin, or RBAC.
2. **Dependencies not yet installed in fresh clone:** `node_modules` must be installed (`npm ci` at root and `frontend/`) before running tests/builds.
3. **No live WHT/treaty/Pillar Two calculation engine yet:** Stage 0 only documents the architecture; existing verified rules cover compliance deadlines in HK, AE, AU, and UK.
4. **Client-side OCR/PDF limits:** Local `tesseract.js` and `pdfjs-dist` (Stage 2) cannot reliably parse complex hand-drawn or low-resolution org charts without human verification.
5. **No live FX feed:** Multi-currency financial comparisons in Stage 4 will require manual user-entered FX rates or display separate currency columns.
6. **AI Agents:** Data contracts only in MVP; no external AI API calls.
