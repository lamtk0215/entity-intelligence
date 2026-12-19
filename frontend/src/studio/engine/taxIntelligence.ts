import type { StudioEntity, StudioRelationship } from '../types';

export const NOT_VERIFIED_LABEL = 'NOT VERIFIED — PROFESSIONAL RESEARCH REQUIRED';

export type TaxRuleStatus =
  | 'Verified'
  | 'Potentially eligible'
  | 'Not eligible based on verified rule'
  | 'Insufficient information'
  | 'Professional review required'
  | 'Not supported';

export type RiskSeverity = 'High' | 'Medium' | 'Low';

export interface TaxRiskFlag {
  id: string;
  entityId: string;
  entityName: string;
  jurisdiction: string;
  category:
    | 'Economic Substance'
    | 'Dormant Entity'
    | 'IP / DEMPE'
    | 'Withholding Tax & Treaty'
    | 'Permanent Establishment'
    | 'Hong Kong FSIE'
    | 'Transfer Pricing';
  severity: RiskSeverity;
  summary: string;
  ruleStatus: TaxRuleStatus;
  disclaimer: string;
}

export interface WhtScreeningRow {
  relationshipId: string;
  payerEntityId: string;
  payerName: string;
  payerJurisdiction: string;
  recipientEntityId: string;
  recipientName: string;
  recipientJurisdiction: string;
  paymentType: string;
  grossAmount: number;
  currency: string;
  financialYear: number;
  domesticRateStatus: string;
  treatyRateStatus: string;
  eligibilityStatus: TaxRuleStatus;
  crossBorder: boolean;
}

export interface PillarTwoScreeningResult {
  consolidatedRevenuesByYear: Array<{ year: number; eurAmount: number | null }>;
  yearsMeetingThreshold: number;
  preliminaryInScope: boolean | null;
  statusLabel: string;
  disclaimer: string;
}

export function screenTaxRisks(
  entities: StudioEntity[],
  relationships: StudioRelationship[]
): TaxRiskFlag[] {
  const flags: TaxRiskFlag[] = [];
  const nameOf = (id: string) => entities.find((e) => e.id === id)?.legalName ?? id;

  for (const e of entities) {
    // Dormant entity compliance drag
    if (e.status === 'Dormant' || e.classification === 'Dormant') {
      flags.push({
        id: `risk-dormant-${e.id}`,
        entityId: e.id,
        entityName: e.legalName,
        jurisdiction: e.jurisdiction,
        category: 'Dormant Entity',
        severity: 'Medium',
        summary: `Dormant entity incurring estimated annual compliance cost of ${e.complianceCost.currency} ${e.complianceCost.amount.toLocaleString()}. Evaluate strike-off/liquidation feasibility.`,
        ruleStatus: 'Professional review required',
        disclaimer: NOT_VERIFIED_LABEL,
      });
      continue;
    }

    // Economic substance indicator (factual trigger only, never auto-concludes legal failure)
    if (
      e.headcount === 0 &&
      (e.annualRevenue.amount > 0 || e.totalAssets.amount > 0)
    ) {
      flags.push({
        id: `risk-substance-${e.id}`,
        entityId: e.id,
        entityName: e.legalName,
        jurisdiction: e.jurisdiction,
        category: 'Economic Substance',
        severity: e.classification === 'Holding' ? 'Medium' : 'High',
        summary: `${e.classification} entity has 0 recorded local employees with revenue/assets present. Factual indicator only — verify local substance test and outsourced CIGA.`,
        ruleStatus: 'Insufficient information',
        disclaimer: NOT_VERIFIED_LABEL,
      });
    }

    // IP / DEMPE indicator
    if (e.classification === 'Intellectual Property Holding' || Boolean(e.ipOwnership)) {
      const royaltyIn = relationships.some(
        (r) => r.targetEntityId === e.id && r.type === 'Royalty / IP'
      );
      flags.push({
        id: `risk-dempe-${e.id}`,
        entityId: e.id,
        entityName: e.legalName,
        jurisdiction: e.jurisdiction,
        category: 'IP / DEMPE',
        severity: e.headcount < 5 && royaltyIn ? 'High' : 'Medium',
        summary: `IP-holding entity (${e.headcount} emp${royaltyIn ? ', receiving royalties' : ''}). Perform DEMPE functional analysis to verify alignment between legal ownership and value creation.`,
        ruleStatus: 'Professional review required',
        disclaimer: NOT_VERIFIED_LABEL,
      });
    }

    // Hong Kong FSIE screening trigger
    if (e.jurisdiction === 'HK' && (e.classification === 'Holding' || e.classification === 'Regional Headquarters' || e.classification === 'Financing / Treasury' || e.classification === 'Intellectual Property Holding')) {
      flags.push({
        id: `risk-fsie-${e.id}`,
        entityId: e.id,
        entityName: e.legalName,
        jurisdiction: e.jurisdiction,
        category: 'Hong Kong FSIE',
        severity: 'Medium',
        summary: `Hong Kong ${e.classification} entity. Screen for specified foreign-sourced income (dividends, interest, IP income, disposal gains) received in HK under the FSIE regime.`,
        ruleStatus: 'Insufficient information',
        disclaimer: NOT_VERIFIED_LABEL,
      });
    }
  }

  // Cross-border intercompany flow screening
  for (const r of relationships) {
    if (r.type === 'Ownership') continue;
    const src = entities.find((e) => e.id === r.sourceEntityId);
    const dst = entities.find((e) => e.id === r.targetEntityId);
    if (!src || !dst) continue;
    if (src.jurisdiction === dst.jurisdiction) continue;

    if (r.type === 'Dividend' || r.type === 'Royalty / IP' || r.type === 'Loan / Financing') {
      flags.push({
        id: `risk-wht-${r.id}`,
        entityId: src.id,
        entityName: `${nameOf(src.id)} → ${nameOf(dst.id)}`,
        jurisdiction: `${src.jurisdiction} → ${dst.jurisdiction}`,
        category: 'Withholding Tax & Treaty',
        severity: 'Medium',
        summary: `Cross-border ${r.type} payment (${r.currency ?? 'USD'} ${(r.annualAmount ?? r.amount ?? 0).toLocaleString()}). Statutory rate, treaty relief, beneficial ownership, PPT/LOB, and MLI status require verification.`,
        ruleStatus: 'Insufficient information',
        disclaimer: NOT_VERIFIED_LABEL,
      });
    } else if (r.type === 'Services' || r.type === 'Trade') {
      flags.push({
        id: `risk-tp-${r.id}`,
        entityId: src.id,
        entityName: `${nameOf(src.id)} → ${nameOf(dst.id)}`,
        jurisdiction: `${src.jurisdiction} → ${dst.jurisdiction}`,
        category: 'Transfer Pricing',
        severity: 'Low',
        summary: `Cross-border ${r.type} arrangement (${r.currency ?? 'USD'} ${(r.annualAmount ?? r.amount ?? 0).toLocaleString()}). Confirm intercompany agreement, FAR profile, and benchmarking documentation.`,
        ruleStatus: 'Insufficient information',
        disclaimer: NOT_VERIFIED_LABEL,
      });
    }
  }

  return flags;
}

