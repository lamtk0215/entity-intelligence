# Security and Privacy

**Status:** Stage 0 Policy

## Local-First Guarantee (MVP)
- Zero external databases (no Supabase, Firebase, etc.).
- Zero external AI API calls or telemetry uploads.
- Zero API keys or secrets embedded in frontend code.
- Zero confidential client data committed to GitHub.
- All user data resides strictly in browser **IndexedDB** (`ers-local-db`) on the user's device.

## User Data Controls
- **JSON Backup / Restore** with Zod schema validation.
- **Excel Export** (multi-sheet workbook).
- **One-click Data Deletion** (with confirmation).
- **Demo Data Separation** (`GLOBAL HORIZON GROUP` flagged `isDemo: true`).

## Explicit Local-Device Limitations
- Data is tied to a single browser profile and origin; clearing site data removes it unless backed up.
- No multi-user collaboration, centralized admin, RBAC, or cloud sync exists in the MVP.
