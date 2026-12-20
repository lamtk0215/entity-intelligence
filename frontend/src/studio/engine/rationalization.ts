import type { StudioEntity, StudioRelationship } from '../types';

export interface ScoringWeights {
  dormancy: number;
  lowActivity: number;
  zeroHeadcount: number;
  complianceBurden: number;
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  dormancy: 40,
  lowActivity: 25,
  zeroHeadcount: 20,
  complianceBurden: 15,
};

export type RationalizationRecommendation =
  | 'Retain'
  | 'Retain but improve substance'
  | 'Liquidate'
  | 'Strike off'
  | 'Review financing arrangements'
  | 'Review IP ownership'
  | 'Further investigation';

export interface RationalizationAssessment {
  entityId: string;
  entityName: string;
  jurisdiction: string;
  inefficiencyScore: number; // 0-100 (higher = more likely redundant/inefficient)
  feasibilityScore: number; // 0-100 (higher = easier to restructure/exit)
  triggers: string[];
  missingData: string[];
  recommendation: RationalizationRecommendation;
  rationale: string;
}

export interface ExitTaxChecklistItem {
  id: string;
  category: string;
  item: string;
  status: 'Not reviewed' | 'Applicable' | 'Not applicable' | 'Professional review required';
  notes: string;
}

export interface FinancialImpactResult {
  netFirstYearBenefit: number | null;
  paybackPeriodYears: number | null;
  currency: string | null;
  blockedReason?: string;
  assumptions: string[];
}

export function assessRationalization(
  entities: StudioEntity[],
  relationships: StudioRelationship[],
  weights: ScoringWeights = DEFAULT_WEIGHTS
): RationalizationAssessment[] {
  const totalWeight =
    weights.dormancy + weights.lowActivity + weights.zeroHeadcount + weights.complianceBurden || 1;

  return entities.map((e) => {
    const triggers: string[] = [];
    const missingData: string[] = [];

    const isDormant = e.status === 'Dormant' || e.classification === 'Dormant';
    const hasZeroRevenue = e.annualRevenue.amount === 0;
    const hasZeroHeadcount = e.headcount === 0;
    const highComplianceRelative =
      e.complianceCost.amount > 0 &&
      (hasZeroRevenue || e.complianceCost.amount / Math.max(1, e.annualRevenue.amount) > 0.05);

    const linkedFlows = relationships.filter(
      (r) => r.type !== 'Ownership' && (r.sourceEntityId === e.id || r.targetEntityId === e.id)
    );
    const hasSubsidiaries = relationships.some(
      (r) => r.type === 'Ownership' && r.sourceEntityId === e.id
    );

    let rawIneff = 0;
    if (isDormant) {
      rawIneff += weights.dormancy;
      triggers.push('Dormant status');
    }
    if (hasZeroRevenue) {
      rawIneff += weights.lowActivity;
      triggers.push('Zero annual revenue');
    }
    if (hasZeroHeadcount) {
      rawIneff += weights.zeroHeadcount;
      triggers.push('Zero recorded employees');
    }
    if (highComplianceRelative) {
      rawIneff += weights.complianceBurden;
      triggers.push('High compliance cost relative to revenue');
    }

    const inefficiencyScore = Math.round((rawIneff / totalWeight) * 100);

    // Feasibility starts at 100 and decreases with structural complexity
    let feasibilityScore = 100;
    if (hasSubsidiaries) feasibilityScore -= 30;
    if (linkedFlows.length > 0) feasibilityScore -= Math.min(35, linkedFlows.length * 10);
    if (e.headcount > 0) feasibilityScore -= Math.min(25, e.headcount);
    if (e.ipOwnership) feasibilityScore -= 20;
    feasibilityScore = Math.max(0, feasibilityScore);

    if (!e.financialYearEnd) missingData.push('Financial year-end');
    if (!e.taxId) missingData.push('Tax ID / reference');
    if (e.totalAssets.amount === 0 && !isDormant) missingData.push('Total assets value');

    let recommendation: RationalizationRecommendation = 'Retain';
    let rationale = 'Active operating entity with no major redundancy triggers.';

    if (isDormant && feasibilityScore >= 70) {
      recommendation = 'Strike off';
      rationale = 'Dormant entity with low operational complexity. Verify tax clearance, debt balances, and liquidation rules before strike-off.';
    } else if (isDormant) {
      recommendation = 'Liquidate';
      rationale = 'Dormant entity with existing links/assets; formal liquidation review recommended.';
    } else if (e.classification === 'Intellectual Property Holding' && e.headcount < 5) {
      recommendation = 'Review IP ownership';
      rationale = 'Low-headcount IP holding entity; align legal ownership with DEMPE functions before deciding.';
    } else if (e.classification === 'Financing / Treasury' && e.headcount === 0) {
      recommendation = 'Review financing arrangements';
      rationale = 'Zero-headcount financing entity; review substance and withholding tax exposure.';
    } else if (hasZeroHeadcount && e.classification !== 'Holding') {
      recommendation = 'Retain but improve substance';
      rationale = 'Active non-holding entity with 0 recorded local employees; verify outsourcing and CIGA documentation.';
    } else if (inefficiencyScore >= 50) {
      recommendation = 'Further investigation';
      rationale = 'Multiple inefficiency indicators triggered; requires commercial and exit-tax review.';
    }

    return {
      entityId: e.id,
      entityName: e.legalName,
      jurisdiction: e.jurisdiction,
      inefficiencyScore,
      feasibilityScore,
      triggers,
      missingData,
      recommendation,
      rationale,
    };
  });
}

