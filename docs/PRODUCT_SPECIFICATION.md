# Entity Rationalization Studio — Product Specification

**Version:** 1.0 (Stage 0 — Architecture & Planning)  
**Repository:** `lamtk0215/atlas-tax-intelligence`  
**Status:** Planned extension atop existing ATLAS Global Corporate Tax Compliance Intelligence app.

---

## 1. Product Vision

Entity Rationalization Studio is a local-first International Tax Structure Intelligence, Tax Risk Assessment, Corporate Rationalization, and Restructuring Scenario Platform.

It connects:

`ENTITY STRUCTURE -> OPERATING MODEL -> FINANCIAL FLOWS -> TAX EXPOSURE -> RATIONALIZATION -> RESTRUCTURING SCENARIOS -> IMPLEMENTATION`

Five fundamental questions answered:
1. What does the group's existing legal and operating structure look like?
2. What are the group's existing tax exposures and compliance obligations?
3. Which entities or relationships may be inefficient, redundant, or unnecessary?
4. What happens if the group changes its structure?
5. What actions, costs, tax consequences, and legal procedures are required to implement the changes?

## 2. Core Modules (Planned)

| # | Module | Status |
| :--- | :--- | :--- |
| 1 | Dashboard & Group Overview | Planned (Stage 1) — will complement existing ATLAS Master Compliance Dashboard |
| 2 | Group Structure Studio (`@xyflow/react`) | Planned (Stage 1) |
| 3 | Entity Intelligence | Planned (Stage 1) |
| 4 | Intercompany Relationship Manager | Planned (Stage 1) |
| 5 | International Tax Intelligence | Partial (existing HK/AE/AU/GB compliance rules); WHT/treaty/substance/DEMPE/PE/FSIE/Pillar Two planned (Stage 3) |
| 6 | Entity Rationalization Engine | Planned (Stage 4) |
| 7 | Scenario Simulation Studio | Planned (Stage 4) |
| 8 | Reports & Implementation Planner | Planned (Stage 1 basic XLSX/PDF, Stage 5 full deliverables) |

Future Modules (Stage 6): New Entity Setup Advisor, Tax Research & Validation Agents, Jurisdiction Knowledge Base, Enterprise Administration.

## 3. Non-Negotiable Principles

- **Local-first privacy:** No Supabase, no external DB, no external AI APIs, no automatic uploads, no API keys in frontend code.
- **No fake tax conclusions:** Every tax rule carries a verification state; unverified rules must display `NOT VERIFIED — PROFESSIONAL RESEARCH REQUIRED`.
- **Scenario isolation:** Scenarios are immutable snapshots/forks; modifying a scenario never mutates the baseline group.
- **Demo data isolation:** Fictional demonstration data (`GLOBAL HORIZON GROUP`) is strictly labeled `DEMO DATA — FICTIONAL — NOT FOR TAX RELIANCE` and isolated from user records.
- **Preserve existing ATLAS functionality:** Existing HK/AE/AU/GB compliance dashboard, Agent 0 intake, Year-End Matrix, GIR Matrix, and validation gates remain intact.
