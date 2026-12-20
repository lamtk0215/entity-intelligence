import React, { useMemo, useState } from 'react';
import { Calculator, Copy, Layers, SlidersHorizontal } from 'lucide-react';
import {
  assessRationalization,
  buildExitTaxChecklist,
  calculateFinancialImpact,
  DEFAULT_WEIGHTS,
  type ScoringWeights,
} from '../engine/rationalization';
import type { StudioEntity, StudioRelationship, StudioScenario } from '../types';

interface RationalizationPanelProps {
  entities: StudioEntity[];
  relationships: StudioRelationship[];
  scenarios: StudioScenario[];
  activeScenario: StudioScenario;
  onForkScenario: (name: string) => Promise<void>;
}

export const RationalizationPanel: React.FC<RationalizationPanelProps> = ({
  entities,
  relationships,
  scenarios,
  activeScenario,
  onForkScenario,
}) => {
  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_WEIGHTS);
  const [selectedJur, setSelectedJur] = useState<string>(entities[0]?.jurisdiction ?? 'HK');
  const [scenarioName, setScenarioName] = useState('Scenario A — Rationalized');
  const [annualSavings, setAnnualSavings] = useState(32000);
  const [oneOffCosts, setOneOffCosts] = useState(18000);
  const [savingsCurrency, setSavingsCurrency] = useState('USD');
  const [costsCurrency, setCostsCurrency] = useState('USD');

  const assessments = useMemo(
    () => assessRationalization(entities, relationships, weights),
    [entities, relationships, weights]
  );

  const checklist = useMemo(() => buildExitTaxChecklist(selectedJur), [selectedJur]);

  const financialImpact = useMemo(
    () => calculateFinancialImpact(annualSavings, oneOffCosts, savingsCurrency, costsCurrency),
    [annualSavings, oneOffCosts, savingsCurrency, costsCurrency]
  );

  const jurisdictions = useMemo(
    () => Array.from(new Set(entities.map((e) => e.jurisdiction))).sort(),
    [entities]
  );

  return (
    <div className="space-y-4">
      {/* Scenario Snapshot & Isolation */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Layers className="h-4 w-4 text-sky-600" />
            Scenario Studio — Active: {activeScenario.name} ({scenarios.length} version{scenarios.length === 1 ? '' : 's'})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="New scenario name"
              className="rounded border border-slate-300 px-2.5 py-1 text-xs"
            />
            <button
              onClick={() => onForkScenario(scenarioName.trim() || `Scenario ${scenarios.length}`)}
              className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" /> Fork Isolated Scenario
            </button>
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Forking creates an independent snapshot in IndexedDB. Modifying a scenario never overwrites the baseline Existing Structure.
        </p>
      </div>

      {/* Customizable Scoring Weights */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <SlidersHorizontal className="h-4 w-4 text-slate-600" /> Scoring Weights (Customizable)
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ['dormancy', 'Dormancy'],
              ['lowActivity', 'Zero Revenue'],
              ['zeroHeadcount', 'Zero Employees'],
              ['complianceBurden', 'Compliance Burden'],
            ] as Array<[keyof ScoringWeights, string]>
          ).map(([key, label]) => (
            <label key={key} className="text-xs text-slate-600">
              {label}: <strong className="tabular-nums text-slate-900">{weights[key]}</strong>
              <input
                type="range"
                min={0}
                max={60}
                value={weights[key]}
                onChange={(e) =>
                  setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                }
                className="mt-1 w-full"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Rationalization Scoring Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
          Entity Rationalization Scoring (Investigation Triggers — Not Automatic Liquidations)
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2">Entity</th>
              <th className="px-3 py-2">Jur.</th>
              <th className="px-3 py-2 text-right">Inefficiency</th>
              <th className="px-3 py-2 text-right">Feasibility</th>
              <th className="px-3 py-2">Recommendation</th>
              <th className="px-3 py-2">Rationale &amp; Missing Data</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {assessments.map((a) => (
              <tr key={a.entityId}>
                <td className="px-3 py-2 font-medium">{a.entityName}</td>
                <td className="px-3 py-2">{a.jurisdiction}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      a.inefficiencyScore >= 60
                        ? 'bg-red-100 text-red-800'
                        : a.inefficiencyScore >= 30
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {a.inefficiencyScore}/100
                  </span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums font-medium">
                  {a.feasibilityScore}/100
                </td>
                <td className="px-3 py-2 font-medium">{a.recommendation}</td>
                <td className="px-3 py-2 text-slate-600">
                  <div>{a.rationale}</div>
                  {a.missingData.length > 0 && (
                    <div className="mt-0.5 text-[10px] text-amber-800">
                      Missing: {a.missingData.join(', ')}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Financial Impact Calculator */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Calculator className="h-4 w-4 text-emerald-600" /> Restructuring Financial Impact Model
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="text-xs text-slate-600">
            Annual Recurring Savings
            <input
              type="number"
              value={annualSavings}
              onChange={(e) => setAnnualSavings(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
            />
          </label>
          <label className="text-xs text-slate-600">
            Savings Currency
            <input
              value={savingsCurrency}
              onChange={(e) => setSavingsCurrency(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
            />
          </label>
          <label className="text-xs text-slate-600">
            One-Off Restructuring Costs
            <input
              type="number"
              value={oneOffCosts}
              onChange={(e) => setOneOffCosts(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
            />
          </label>
          <label className="text-xs text-slate-600">
            Costs Currency
            <input
              value={costsCurrency}
              onChange={(e) => setCostsCurrency(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
            />
          </label>
        </div>
        <div className="mt-3 rounded bg-slate-50 p-3 text-xs">
          {financialImpact.blockedReason ? (
            <div className="font-semibold text-red-700">{financialImpact.blockedReason}</div>
          ) : (
            <div className="flex flex-wrap gap-6">
              <div>
                <span className="text-slate-500">Net First-Year Benefit: </span>
                <strong className="tabular-nums text-slate-900">
                  {financialImpact.currency} {financialImpact.netFirstYearBenefit?.toLocaleString()}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Payback Period: </span>
                <strong className="tabular-nums text-slate-900">
                  {financialImpact.paybackPeriodYears !== null
                    ? `${financialImpact.paybackPeriodYears} years`
                    : 'N/A'}
                </strong>
              </div>
            </div>
          )}
          <ul className="mt-1.5 list-disc pl-4 text-[11px] text-slate-500">
            {financialImpact.assumptions.map((ass, i) => (
              <li key={i}>{ass}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Exit Tax Checklist */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
          <span>Exit Tax &amp; Restructuring Checklist</span>
          <select
            value={selectedJur}
            onChange={(e) => setSelectedJur(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-normal"
          >
            {(jurisdictions.length ? jurisdictions : ['HK', 'SG', 'UK', 'AU', 'CN', 'US']).map((j) => (
              <option key={j} value={j}>{j}</option>
            ))}
          </select>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2">Checklist Item</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {checklist.map((c) => (
              <tr key={c.id}>
                <td className="px-3 py-2 font-medium">{c.category}</td>
                <td className="px-3 py-2 text-slate-700">{c.item}</td>
                <td className="px-3 py-2 text-[10px] font-semibold text-amber-800">{c.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
