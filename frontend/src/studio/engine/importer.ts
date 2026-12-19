import * as XLSX from 'xlsx';
import type {
  EntityClassification,
  EntityStatus,
  RelationshipType,
  StudioEntity,
  StudioRelationship,
  VerificationStatus,
} from '../types';
import { analyzeOwnership } from './ownership';

export interface CandidateEntity {
  tempId: string;
  legalName: string;
  jurisdiction: string;
  classification: EntityClassification;
  status: EntityStatus;
  headcount: number;
  annualRevenue: number;
  complianceCost: number;
  verificationStatus: VerificationStatus;
  sourceRef: string;
  included: boolean;
}

export interface CandidateRelationship {
  tempId: string;
  sourceName: string;
  targetName: string;
  type: RelationshipType;
  ownershipPct?: number;
  amount?: number;
  currency?: string;
  verificationStatus: VerificationStatus;
  sourceRef: string;
  included: boolean;
}

export interface ImportValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface ImportParseResult {
  fileName: string;
  fileType: 'XLSX' | 'CSV' | 'JSON' | 'PDF_PLACEHOLDER' | 'IMAGE_PLACEHOLDER';
  entities: CandidateEntity[];
  relationships: CandidateRelationship[];
  issues: ImportValidationIssue[];
  note?: string;
}

const VALID_CLASSIFICATIONS: Set<string> = new Set([
  'Holding',
  'Trading',
  'Manufacturing',
  'Distribution',
  'Intellectual Property Holding',
  'Research & Development',
  'Services',
  'Financing / Treasury',
  'Procurement',
  'Regional Headquarters',
  'Dormant',
  'SPV',
  'Partnership',
  'Branch',
  'Other',
]);

const VALID_REL_TYPES: Set<string> = new Set([
  'Ownership',
  'Trade',
  'Services',
  'Royalty / IP',
  'Dividend',
  'Loan / Financing',
  'Guarantee',
  'Other',
]);

function normalizeClassification(raw?: string): EntityClassification {
  const s = (raw ?? '').trim();
  if (VALID_CLASSIFICATIONS.has(s)) return s as EntityClassification;
  return 'Other';
}

function normalizeRelType(raw?: string): RelationshipType {
  const s = (raw ?? '').trim();
  if (VALID_REL_TYPES.has(s)) return s as RelationshipType;
  return 'Other';
}

export function validateCandidates(
  entities: CandidateEntity[],
  relationships: CandidateRelationship[]
): ImportValidationIssue[] {
  const issues: ImportValidationIssue[] = [];
  const activeEntities = entities.filter((e) => e.included);
  const seenNames = new Map<string, number>();

  for (const e of activeEntities) {
    const key = e.legalName.trim().toLowerCase();
    if (!key) {
      issues.push({ severity: 'error', code: 'MISSING_NAME', message: `Entity ${e.tempId} is missing a legal name.` });
    } else {
      seenNames.set(key, (seenNames.get(key) ?? 0) + 1);
    }
    if (!e.jurisdiction.trim()) {
      issues.push({
        severity: 'warning',
        code: 'MISSING_JURISDICTION',
        message: `${e.legalName || e.tempId} is missing a jurisdiction.`,
      });
    }
  }

  for (const [name, count] of seenNames.entries()) {
    if (count > 1) {
      issues.push({
        severity: 'warning',
        code: 'DUPLICATE_ENTITY',
        message: `Duplicate entity name detected (${count}x): "${name}".`,
      });
    }
  }

  const nameSet = new Set(activeEntities.map((e) => e.legalName.trim().toLowerCase()));
  const activeRels = relationships.filter((r) => r.included);

  for (const r of activeRels) {
    if (!nameSet.has(r.sourceName.trim().toLowerCase())) {
      issues.push({
        severity: 'error',
        code: 'INVALID_SOURCE',
        message: `Relationship source "${r.sourceName}" does not match any included entity.`,
      });
    }
    if (!nameSet.has(r.targetName.trim().toLowerCase())) {
      issues.push({
        severity: 'error',
        code: 'INVALID_TARGET',
        message: `Relationship target "${r.targetName}" does not match any included entity.`,
      });
    }
    if (r.type === 'Ownership' && (r.ownershipPct === undefined || Number.isNaN(r.ownershipPct))) {
      issues.push({
        severity: 'warning',
        code: 'MISSING_OWNERSHIP_PCT',
        message: `Ownership link ${r.sourceName} -> ${r.targetName} is missing an ownership percentage.`,
      });
    }
  }

  // Run deterministic ownership engine on candidate graph to flag cycles & >100%
  const now = new Date().toISOString();
  const tempEntities: StudioEntity[] = activeEntities.map((e) => ({
    id: e.tempId,
    groupId: 'tmp',
    scenarioId: 'tmp',
    legalName: e.legalName,
    jurisdiction: e.jurisdiction || 'UNKNOWN',
    taxResidence: e.jurisdiction || 'UNKNOWN',
    classification: e.classification,
    businessActivity: '',
    status: e.status,
    headcount: e.headcount,
    annualRevenue: { amount: e.annualRevenue, currency: 'USD', financialYear: 2026 },
    annualExpenses: { amount: 0, currency: 'USD', financialYear: 2026 },
    totalAssets: { amount: 0, currency: 'USD', financialYear: 2026 },
    complianceCost: { amount: e.complianceCost, currency: 'USD', financialYear: 2026 },
    verificationStatus: e.verificationStatus,
    lastUpdated: now,
  }));

  const idByName = new Map(activeEntities.map((e) => [e.legalName.trim().toLowerCase(), e.tempId]));
  const tempRels: StudioRelationship[] = activeRels
    .map((r) => {
      const s = idByName.get(r.sourceName.trim().toLowerCase());
      const t = idByName.get(r.targetName.trim().toLowerCase());
      if (!s || !t) return null;
      return {
        id: r.tempId,
        groupId: 'tmp',
        scenarioId: 'tmp',
        sourceEntityId: s,
        targetEntityId: t,
        type: r.type,
        ownershipPct: r.ownershipPct,
        verificationStatus: r.verificationStatus,
        lastUpdated: now,
      } as StudioRelationship;
    })
    .filter((x): x is StudioRelationship => x !== null);

  const ownAnalysis = analyzeOwnership(tempEntities, tempRels);
  for (const w of ownAnalysis.warnings) {
    issues.push({
      severity: w.code === 'OVER_100_DIRECT' || w.code === 'CIRCULAR_OWNERSHIP' ? 'error' : 'warning',
      code: w.code,
      message: w.message,
    });
  }

  return issues;
}