export function buildWhtScreeningRows(
  entities: StudioEntity[],
  relationships: StudioRelationship[]
): WhtScreeningRow[] {
  const whtTypes = new Set(['Dividend', 'Royalty / IP', 'Loan / Financing', 'Services']);
  return relationships
    .filter((r) => whtTypes.has(r.type))
    .map((r) => {
      const payer = entities.find((e) => e.id === r.sourceEntityId);
      const recipient = entities.find((e) => e.id === r.targetEntityId);
      const payerJur = payer?.jurisdiction ?? 'UNKNOWN';
      const recJur = recipient?.jurisdiction ?? 'UNKNOWN';
      return {
        relationshipId: r.id,
        payerEntityId: r.sourceEntityId,
        payerName: payer?.legalName ?? r.sourceEntityId,
        payerJurisdiction: payerJur,
        recipientEntityId: r.targetEntityId,
        recipientName: recipient?.legalName ?? r.targetEntityId,
        recipientJurisdiction: recJur,
        paymentType: r.type,
        grossAmount: r.annualAmount ?? r.amount ?? 0,
        currency: r.currency ?? 'USD',
        financialYear: r.financialYear ?? 2026,
        domesticRateStatus: NOT_VERIFIED_LABEL,
        treatyRateStatus: payerJur === recJur ? 'Not applicable (domestic)' : NOT_VERIFIED_LABEL,
        eligibilityStatus: payerJur === recJur ? 'Not supported' : 'Insufficient information',
        crossBorder: payerJur !== recJur,
      };
    });
}

/**
 * Preliminary Pillar Two EUR 750M 2-of-4 preceding fiscal year threshold screener.
 * Does NOT perform a full GloBE calculation.
 */
export function screenPillarTwoThreshold(
  annualRevenuesEur: Array<{ year: number; eurAmount: number | null }>
): PillarTwoScreeningResult {
  const THRESHOLD_EUR = 750_000_000;
  const recentFour = [...annualRevenuesEur]
    .sort((a, b) => b.year - a.year)
    .slice(0, 4);

  const knownCount = recentFour.filter((r) => r.eurAmount !== null).length;
  const yearsMeetingThreshold = recentFour.filter(
    (r) => r.eurAmount !== null && r.eurAmount >= THRESHOLD_EUR
  ).length;

  if (knownCount < 2 && yearsMeetingThreshold < 2) {
    return {
      consolidatedRevenuesByYear: recentFour,
      yearsMeetingThreshold,
      preliminaryInScope: null,
      statusLabel: 'Insufficient information — enter at least 2–4 preceding fiscal years in EUR.',
      disclaimer: 'Preliminary screening only — NOT a completed GloBE / Pillar Two calculation.',
    };
  }

  const inScope = yearsMeetingThreshold >= 2;
  return {
    consolidatedRevenuesByYear: recentFour,
    yearsMeetingThreshold,
    preliminaryInScope: inScope,
    statusLabel: inScope
      ? `Potentially in scope (${yearsMeetingThreshold} of ${recentFour.length} fiscal years >= EUR 750M)`
      : `Below threshold based on entered years (${yearsMeetingThreshold} of ${recentFour.length} fiscal years >= EUR 750M)`,
    disclaimer: 'Preliminary screening only — NOT a completed GloBE / Pillar Two calculation.',
  };
}
