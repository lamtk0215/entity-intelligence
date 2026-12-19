import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { StudioEntity, StudioGroup, StudioRelationship, StudioScenario } from '../types';
import { analyzeOwnership } from './ownership';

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

  // 6. Data Validation & Warnings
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
    head: [['Legal Name', 'Jurisdiction', 'Classification', 'Status', 'Headcount', 'Revenue', 'Compliance Cost']],
    body: entities.map((e) => [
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