export function parseCsvOrXlsxRows(
  rows: Record<string, unknown>[],
  fileName: string,
  fileType: 'XLSX' | 'CSV'
): ImportParseResult {
  const entities: CandidateEntity[] = [];
  const relationships: CandidateRelationship[] = [];

  rows.forEach((row, idx) => {
    const get = (keys: string[]) => {
      for (const k of keys) {
        const found = Object.keys(row).find((rk) => rk.trim().toLowerCase() === k.toLowerCase());
        if (found !== undefined && row[found] !== '') return row[found];
      }
      return undefined;
    };

    const name = String(get(['Legal Name', 'Entity', 'Entity Name', 'Name']) ?? '').trim();
    const source = String(get(['From', 'Parent', 'Source']) ?? '').trim();
    const target = String(get(['To', 'Subsidiary', 'Target', 'Destination']) ?? '').trim();

    if (source && target) {
      relationships.push({
        tempId: `cand-rel-${idx}`,
        sourceName: source,
        targetName: target,
        type: normalizeRelType(String(get(['Type', 'Relationship Type']) ?? 'Ownership')),
        ownershipPct:
          get(['Ownership %', 'Direct Ownership %', 'Pct']) !== undefined
            ? Number(get(['Ownership %', 'Direct Ownership %', 'Pct']))
            : undefined,
        amount:
          get(['Amount', 'Annual Amount']) !== undefined
            ? Number(get(['Amount', 'Annual Amount']))
            : undefined,
        currency: String(get(['Currency']) ?? 'USD'),
        verificationStatus: 'AI extracted',
        sourceRef: `${fileName} row ${idx + 2}`,
        included: true,
      });
    } else if (name) {
      entities.push({
        tempId: `cand-ent-${idx}`,
        legalName: name,
        jurisdiction: String(get(['Jurisdiction', 'Country', 'Jur.']) ?? '').trim().toUpperCase(),
        classification: normalizeClassification(String(get(['Classification', 'Type']) ?? 'Other')),
        status: (String(get(['Status']) ?? 'Active').trim() === 'Dormant' ? 'Dormant' : 'Active') as EntityStatus,
        headcount: Number(get(['Headcount', 'Employees', 'Emp.']) ?? 0) || 0,
        annualRevenue: Number(get(['Revenue', 'Revenue Amount', 'Annual Revenue']) ?? 0) || 0,
        complianceCost: Number(get(['Compliance Cost', 'Compliance']) ?? 0) || 0,
        verificationStatus: 'AI extracted',
        sourceRef: `${fileName} row ${idx + 2}`,
        included: true,
      });
    }
  });

  return {
    fileName,
    fileType,
    entities,
    relationships,
    issues: validateCandidates(entities, relationships),
  };
}

