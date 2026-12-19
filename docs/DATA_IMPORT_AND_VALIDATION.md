# Data Import and Validation

**Status:** Stage 0 Design (Stage 2 implementation)

## Supported Input Formats
- Structured: `XLSX`, `CSV`, `JSON` (Zod-validated schema).
- Documents/Images: `PDF` (via `pdfjs-dist` local extraction), `PNG/JPG/JPEG` (optional local `tesseract.js` OCR).

## 12-Step Verification Pipeline
1. Upload -> 2. File type & quality check -> 3. Extract text/candidate entities -> 4. Identify jurisdictions -> 5. Identify ownership % -> 6. Identify arrows/directions -> 7. Create candidate records -> 8. Reconstruct proposed chart -> 9. Side-by-side review -> 10. Human verification -> 11. Validation checks -> 12. Approve & save.

## Field Verification States
`AI extracted` | `User entered` | `Verified` | `Rejected` | `Unresolved`

## Validation Checks
- Missing jurisdiction, duplicate entity names, invalid relationship references, ownership sum inconsistencies (`>100%` or `<100%`), circular ownership cycles, missing ownership %, conflicting percentages, invalid dates, unsupported entity classifications.
