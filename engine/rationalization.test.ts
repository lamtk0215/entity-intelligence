import { describe, expect, it } from 'vitest';
import {
  assessRationalization,
  buildExitTaxChecklist,
  calculateFinancialImpact,
} from '../frontend/src/studio/engine/rationalization';
import type { StudioEntity } from '../frontend/src/studio/types';

const makeEntity = (partial: Partial<StudioEntity> & { id: string; legalName: string }): StudioEntity => ({
  groupId: 'g1',
  scenarioId: 's1',
  jurisdiction: 'HK',
  taxResidence: 'HK',
  classification: 'Trading',
  businessActivity: 'Test',
  status: 'Active',
  headcount: 10,
  annualRevenue: { amount: 1_000_000, currency: 'USD', financialYear: 2026 },
  annualExpenses: { amount: 800_000, currency: 'USD', financialYear: 2026 },
  totalAssets: { amount: 500_000, currency: 'USD', financialYear: 2026 },
  complianceCost: { amount: 20_000, currency: 'USD', financialYear: 2026 },
  verificationStatus: 'User entered',
  lastUpdated: '2026-12-19T00:00:00Z',
  ...partial,
});

describe('Rationalization & Financial Modeling Engine', () => {
  it('scores dormant zero-revenue entity as high inefficiency and recommends Strike off', () => {
    const res = assessRationalization(
      [
        makeEntity({
          id: 'd1',
          legalName: 'Dormant Co',
          status: 'Dormant',
          classification: 'Dormant',
          headcount: 0,
          annualRevenue: { amount: 0, currency: 'USD', financialYear: 2026 },
        }),
      ],
      []
    );
    expect(res[0].inefficiencyScore).toBe(100);
    expect(res[0].feasibilityScore).toBe(100);
    expect(res[0].recommendation).toBe('Strike off');
  });

  it('calculates net first-year benefit and payback period accurately', () => {
    const impact = calculateFinancialImpact(50_000, 100_000, 'USD', 'USD');
    expect(impact.netFirstYearBenefit).toBe(-50_000);
    expect(impact.paybackPeriodYears).toBe(2);
  });

  it('blocks consolidated calculation on currency mismatch', () => {
    const impact = calculateFinancialImpact(50_000, 100_000, 'USD', 'GBP');
    expect(impact.netFirstYearBenefit).toBeNull();
    expect(impact.blockedReason).toContain('Currency mismatch');
  });

  it('returns null payback when annual recurring savings <= 0', () => {
    const impact = calculateFinancialImpact(0, 50_000, 'USD', 'USD');
    expect(impact.paybackPeriodYears).toBeNull();
  });

  it('builds jurisdiction-tagged exit tax checklist', () => {
    const list = buildExitTaxChecklist('HK');
    expect(list.length).toBeGreaterThanOrEqual(8);
    expect(list.some((i) => i.category === 'Stamp Duty')).toBe(true);
  });
});
