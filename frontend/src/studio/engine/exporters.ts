import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StudioEntity, StudioGroup, StudioRelationship, StudioScenario } from '../types';
import { analyzeOwnership } from './ownership';
import { buildWhtScreeningRows, NOT_VERIFIED_LABEL, screenTaxRisks } from './taxIntelligence';
import { assessRationalization } from './rationalization';

export function exportStudioWorkbook(
  group: StudioGroup,
  scenario: StudioScenario,
  entities: StudioEntity[],
  relationships: StudioRelationship[]
): void {
  const wb = XLSX.utils.book_new();
  const analysis = analyzeOwnership(entities, relationships);
  const nameOf = (id: string) => entities.find((e) => e.id === id)?.legalName ?? id;

  // 1. Group Summary
  const summaryRows = [
    ['Group Name', group.name],
    ['Scenario', scenario.name],
    ['Demo Data Flag', group.isDemo ? group.demoLabel ?? 'DEMO DATA' : 'User Data'],
    ['Entity Count', entities.length],
    ['Jurisdiction Count', new Set(entities.map((e) => e.jurisdiction)).size],
    ['Relationship Count', relationships.length],
    ['Ownership Warnings', analysis.warnings.length],
    ['Exported At', new Date().toISOString()],
    ['Disclaimer', 'Local-first MVP workbook. Unverified tax rules require professional research.'],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Group Summary');

  // 2. Entity Register
  const entityRows = entities.map((e) => ({
    ID: e.id,
    'Entity Code': e.entityCode ?? '',
    'Legal Name': e.legalName,
    Jurisdiction: e.jurisdiction,
    'Tax Residence': e.taxResidence,
    Classification: e.classification,
    Status: e.status,
    Headcount: e.headcount,
    'Revenue Amount': e.annualRevenue.amount,
    'Revenue Currency': e.annualRevenue.currency,
    'Compliance Cost': e.complianceCost.amount,
    'Financial Year': e.annualRevenue.financialYear,
    'Business Activity': e.businessActivity,
    Verification: e.verificationStatus,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(entityRows), 'Entity Register');

  // 3. Ownership (Direct)
  const directOwn = relationships
    .filter((r) => r.type === 'Ownership')
    .map((r) => ({
      ID: r.id,
      Parent: nameOf(r.sourceEntityId),
      Subsidiary: nameOf(r.targetEntityId),
      'Direct Ownership %': r.ownershipPct ?? '',
      'Voting %': r.votingPct ?? r.ownershipPct ?? '',
      Verification: r.verificationStatus,
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(directOwn), 'Ownership');

  // 4. Indirect Ownership
  const indirectRows = analysis.results
    .filter((r) => r.paths.some((p) => p.nodeIds.length > 2))
    .map((r) => ({
      From: nameOf(r.fromEntityId),
      To: nameOf(r.toEntityId),
      'Direct %': r.directOwnershipPct,
      'Effective Economic %': r.effectiveEconomicPct,
      Paths: r.paths.map((p) => `${p.nodeIds.map(nameOf).join(' -> ')} (${p.pathPct}%)`).join(' | '),
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(indirectRows), 'Indirect Ownership');

  // 5. Intercompany Flows
  const flowRows = relationships
    .filter((r) => r.type !== 'Ownership')
    .map((r) => ({
      ID: r.id,
      From: nameOf(r.sourceEntityId),
      To: nameOf(r.targetEntityId),
      Type: r.type,
      Amount: r.amount ?? '',
      'Annual Amount': r.annualAmount ?? '',
      Currency: r.currency ?? '',
      'Financial Year': r.financialYear ?? '',
      'Gross/Net': r.grossOrNet ?? '',
      Description: r.description ?? '',
      Verification: r.verificationStatus,
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flowRows), 'Intercompany Flows');

  // 6. Operational Data
  const opsRows = entities.map((e) => ({
    ID: e.id,
    'Legal Name': e.legalName,
    Jurisdiction: e.jurisdiction,
    Headcount: e.headcount,
    Revenue: `${e.annualRevenue.currency} ${e.annualRevenue.amount}`,
    Expenses: `${e.annualExpenses.currency} ${e.annualExpenses.amount}`,
    Assets: `${e.totalAssets.currency} ${e.totalAssets.amount}`,
    'Compliance Cost': `${e.complianceCost.currency} ${e.complianceCost.amount}`,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(opsRows), 'Operational Data');

  // 7. IP Register
  const ipRows = entities
    .filter((e) => e.classification === 'Intellectual Property Holding' || Boolean(e.ipOwnership))
    .map((e) => ({
      'Legal Name': e.legalName,
      Jurisdiction: e.jurisdiction,
      'IP Ownership': e.ipOwnership ?? 'Not specified',
      Headcount: e.headcount,
      Status: NOT_VERIFIED_LABEL,
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(ipRows.length ? ipRows : [{ Note: 'No IP-holding entities flagged.' }]),
    'IP Register'
  );

  // 8. WHT & Treaty
  const whtRows = buildWhtScreeningRows(entities, relationships).map((w) => ({
    Payer: w.payerName,
    'Payer Jur.': w.payerJurisdiction,
    Recipient: w.recipientName,
    'Recipient Jur.': w.recipientJurisdiction,
    Type: w.paymentType,
    'Gross Amount': w.grossAmount,
    Currency: w.currency,
    'Domestic Rate': w.domesticRateStatus,
    'Treaty Rate': w.treatyRateStatus,
    Eligibility: w.eligibilityStatus,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(whtRows.length ? whtRows : [{ Note: 'No WHT-relevant flows.' }]),
    'WHT & Treaty'
  );

  // 9. Risk Register
  const riskRows = screenTaxRisks(entities, relationships).map((f) => ({
    Severity: f.severity,
    Category: f.category,
    Entity: f.entityName,
    Jurisdiction: f.jurisdiction,
    Summary: f.summary,
    Status: f.ruleStatus,
    Disclaimer: f.disclaimer,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(riskRows.length ? riskRows : [{ Note: 'No risk triggers detected.' }]),
    'Risk Register'
  );

  // 10. Rationalization Assessment
  const ratRows = assessRationalization(entities, relationships).map((a) => ({
    Entity: a.entityName,
    Jurisdiction: a.jurisdiction,
    'Inefficiency Score': a.inefficiencyScore,
    'Feasibility Score': a.feasibilityScore,
    Recommendation: a.recommendation,
    Rationale: a.rationale,
    'Missing Data': a.missingData.join('; '),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ratRows), 'Rationalization');

  // 11. Data Validation & Warnings
  const warnRows = analysis.warnings.map((w) => ({
    Code: w.code,
    Message: w.message,
    Entities: w.entityIds.map(nameOf).join(', '),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(warnRows.length ? warnRows : [{ Code: 'OK', Message: 'No ownership validation warnings detected.' }]),
    'Data Validation'
  );

  // 12. Assumptions
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Assumption / Limitation'],
      ['Local-first MVP workbook generated in the browser without external AI APIs or cloud databases.'],
      ['Unverified tax rates and treaty eligibility are explicitly marked NOT VERIFIED — PROFESSIONAL RESEARCH REQUIRED.'],
      ['Pillar Two threshold screening is preliminary only and NOT a full GloBE calculation.'],
      ['Exit tax and restructuring feasibility scores are investigation triggers, not automated legal recommendations.'],
    ]),
    'Assumptions'
  );

  const safeName = group.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  XLSX.writeFile(wb, `${safeName}_${scenario.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.xlsx`);
}

export function exportStudioPdf(
  group: StudioGroup,
  scenario: StudioScenario,
  entities: StudioEntity[],
  relationships: StudioRelationship[]
): void {
  const doc = new jsPDF({ orientation: 'landscape' });
  const analysis = analyzeOwnership(entities, relationships);
  const nameOf = (id: string) => entities.find((e) => e.id === id)?.legalName ?? id;

  doc.setFontSize(16);
  doc.text(`Entity Rationalization Studio — ${group.name}`, 14, 16);
  doc.setFontSize(10);
  doc.text(`Scenario: ${scenario.name}  |  Exported: ${new Date().toISOString().slice(0, 10)}`, 14, 23);
  if (group.isDemo) {
    doc.setTextColor(180, 60, 0);
    doc.text(group.demoLabel ?? 'DEMO DATA — FICTIONAL — NOT FOR TAX RELIANCE', 14, 29);
    doc.setTextColor(0, 0, 0);
  }

  autoTable(doc, {
    startY: group.isDemo ? 34 : 29,
    head: [['Entity Code', 'Legal Name', 'Jurisdiction', 'Classification', 'Status', 'Headcount', 'Revenue', 'Compliance Cost']],
    body: entities.map((e) => [
      e.entityCode ?? '',
      e.legalName,
      e.jurisdiction,
      e.classification,
      e.status,
      String(e.headcount),
      `${e.annualRevenue.currency} ${e.annualRevenue.amount.toLocaleString()}`,
      `${e.complianceCost.currency} ${e.complianceCost.amount.toLocaleString()}`,
    ]),
    styles: { fontSize: 8 },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  doc.setFontSize(11);
  doc.text('Ownership & Key Warnings', 14, nextY + 10);
  autoTable(doc, {
    startY: nextY + 14,
    head: [['From', 'To', 'Type', 'Ownership % / Amount', 'Verification']],
    body: relationships.map((r) => [
      nameOf(r.sourceEntityId),
      nameOf(r.targetEntityId),
      r.type,
      r.type === 'Ownership'
        ? `${r.ownershipPct ?? 'N/A'}%`
        : `${r.currency ?? ''} ${(r.annualAmount ?? r.amount ?? 0).toLocaleString()}`,
      r.verificationStatus,
    ]),
    styles: { fontSize: 7.5 },
  });

  if (analysis.warnings.length > 0) {
    const warnY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 160;
    doc.setTextColor(160, 0, 0);
    doc.text(`Ownership Warnings (${analysis.warnings.length}):`, 14, warnY + 10);
    doc.setTextColor(0, 0, 0);
    analysis.warnings.slice(0, 5).forEach((w, i) => {
      doc.text(`- [${w.code}] ${w.message}`, 14, warnY + 16 + i * 5);
    });
  }

  const safeName = group.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  doc.save(`${safeName}_summary.pdf`);
}
