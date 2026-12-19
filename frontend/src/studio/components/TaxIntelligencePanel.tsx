import React, { useMemo, useState } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import {
  buildWhtScreeningRows,
  NOT_VERIFIED_LABEL,
  screenPillarTwoThreshold,
  screenTaxRisks,
} from '../engine/taxIntelligence';
import type { StudioEntity, StudioRelationship } from '../types';

interface TaxIntelligencePanelProps {
  entities: StudioEntity[];
  relationships: StudioRelationship[];
}

export const TaxIntelligencePanel: React.FC<TaxIntelligencePanelProps> = ({
  entities,
  relationships,
}) => {
  const [p2Years, setP2Years] = useState([
    { year: 2025, value: '' },
    { year: 2024, value: '' },
    { year: 2023, value: '' },
    { year: 2022, value: '' },
  ]);

  const riskFlags = useMemo(
    () => screenTaxRisks(entities, relationships),
    [entities, relationships]
  );

  const whtRows = useMemo(
    () => buildWhtScreeningRows(entities, relationships),
    [entities, relationships]
  );

  const pillarTwo = useMemo(
    () =>
      screenPillarTwoThreshold(
        p2Years.map((y) => ({
          year: y.year,
          eurAmount: y.value.trim() === '' ? null : Number(y.value),
        }))
      ),
    [p2Years]
  );

  const highCount = riskFlags.filter((f) => f.severity === 'High').length;
  const medCount = riskFlags.filter((f) => f.severity === 'Medium').length;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4" />
          {NOT_VERIFIED_LABEL}
        </div>
        <p className="mt-1">
          This screening module identifies factual risk triggers (substance gaps, dormant entities, IP/DEMPE, HK FSIE, cross-border WHT/TP flows, and Pillar Two threshold).
          No statutory tax rates or treaty rates are invented or assumed verified.
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Risk Triggers</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{riskFlags.length}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">High Severity</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-red-700">{highCount}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Medium Severity</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{medCount}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">WHT Flows Screened</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{whtRows.length}</div>
        </div>
      </div>

      {/* Pillar Two Preliminary Screener */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Pillar Two Preliminary Threshold Screener (EUR 750M · 2-of-4 Years)
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {p2Years.map((y, idx) => (
            <label key={y.year} className="text-xs text-slate-600">
              FY{y.year} Revenue (EUR)
              <input
                type="number"
                placeholder="e.g. 800000000"
                value={y.value}
                onChange={(e) =>
                  setP2Years((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                  )
                }
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
              />
            </label>
          ))}
        </div>
        <div className="mt-3 rounded bg-slate-50 px-3 py-2 text-xs text-slate-800">
          <strong>Result:</strong> {pillarTwo.statusLabel}{' '}
          <span className="text-slate-500">({pillarTwo.disclaimer})</span>
        </div>
      </div>

      {/* Risk Register */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
          <ShieldAlert className="h-4 w-4 text-slate-600" /> Tax Risk Register
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2">Severity</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2">Entity / Flow</th>
              <th className="px-3 py-2">Jur.</th>
              <th className="px-3 py-2">Assessment &amp; Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {riskFlags.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                  No risk triggers detected for the current group data.
                </td>
              </tr>
            ) : (
              riskFlags.map((flag) => (
                <tr key={flag.id}>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        flag.severity === 'High'
                          ? 'bg-red-100 text-red-800'
                          : flag.severity === 'Medium'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {flag.severity}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium">{flag.category}</td>
                  <td className="px-3 py-2">{flag.entityName}</td>
                  <td className="px-3 py-2">{flag.jurisdiction}</td>
                  <td className="px-3 py-2 text-slate-700">
                    <div>{flag.summary}</div>
                    <div className="mt-0.5 text-[10px] font-semibold text-amber-800">
                      Status: {flag.ruleStatus} · {flag.disclaimer}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* WHT & Treaty Matrix */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
          Payment-Level WHT &amp; Treaty Screening Matrix
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2">Payer → Recipient</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2 text-right">Gross Amount</th>
              <th className="px-3 py-2">Domestic Rate</th>
              <th className="px-3 py-2">Treaty Rate</th>
              <th className="px-3 py-2">Eligibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {whtRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                  No Dividend, Royalty/IP, Loan/Financing, or Services flows recorded.
                </td>
              </tr>
            ) : (
              whtRows.map((row) => (
                <tr key={row.relationshipId}>
                  <td className="px-3 py-2 font-medium">
                    {row.payerName} ({row.payerJurisdiction}) → {row.recipientName} ({row.recipientJurisdiction})
                  </td>
                  <td className="px-3 py-2">{row.paymentType}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.currency} {row.grossAmount.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-[10px] font-semibold text-amber-800">
                    {row.domesticRateStatus}
                  </td>
                  <td className="px-3 py-2 text-[10px] font-semibold text-amber-800">
                    {row.treatyRateStatus}
                  </td>
                  <td className="px-3 py-2">{row.eligibilityStatus}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
