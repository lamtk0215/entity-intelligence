# UX Design Guidelines

**Status:** Stage 0 Design

## Visual System
- **Primary Navigation:** Deep navy / charcoal (`#0f172a` / `#1e293b`).
- **Workspace:** Clean white / light grey (`#ffffff` / `#f8fafc`), preserving existing Light/Dark semantic tokens in `frontend/src/index.css`.
- **Semantic Accents:** Muted blue (neutral info), Green (verified/favourable), Amber (warnings/unresolved), Red (critical risk), Purple (AI suggestions requiring review).
- **Typography:** High information density, tabular numerals (`tabular-nums`) for financials and percentages, WCAG AA contrast.

## Navigation (10 Modules)
`Overview` | `Group Structure` | `Entities` | `Relationships` | `Tax Intelligence` | `Rationalization` | `Scenarios` | `Implementation` | `Reports` | `Settings`
*(Plus access to existing ATLAS HK/AE/AU/GB compliance views.)*

## Responsive Layout
- **Desktop:** Left sidebar + main canvas + right properties inspector + top toolbar.
- **Tablet:** Collapsible sidebar + large interactive canvas + slide-in panels + touch controls.
- **Mobile:** Bottom navigation + searchable entity list + simplified chart + bottom-sheet editor + tap-to-connect workflow.
