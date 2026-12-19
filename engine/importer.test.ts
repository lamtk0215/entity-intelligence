import { describe, expect, it } from 'vitest';
import { parseCsvOrXlsxRows, validateCandidates } from '../frontend/src/studio/engine/importer';

describe('Structure Import Parser & Validator', () => {
  it('parses entities and ownership relationships from tabular rows', () => {
    const res = parseCsvOrXlsxRows(
      [
        { 'Legal Name': 'Parent Co', Jurisdiction: 'HK', Classification: 'Holding', Status: 'Active', Headcount: 5 },
        { 'Legal Name': 'Sub Co', Jurisdiction: 'SG', Classification: 'Trading', Status: 'Active', Headcount: 10 },
        { From: 'Parent Co', To: 'Sub Co', Type: 'Ownership', 'Ownership %': 100 },
      ],
      'test.csv',
      'CSV'
    );
    expect(res.entities).toHaveLength(2);
    expect(res.relationships).toHaveLength(1);
    expect(res.issues).toHaveLength(0);
  });

  it('flags missing jurisdiction and duplicate entities', () => {
    const issues = validateCandidates(
      [
        {
          tempId: '1',
          legalName: 'Alpha Ltd',
          jurisdiction: '',
          classification: 'Holding',
          status: 'Active',
          headcount: 0,
          annualRevenue: 0,
          complianceCost: 0,
          verificationStatus: 'AI extracted',
          sourceRef: 'row 2',
          included: true,
        },
        {
          tempId: '2',
          legalName: 'Alpha Ltd',
          jurisdiction: 'HK',
          classification: 'Holding',
          status: 'Active',
          headcount: 0,
          annualRevenue: 0,
          complianceCost: 0,
          verificationStatus: 'AI extracted',
          sourceRef: 'row 3',
          included: true,
        },
      ],
      []
    );
    expect(issues.some((i) => i.code === 'MISSING_JURISDICTION')).toBe(true);
    expect(issues.some((i) => i.code === 'DUPLICATE_ENTITY')).toBe(true);
  });

  it('flags circular ownership during import validation', () => {
    const res = parseCsvOrXlsxRows(
      [
        { 'Legal Name': 'A', Jurisdiction: 'HK' },
        { 'Legal Name': 'B', Jurisdiction: 'SG' },
        { From: 'A', To: 'B', Type: 'Ownership', 'Ownership %': 100 },
        { From: 'B', To: 'A', Type: 'Ownership', 'Ownership %': 10 },
      ],
      'cycle.xlsx',
      'XLSX'
    );
    expect(res.issues.some((i) => i.code === 'CROSS_SHAREHOLDING' || i.code === 'CIRCULAR_OWNERSHIP')).toBe(true);
  });

  it('flags invalid relationship target names', () => {
    const res = parseCsvOrXlsxRows(
      [
        { 'Legal Name': 'Parent', Jurisdiction: 'UK' },
        { From: 'Parent', To: 'Ghost Co', Type: 'Ownership', 'Ownership %': 100 },
      ],
      'bad.csv',
      'CSV'
    );
    expect(res.issues.some((i) => i.code === 'INVALID_TARGET')).toBe(true);
  });
});
