# Agent Operating Guide (Extensible Future Architecture)

**Status:** Interface specifications only for local-first MVP (no external AI APIs called).

## Planned Specialist Agents (Stage 6)
1. **Structure Extraction Agent:** Propose candidate entities, ownership %, and relationships from uploaded documents (always requires human verification).
2. **Tax Research Agent:** Locate official legislation, treaty texts, guidance, and effective dates.
3. **Tax Analysis Agent:** Map structured facts against *verified* tax rules to flag potential exposures.
4. **Rationalization Agent:** Identify redundancy triggers and propose restructuring options.
5. **Exit Tax Agent:** Identify jurisdiction-specific exit tax, stamp duty, and liquidation checklists.
6. **Independent Validation Agent:** Independently challenge assumptions, verify math, flag unsupported conclusions and missing data.
7. **Reporting Agent:** Transform approved structured findings into Excel/PDF/PPTX deliverables.

## Existing ATLAS Agents (Preserved)
The repository already contains `frontend/src/data/agent0Engine.ts` and `Agent0View.tsx` for guided compliance intake, which remain intact.