export async function parseStructureFile(file: File): Promise<ImportParseResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text) as {
      entities?: Array<Record<string, unknown>>;
      relationships?: Array<Record<string, unknown>>;
    };
    const entities: CandidateEntity[] = (parsed.entities ?? []).map((e, i) => ({
      tempId: `cand-ent-${i}`,
      legalName: String(e.legalName ?? e.name ?? ''),
      jurisdiction: String(e.jurisdiction ?? '').toUpperCase(),
      classification: normalizeClassification(String(e.classification ?? 'Other')),
      status: (e.status === 'Dormant' ? 'Dormant' : 'Active') as EntityStatus,
      headcount: Number(e.headcount ?? 0) || 0,
      annualRevenue:
        typeof e.annualRevenue === 'object' && e.annualRevenue !== null
          ? Number((e.annualRevenue as { amount?: number }).amount ?? 0)
          : Number(e.annualRevenue ?? 0) || 0,
      complianceCost:
        typeof e.complianceCost === 'object' && e.complianceCost !== null
          ? Number((e.complianceCost as { amount?: number }).amount ?? 0)
          : Number(e.complianceCost ?? 0) || 0,
      verificationStatus: 'AI extracted',
      sourceRef: `${file.name} #${i + 1}`,
      included: true,
    }));

    const nameById = new Map(
      (parsed.entities ?? []).map((e, i) => [String(e.id ?? ''), entities[i]?.legalName ?? ''])
    );

    const relationships: CandidateRelationship[] = (parsed.relationships ?? []).map((r, i) => ({
      tempId: `cand-rel-${i}`,
      sourceName: String(r.sourceName ?? nameById.get(String(r.sourceEntityId ?? '')) ?? ''),
      targetName: String(r.targetName ?? nameById.get(String(r.targetEntityId ?? '')) ?? ''),
      type: normalizeRelType(String(r.type ?? 'Ownership')),
      ownershipPct: r.ownershipPct !== undefined ? Number(r.ownershipPct) : undefined,
      amount: r.annualAmount !== undefined ? Number(r.annualAmount) : r.amount !== undefined ? Number(r.amount) : undefined,
      currency: r.currency ? String(r.currency) : 'USD',
      verificationStatus: 'AI extracted',
      sourceRef: `${file.name} rel #${i + 1}`,
      included: true,
    }));

    return {
      fileName: file.name,
      fileType: 'JSON',
      entities,
      relationships,
      issues: validateCandidates(entities, relationships),
    };
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    const allEntities: CandidateEntity[] = [];
    const allRels: CandidateRelationship[] = [];

    for (const sheetName of wb.SheetNames) {
      const sheet = wb.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      const res = parseCsvOrXlsxRows(rows, `${file.name} [${sheetName}]`, lower.endsWith('.csv') ? 'CSV' : 'XLSX');
      allEntities.push(...res.entities);
      allRels.push(...res.relationships);
    }

    return {
      fileName: file.name,
      fileType: lower.endsWith('.csv') ? 'CSV' : 'XLSX',
      entities: allEntities,
      relationships: allRels,
      issues: validateCandidates(allEntities, allRels),
    };
  }

  if (lower.endsWith('.pdf')) {
    return {
      fileName: file.name,
      fileType: 'PDF_PLACEHOLDER',
      entities: [],
      relationships: [],
      issues: [
        {
          severity: 'warning',
          code: 'PDF_MANUAL_REQUIRED',
          message: 'Automated PDF org-chart extraction is not enabled in the local-only MVP. Please enter entities manually or upload an XLSX/CSV/JSON template.',
        },
      ],
      note: 'PDF file received locally (not uploaded anywhere).',
    };
  }

  return {
    fileName: file.name,
    fileType: 'IMAGE_PLACEHOLDER',
    entities: [],
    relationships: [],
    issues: [
      {
        severity: 'warning',
        code: 'OCR_MANUAL_REQUIRED',
        message: 'Local image OCR is not bundled in the MVP. Please enter entities manually or upload an XLSX/CSV/JSON template.',
      },
    ],
    note: 'Image file received locally (not uploaded anywhere).',
  };
}