export function buildExitTaxChecklist(jurisdiction: string): ExitTaxChecklistItem[] {
  const items: Array<[string, string]> = [
    ['Capital Gains Tax', 'Assess capital gains / deemed disposal on asset or share transfers'],
    ['Stamp Duty', 'Verify stamp duty implications on share/asset transfers and waivers'],
    ['Indirect Transfer Rules', `Check indirect transfer rules for ${jurisdiction} (e.g. PRC Circular 7 if China-related)`],
    ['Intercompany Loans', 'Review intercompany loan waivers and potential debt release taxation'],
    ['Distributions', 'Assess dividend distributions and withholding tax on liquidation proceeds'],
    ['Tax Losses', 'Confirm forfeiture or preservation of carried-forward tax losses'],
    ['Tax Clearance', 'Obtain outstanding tax return filings and tax clearance certificate'],
    ['VAT / GST', 'Complete VAT/GST deregistration obligations where applicable'],
    ['Corporate Law', 'Confirm board/shareholder approvals, creditor notices, and liquidation timeline'],
  ];

  return items.map(([category, item], i) => ({
    id: `exit-${jurisdiction.toLowerCase()}-${i}`,
    category,
    item,
    status: 'Not reviewed',
    notes: 'NOT VERIFIED — PROFESSIONAL RESEARCH REQUIRED',
  }));
}

export function calculateFinancialImpact(
  annualRecurringSavings: number,
  oneOffRestructuringCosts: number,
  savingsCurrency: string,
  costsCurrency: string
): FinancialImpactResult {
  if (savingsCurrency.trim().toUpperCase() !== costsCurrency.trim().toUpperCase()) {
    return {
      netFirstYearBenefit: null,
      paybackPeriodYears: null,
      currency: null,
      blockedReason: `Currency mismatch (${savingsCurrency} vs ${costsCurrency}). Enter amounts in the same currency or apply a verified FX rate.`,
      assumptions: ['FX conversion is blocked until a verified exchange rate is supplied.'],
    };
  }

  const netFirstYearBenefit = annualRecurringSavings - oneOffRestructuringCosts;
  const paybackPeriodYears =
    annualRecurringSavings > 0
      ? Math.round((oneOffRestructuringCosts / annualRecurringSavings) * 100) / 100
      : null;

  return {
    netFirstYearBenefit,
    paybackPeriodYears,
    currency: savingsCurrency.trim().toUpperCase(),
    assumptions: [
      'Net first-year benefit = Annual recurring savings - One-off restructuring costs.',
      annualRecurringSavings > 0
        ? 'Payback period = One-off restructuring costs / Annual recurring savings.'
        : 'Payback period undefined because annual recurring savings <= 0.',
      'Excludes unquantified exit taxes, stamp duty, and legal contingencies.',
    ],
  };
}
