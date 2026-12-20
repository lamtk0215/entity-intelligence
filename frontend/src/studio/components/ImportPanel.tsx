import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Upload } from 'lucide-react';
import {
  parseStructureFile,
  validateCandidates,
  type CandidateEntity,
  type CandidateRelationship,
  type ImportParseResult,
} from '../engine/importer';
import type { StudioEntity, StudioRelationship } from '../types';

interface ImportPanelProps {
  groupId: string;
  scenarioId: string;
  isDemo: boolean;
  lang?: 'en' | 'zh';
  onPublish: (entities: StudioEntity[], relationships: StudioRelationship[]) => Promise<void>;
  onPublishAsNewVersion?: (
    entities: StudioEntity[],
    relationships: StudioRelationship[],
    versionName: string
  ) => Promise<void>;
}

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const ImportPanel: React.FC<ImportPanelProps> = ({
  groupId,
  scenarioId,
  isDemo,
  lang = 'en',
  onPublish,
  onPublishAsNewVersion,
}) => {
  const [parsed, setParsed] = useState<ImportParseResult | null>(null);
  const [entities, setEntities] = useState<CandidateEntity[]>([]);
  const [relationships, setRelationships] = useState<CandidateRelationship[]>([]);
  const [versionName, setVersionName] = useState('');
  const [error, setError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const issues = useMemo(
    () => (parsed ? validateCandidates(entities, relationships) : []),
    [parsed, entities, relationships]
  );

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const result = await parseStructureFile(file);
      setParsed(result);
      setEntities(result.entities);
      setRelationships(result.relationships);
      const baseName = file.name.replace(/\.[^.]+$/, '');
      setVersionName(`${baseName} (${new Date().toISOString().slice(0, 10)})`);
    } catch (err) {
      setError(`Could not parse file: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handlePublish = async (asNewVersion = false) => {
    setPublishing(true);
    const now = new Date().toISOString();
    const activeEntities = entities.filter((e) => e.included);
    const idByName = new Map<string, string>();

    const finalEntities: StudioEntity[] = activeEntities.map((c) => {
      const id = makeId('ent');
      idByName.set(c.legalName.trim().toLowerCase(), id);
      return {
        id,
        groupId,
        scenarioId,
        legalName: c.legalName.trim(),
        jurisdiction: c.jurisdiction.trim().toUpperCase() || 'UNKNOWN',
        taxResidence: c.jurisdiction.trim().toUpperCase() || 'UNKNOWN',
        classification: c.classification,
        businessActivity: `Imported from ${c.sourceRef}`,
        status: c.status,
        headcount: c.headcount,
        annualRevenue: { amount: c.annualRevenue, currency: 'USD', financialYear: 2026 },
        annualExpenses: { amount: 0, currency: 'USD', financialYear: 2026 },
        totalAssets: { amount: 0, currency: 'USD', financialYear: 2026 },
        complianceCost: { amount: c.complianceCost, currency: 'USD', financialYear: 2026 },
        verificationStatus: c.verificationStatus,
        isDemo,
        lastUpdated: now,
      };
    });

    const finalRels: StudioRelationship[] = relationships
      .filter((r) => r.included)
      .map((r) => {
        const s = idByName.get(r.sourceName.trim().toLowerCase());
        const t = idByName.get(r.targetName.trim().toLowerCase());
        if (!s || !t) return null;
        return {
          id: makeId('rel'),
          groupId,
          scenarioId,
          sourceEntityId: s,
          targetEntityId: t,
          type: r.type,
          ownershipPct: r.ownershipPct,
          votingPct: r.ownershipPct,
          amount: r.amount,
          annualAmount: r.amount,
          currency: r.currency ?? 'USD',
          financialYear: 2026,
          verificationStatus: r.verificationStatus,
          isDemo,
          lastUpdated: now,
        } as StudioRelationship;
      })
      .filter((x): x is StudioRelationship => x !== null);

    if (asNewVersion && onPublishAsNewVersion) {
      const label = versionName.trim() || parsed?.fileName || 'New PDF Version';
      await onPublishAsNewVersion(finalEntities, finalRels, label);
    } else {
      await onPublish(finalEntities, finalRels);
    }
    setParsed(null);
    setEntities([]);
    setRelationships([]);
    setVersionName('');
    setPublishing(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === 'zh'
                ? '架構匯入與人工覆核（本地處理，包括 PDF）'
                : 'Structure Import & Human Verification (Local-Only, incl. PDF)'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {lang === 'zh' ? (
                <>
                  上載 <strong>.pdf</strong>、<strong>.xlsx</strong>、<strong>.csv</strong> 或 <strong>.json</strong>，系統會於瀏覽器本地解析公司與股權關係，並可<strong>更新目前版本</strong>或<strong>另存為新集團架構圖版本</strong>（可直接匯出新 Excel）。檔案不會上載至任何伺服器。
                </>
              ) : (
                <>
                  Upload <strong>.pdf</strong>, <strong>.xlsx</strong>, <strong>.csv</strong>, or <strong>.json</strong> files to extract candidate entities and relationships locally in your browser. Update the current version or save as a <strong>new Group Chart version</strong> (ready to export as Excel). No files leave your device.
                </>
              )}
            </p>
          </div>
          <button
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" /> {lang === 'zh' ? '選擇檔案 (PDF / Excel / CSV)' : 'Select File'}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.xlsx,.csv,.json,.png,.jpg,.jpeg"
            onChange={handleFile}
            className="hidden"
          />
        </div>
        {error && <div className="mt-3 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
      </div>

      {parsed && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <FileUp className="h-4 w-4 text-sky-600" />
              <span className="font-semibold">{parsed.fileName}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium">
                {parsed.fileType}
              </span>
              <span className="text-slate-500">
                {entities.filter((e) => e.included).length} {lang === 'zh' ? '間實體' : 'entities'} ·{' '}
                {relationships.filter((r) => r.included).length} {lang === 'zh' ? '條關聯' : 'relationships'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onPublishAsNewVersion && (
                <>
                  <input
                    type="text"
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    placeholder={lang === 'zh' ? '新版本名稱...' : 'New version name...'}
                    className="w-48 rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                  <button
                    disabled={publishing || issues.some((i) => i.severity === 'error')}
                    onClick={() => handlePublish(true)}
                    className="inline-flex items-center gap-1.5 rounded bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {publishing
                      ? lang === 'zh' ? '儲存中…' : 'Saving…'
                      : lang === 'zh' ? '另存為新架構圖版本' : 'Save as New Version'}
                  </button>
                </>
              )}
              {(entities.length > 0 || relationships.length > 0) && (
                <button
                  disabled={publishing || issues.some((i) => i.severity === 'error')}
                  onClick={() => handlePublish(false)}
                  className="inline-flex items-center gap-1.5 rounded bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {publishing
                    ? lang === 'zh' ? '更新中…' : 'Publishing…'
                    : lang === 'zh' ? '更新目前版本' : 'Update Current Version'}
                </button>
              )}
            </div>
          </div>

          {issues.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4" /> Validation Summary ({issues.length} issue{issues.length === 1 ? '' : 's'})
              </div>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-amber-800">
                {issues.map((issue, idx) => (
                  <li key={idx}>
                    <strong className={issue.severity === 'error' ? 'text-red-700' : ''}>
                      [{issue.severity.toUpperCase()} · {issue.code}]
                    </strong>{' '}
                    {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {entities.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                Candidate Entities (Verify before publishing)
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Include</th>
                    <th className="px-3 py-2">Legal Name</th>
                    <th className="px-3 py-2">Jurisdiction</th>
                    <th className="px-3 py-2">Classification</th>
                    <th className="px-3 py-2">Verification</th>
                    <th className="px-3 py-2">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entities.map((ent) => (
                    <tr key={ent.tempId}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={ent.included}
                          onChange={(e) =>
                            setEntities((prev) =>
                              prev.map((x) =>
                                x.tempId === ent.tempId ? { ...x, included: e.target.checked } : x
                              )
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-2 font-medium">{ent.legalName}</td>
                      <td className="px-3 py-2">{ent.jurisdiction || '—'}</td>
                      <td className="px-3 py-2">{ent.classification}</td>
                      <td className="px-3 py-2">
                        <select
                          value={ent.verificationStatus}
                          onChange={(e) =>
                            setEntities((prev) =>
                              prev.map((x) =>
                                x.tempId === ent.tempId
                                  ? { ...x, verificationStatus: e.target.value as CandidateEntity['verificationStatus'] }
                                  : x
                              )
                            )
                          }
                          className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="AI extracted">AI extracted</option>
                          <option value="Verified">Verified</option>
                          <option value="User entered">User entered</option>
                          <option value="Unresolved">Unresolved</option>
                          <option value="Rejected">Rejected</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-slate-500">{ent.sourceRef}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {relationships.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                Candidate Relationships
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Include</th>
                    <th className="px-3 py-2">From</th>
                    <th className="px-3 py-2">To</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2 text-right">Value</th>
                    <th className="px-3 py-2">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {relationships.map((rel) => (
                    <tr key={rel.tempId}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={rel.included}
                          onChange={(e) =>
                            setRelationships((prev) =>
                              prev.map((x) =>
                                x.tempId === rel.tempId ? { ...x, included: e.target.checked } : x
                              )
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-2 font-medium">{rel.sourceName}</td>
                      <td className="px-3 py-2">{rel.targetName}</td>
                      <td className="px-3 py-2">{rel.type}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {rel.type === 'Ownership'
                          ? `${rel.ownershipPct ?? '?'}%`
                          : `${rel.currency ?? 'USD'} ${(rel.amount ?? 0).toLocaleString()}`}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{rel.sourceRef}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
