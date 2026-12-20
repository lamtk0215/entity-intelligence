import type { EntityClassification, RelationshipType, StudioEntity } from '../types';

export interface ParsedChartCommand {
  legalName: string;
  jurisdiction: string;
  classification: EntityClassification;
  parentEntityId?: string;
  parentEntityName?: string;
  counterpartyEntityId?: string;
  counterpartyEntityName?: string;
  flowType?: RelationshipType;
  ownershipPct: number;
  rawText: string;
}

const JUR_MATCHERS: Array<{ code: string; label: string; patterns: RegExp[] }> = [
  { code: 'JP', label: 'Japan', patterns: [/日本/i, /\bjapan\b/i, /\bjp\b/i] },
  { code: 'US', label: 'US', patterns: [/美國/i, /美国/i, /\busa?\b/i, /\bunited states\b/i, /\bnorth america\b/i] },
  { code: 'HK', label: 'Hong Kong', patterns: [/香港/i, /\bhong kong\b/i, /\bhk\b/i] },
  { code: 'SG', label: 'Singapore', patterns: [/新加坡/i, /\bsingapore\b/i, /\bsg\b/i] },
  { code: 'UK', label: 'UK', patterns: [/英國/i, /英国/i, /\buk\b/i, /\bunited kingdom\b/i] },
  { code: 'AU', label: 'Australia', patterns: [/澳洲/i, /澳大利亚/i, /\baustralia\b/i, /\bau\b/i] },
  { code: 'CN', label: 'China', patterns: [/中國/i, /中国/i, /內地/i, /\bchina\b/i, /\bcn\b/i] },
  { code: 'UAE', label: 'UAE', patterns: [/阿聯酋/i, /迪拜/i, /\buae\b/i, /\bdubai\b/i] },
];

const CLASS_MATCHERS: Array<{ cls: EntityClassification; patterns: RegExp[] }> = [
  { cls: 'Branch', patterns: [/branch/i, /分行/i, /分公司/i] },
  { cls: 'Intellectual Property Holding', patterns: [/\bip\b/i, /知識產權/i, /知识产权/i] },
  { cls: 'Research & Development', patterns: [/r&d/i, /研發/i, /研发/i] },
  { cls: 'Holding', patterns: [/holding/i, /控股/i] },
  { cls: 'Trading', patterns: [/trading/i, /貿易/i, /贸易/i] },
  { cls: 'Services', patterns: [/service/i, /服務/i, /服务/i] },
  { cls: 'Financing / Treasury', patterns: [/treasury/i, /financing/i, /loan/i, /融資/i, /融资/i] },
  { cls: 'Distribution', patterns: [/distribution/i, /分銷/i, /分销/i] },
  { cls: 'Manufacturing', patterns: [/manufacturing/i, /製造/i, /制造/i] },
  { cls: 'SPV', patterns: [/\bspv\b/i] },
  { cls: 'Dormant', patterns: [/dormant/i, /休眠/i] },
];

const FLOW_MATCHERS: Array<{ type: RelationshipType; patterns: RegExp[] }> = [
  { type: 'Trade', patterns: [/trading/i, /\btrade\b/i, /貿易/i, /贸易/i, /買賣/i, /买卖/i] },
  { type: 'Royalty / IP', patterns: [/royalty/i, /\bip\b/i, /專利/i, /专利/i, /版權/i] },
  { type: 'Services', patterns: [/service/i, /服務/i, /服务/i] },
  { type: 'Loan / Financing', patterns: [/loan/i, /financing/i, /借款/i, /貸款/i, /贷款/i] },
  { type: 'Dividend', patterns: [/dividend/i, /股息/i] },
];

function detectJurisdictions(text: string): Array<{ code: string; label: string; index: number }> {
  const found: Array<{ code: string; label: string; index: number }> = [];
  for (const j of JUR_MATCHERS) {
    let bestIdx = -1;
    for (const pat of j.patterns) {
      const m = pat.exec(text);
      if (m && (bestIdx === -1 || m.index < bestIdx)) bestIdx = m.index;
    }
    if (bestIdx !== -1) found.push({ code: j.code, label: j.label, index: bestIdx });
  }
  return found.sort((a, b) => a.index - b.index);
}

function findEntityByJurisdiction(
  entities: StudioEntity[],
  code: string,
  preferTrading = false
): StudioEntity | undefined {
  const matches = entities.filter((e) => e.jurisdiction.toUpperCase() === code.toUpperCase());
  if (matches.length === 0) return undefined;
  if (preferTrading) {
    return (
      matches.find((e) => e.classification === 'Trading') ??
      matches.find((e) => e.status === 'Active') ??
      matches[0]
    );
  }
  return (
    matches.find((e) => e.classification === 'Distribution' || e.classification === 'Holding') ??
    matches.find((e) => e.status === 'Active') ??
    matches[0]
  );
}

export function parseGroupChartCommand(
  rawText: string,
  entities: StudioEntity[]
): ParsedChartCommand | null {
  const text = rawText.trim();
  if (!text) return null;

  const jurs = detectJurisdictions(text);
  // Detect classification
  let classification: EntityClassification = 'Trading';
  for (const cm of CLASS_MATCHERS) {
    if (cm.patterns.some((p) => p.test(text))) {
      classification = cm.cls;
      break;
    }
  }

  // Detect flow type for counterparty link
  let flowType: RelationshipType | undefined;
  for (const fm of FLOW_MATCHERS) {
    if (fm.patterns.some((p) => p.test(text))) {
      flowType = fm.type;
      break;
    }
  }

  // Heuristic for Chinese/English order:
  // e.g. "在美國公司下開一間日本branch 與香港公司做trading business"
  //   parent = US, new = JP, counterparty = HK
  const existingCodes = new Set(entities.map((e) => e.jurisdiction.toUpperCase()));
  const newJur =
    jurs.find((j) => !existingCodes.has(j.code)) ??
    (jurs.length >= 2 ? jurs[1] : jurs[0]);

  const targetCode = newJur?.code ?? 'SG';
  const targetLabel = newJur?.label ?? targetCode;

  const otherJurs = jurs.filter((j) => j.code !== targetCode);
  const parentJur = otherJurs[0];
  const counterpartyJur = otherJurs[1] ?? (flowType && otherJurs.length === 1 ? otherJurs[0] : undefined);

  const parentEntity = parentJur ? findEntityByJurisdiction(entities, parentJur.code, false) : undefined;
  const counterpartyEntity =
    counterpartyJur && counterpartyJur.code !== parentJur?.code
      ? findEntityByJurisdiction(entities, counterpartyJur.code, flowType === 'Trade')
      : undefined;

  const suffix =
    classification === 'Branch'
      ? 'Branch'
      : classification === 'Holding'
        ? 'Holdings Ltd'
        : `${classification} Co.`;

  const legalName = `Horizon ${targetLabel} ${suffix}`;

  return {
    legalName,
    jurisdiction: targetCode,
    classification,
    parentEntityId: parentEntity?.id,
    parentEntityName: parentEntity?.legalName,
    counterpartyEntityId: counterpartyEntity?.id,
    counterpartyEntityName: counterpartyEntity?.legalName,
    flowType: counterpartyEntity ? flowType ?? 'Trade' : undefined,
    ownershipPct: 100,
    rawText: text,
  };
}
