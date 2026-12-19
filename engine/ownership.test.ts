import { describe, expect, it } from 'vitest';
import { analyzeOwnership } from '../frontend/src/studio/engine/ownership';
import type { StudioEntity, StudioRelationship } from '../frontend/src/studio/types';

const makeEntity = (id: string, legalName = id): StudioEntity => ({
  id,
  groupId: 'g1',
  scenarioId: 's1',
  legalName,
  jurisdiction: 'HK',
  taxResidence: 'HK',
  classification: 'Holding',
  businessActivity: 'Test',
  status: 'Active',
  headcount: 0,
  annualRevenue: { amount: 0, currency: 'USD', financialYear: 2026 },
  annualExpenses: { amount: 0, currency: 'USD', financialYear: 2026 },
  totalAssets: { amount: 0, currency: 'USD', financialYear: 2026 },
  complianceCost: { amount: 0, currency: 'USD', financialYear: 2026 },
  verificationStatus: 'Verified',
  lastUpdated: '2026-12-19T00:00:00Z',
});

const makeEdge = (
  id: string,
  sourceEntityId: string,
  targetEntityId: string,
  ownershipPct: number,
  votingPct?: number,
  effectiveStartDate?: string,
  effectiveEndDate?: string
): StudioRelationship => ({
  id,
  groupId: 'g1',
  scenarioId: 's1',
  sourceEntityId,
  targetEntityId,
  type: 'Ownership',
  ownershipPct,
  votingPct,
  effectiveStartDate,
  effectiveEndDate,
  verificationStatus: 'Verified',
  lastUpdated: '2026-12-19T00:00:00Z',
});

describe('Ownership Calculation Engine', () => {
  it('calculates 100% direct ownership accurately', () => {
    const analysis = analyzeOwnership(
      [makeEntity('A'), makeEntity('B')],
      [makeEdge('e1', 'A', 'B', 100)]
    );
    const ab = analysis.results.find((r) => r.fromEntityId === 'A' && r.toEntityId === 'B');
    expect(ab?.directOwnershipPct).toBe(100);
    expect(ab?.effectiveEconomicPct).toBe(100);
    expect(analysis.entitySummaries['B'].nonControllingInterestPct).toBe(0);
    expect(analysis.warnings).toHaveLength(0);
  });

  it('calculates indirect ownership chain 80% * 60% = 48%', () => {
    const analysis = analyzeOwnership(
      [makeEntity('A'), makeEntity('B'), makeEntity('C')],
      [makeEdge('e1', 'A', 'B', 80), makeEdge('e2', 'B', 'C', 60)]
    );
    const ac = analysis.results.find((r) => r.fromEntityId === 'A' && r.toEntityId === 'C');
    expect(ac?.directOwnershipPct).toBe(0);
    expect(ac?.effectiveEconomicPct).toBe(48);
    expect(ac?.paths).toHaveLength(1);
    expect(ac?.paths[0].nodeIds).toEqual(['A', 'B', 'C']);
  });

  it('aggregates multiple parallel paths without double counting', () => {
    // A -> B (60%) -> D (50%) = 30%
    // A -> C (40%) -> D (50%) = 20%
    // Total A -> D = 50%
    const analysis = analyzeOwnership(
      [makeEntity('A'), makeEntity('B'), makeEntity('C'), makeEntity('D')],
      [
        makeEdge('e1', 'A', 'B', 60),
        makeEdge('e2', 'B', 'D', 50),
        makeEdge('e3', 'A', 'C', 40),
        makeEdge('e4', 'C', 'D', 50),
      ]
    );
    const ad = analysis.results.find((r) => r.fromEntityId === 'A' && r.toEntityId === 'D');
    expect(ad?.effectiveEconomicPct).toBe(50);
    expect(ad?.paths).toHaveLength(2);
  });

  it('separates voting percentage from economic ownership', () => {
    const analysis = analyzeOwnership(
      [makeEntity('A'), makeEntity('B')],
      [makeEdge('e1', 'A', 'B', 40, 75)]
    );
    const ab = analysis.results.find((r) => r.fromEntityId === 'A' && r.toEntityId === 'B');
    expect(ab?.directOwnershipPct).toBe(40);
    expect(ab?.directVotingPct).toBe(75);
  });

  it('detects circular ownership and flags warning', () => {
    const analysis = analyzeOwnership(
      [makeEntity('A'), makeEntity('B'), makeEntity('C')],
      [
        makeEdge('e1', 'A', 'B', 100),
        makeEdge('e2', 'B', 'C', 100),
        makeEdge('e3', 'C', 'A', 10),
      ]
    );
    expect(analysis.cycles.length).toBeGreaterThan(0);
    expect(analysis.warnings.some((w) => w.code === 'CIRCULAR_OWNERSHIP')).toBe(true);
  });

  it('flags direct incoming ownership exceeding 100%', () => {
    const analysis = analyzeOwnership(
      [makeEntity('A'), makeEntity('B'), makeEntity('C')],
      [makeEdge('e1', 'A', 'C', 60), makeEdge('e2', 'B', 'C', 55)]
    );
    expect(analysis.warnings.some((w) => w.code === 'OVER_100_DIRECT')).toBe(true);
  });

  it('filters ownership edges by effective date', () => {
    const analysis = analyzeOwnership(
      [makeEntity('A'), makeEntity('B')],
      [makeEdge('e1', 'A', 'B', 100, 100, '2026-06-01')],
      '2026-01-01'
    );
    expect(analysis.results).toHaveLength(0);
  });
});
