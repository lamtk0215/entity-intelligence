import { describe, expect, it } from 'vitest';
import {
  buildWhtScreeningRows,
  NOT_VERIFIED_LABEL,
  screenPillarTwoThreshold,
  screenTaxRisks,
} from '../frontend/src/studio/engine/taxIntelligence';
import type { StudioEntity, StudioRelationship } from '../frontend/src/studio/types';

const makeEntity = (partial: Partial<StudioEntity> & { id: string; legalName: string }): StudioEntity => ({
  groupId: 'g1',
  scenarioId: 's1',
  jurisdiction: 'HK',
  taxResidence: 'HK',
  classification: 'Holding',
  businessActivity: 'Test',
  status: 'Active',
  headcount: 0,
  annualRevenue: { amount: 0, currency: 'USD', financialYear: 2026 },
  annualExpenses: { amount: 0, currency: 'USD', financialYear: 2026 },
  totalAssets: { amount: 0, currency: 'USD', financialYear: 2026 },
  complianceCost: { amount: 15000, currency: 'USD', financialYear: 2026 },
  verificationStatus: 'User entered',
  lastUpdated: '2026-12-19T00:00:00Z',
  ...partial,
});

describe('Tax Intelligence Screening Engine', () => {
  it('flags dormant entity, HK FSIE, and IP/DEMPE indicators without inventing tax rates', () => {
    const entities = [
      makeEntity({ id: 'd1', legalName: 'Dormant HK Ltd', status: 'Dormant', classification: 'Dormant' }),
      makeEntity({
        id: 'ip1',
        legalName: 'SG IP Co',
        jurisdiction: 'SG',
        classification: 'Intellectual Property Holding',
        headcount: 1,
        ipOwnership: 'Brand',
      }),
      makeEntity({ id: 'hk1', legalName: 'HK Hold Co', jurisdiction: 'HK', classification: 'Holding' }),
    ];
    const rels: StudioRelationship[] = [
      {
        id: 'r1',
        groupId: 'g1',
        scenarioId: 's1',
        sourceEntityId: 'hk1',
        targetEntityId: 'ip1',
        type: 'Royalty / IP',
        annualAmount: 500000,
        currency: 'USD',
        verificationStatus: 'User entered',
        lastUpdated: '2026-12-19T00:00:00Z',
      },
    ];

    const risks = screenTaxRisks(entities, rels);
    expect(risks.some((r) => r.category === 'Dormant Entity')).toBe(true);
    expect(risks.some((r) => r.category === 'Hong Kong FSIE')).toBe(true);
    expect(risks.some((r) => r.category === 'IP / DEMPE' && r.severity === 'High')).toBe(true);
    expect(risks.every((r) => r.disclaimer === NOT_VERIFIED_LABEL)).toBe(true);
  });

  it('marks unverified cross-border WHT rows as NOT VERIFIED', () => {
    const entities = [
      makeEntity({ id: 'a', legalName: 'HK Co', jurisdiction: 'HK' }),
      makeEntity({ id: 'b', legalName: 'SG Co', jurisdiction: 'SG' }),
    ];
    const rels: StudioRelationship[] = [
      {
        id: 'r1',
        groupId: 'g1',
        scenarioId: 's1',
        sourceEntityId: 'a',
        targetEntityId: 'b',
        type: 'Dividend',
        annualAmount: 1000000,
        currency: 'USD',
        verificationStatus: 'User entered',
        lastUpdated: '2026-12-19T00:00:00Z',
      },
    ];
    const rows = buildWhtScreeningRows(entities, rels);
    expect(rows).toHaveLength(1);
    expect(rows[0].crossBorder).toBe(true);
    expect(rows[0].domesticRateStatus).toBe(NOT_VERIFIED_LABEL);
    expect(rows[0].treatyRateStatus).toBe(NOT_VERIFIED_LABEL);
  });

  it('screens Pillar Two EUR 750M 2-of-4-year threshold accurately', () => {
    const inScope = screenPillarTwoThreshold([
      { year: 2025, eurAmount: 800_000_000 },
      { year: 2024, eurAmount: 760_000_000 },
      { year: 2023, eurAmount: 600_000_000 },
      { year: 2022, eurAmount: 550_000_000 },
    ]);
    expect(inScope.preliminaryInScope).toBe(true);
    expect(inScope.yearsMeetingThreshold).toBe(2);

    const below = screenPillarTwoThreshold([
      { year: 2025, eurAmount: 780_000_000 },
      { year: 2024, eurAmount: 600_000_000 },
      { year: 2023, eurAmount: 500_000_000 },
      { year: 2022, eurAmount: 450_000_000 },
    ]);
    expect(below.preliminaryInScope).toBe(false);

    const insufficient = screenPillarTwoThreshold([
      { year: 2025, eurAmount: 600_000_000 },
      { year: 2024, eurAmount: null },
    ]);
    expect(insufficient.preliminaryInScope).toBeNull();
  });
});
