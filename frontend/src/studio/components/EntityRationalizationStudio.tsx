import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Connection,
  type Edge,
  type Node,
  MarkerType,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertTriangle,
  Building2,
  CheckSquare,
  Download,
  FileSpreadsheet,
  FileText,
  GitFork,
  LayoutDashboard,
  Link2,
  Mic,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { studioDb } from '../db/indexedDb';
import { createGlobalHorizonDemo, DEMO_GROUP_ID, DEMO_LABEL } from '../data/demoGlobalHorizon';
import { analyzeOwnership } from '../engine/ownership';
import { exportStudioPdf, exportStudioWorkbook } from '../engine/exporters';
import { parseGroupChartCommand, type ParsedChartCommand } from '../engine/commandParser';
import { ImportPanel } from './ImportPanel';
import { TaxIntelligencePanel } from './TaxIntelligencePanel';
import { RationalizationPanel } from './RationalizationPanel';
import { ImplementationPanel } from './ImplementationPanel';
import { loadStudioLang, saveStudioLang, STUDIO_I18N, type StudioLang } from '../i18n';
import {
  convertCurrency,
  FALLBACK_FX_RATES,
  fetchLiveFxRates,
  loadReportingCurrency,
  saveReportingCurrency,
  SUPPORTED_CURRENCIES,
  type FxRateSnapshot,
} from '../engine/fxRates';
import type {
  EntityClassification,
  EntityStatus,
  RelationshipType,
  StudioBackupPayload,
  StudioEntity,
  StudioGroup,
  StudioLayout,
  StudioRelationship,
  StudioScenario,
} from '../types';

type StudioTab = 'overview' | 'structure' | 'entities' | 'relationships' | 'import' | 'tax' | 'rationalize' | 'implementation' | 'reports' | 'settings';
type ChartMode = 'ownership' | 'flows' | 'risk';

const CLASSIFICATIONS: EntityClassification[] = [
  'Holding',
  'Trading',
  'Manufacturing',
  'Distribution',
  'Intellectual Property Holding',
  'Research & Development',
  'Services',
  'Financing / Treasury',
  'Procurement',
  'Regional Headquarters',
  'Dormant',
  'SPV',
  'Partnership',
  'Branch',
  'Other',
];

const REL_TYPES: RelationshipType[] = [
  'Ownership',
  'Trade',
  'Services',
  'Royalty / IP',
  'Dividend',
  'Loan / Financing',
  'Guarantee',
  'Other',
];

const STATUS_OPTIONS: EntityStatus[] = ['Active', 'Dormant', 'In Liquidation', 'Struck Off', 'Proposed'];

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const EntityRationalizationStudio: React.FC<{ onBackToAtlas?: () => void }> = ({
  onBackToAtlas,
}) => {
  const [tab, setTab] = useState<StudioTab>('overview');
  const [lang, setLang] = useState<StudioLang>(() => loadStudioLang());
  const t = STUDIO_I18N[lang];
  const toggleLang = (next: StudioLang) => {
    setLang(next);
    saveStudioLang(next);
  };
  const [reportingCurrency, setReportingCurrency] = useState<string>(() => loadReportingCurrency());
  const [fxSnapshot, setFxSnapshot] = useState<FxRateSnapshot>({
    base: 'USD',
    rates: { ...FALLBACK_FX_RATES },
    source: 'fallback',
    updatedAt: '',
  });
  const handleChangeReportingCurrency = (next: string) => {
    setReportingCurrency(next);
    saveReportingCurrency(next);
  };
  useEffect(() => {
    let active = true;
    fetchLiveFxRates().then((snap) => {
      if (active) setFxSnapshot(snap);
    });
    return () => {
      active = false;
    };
  }, []);
  const [chartMode, setChartMode] = useState<ChartMode>('ownership');
  const [groups, setGroups] = useState<StudioGroup[]>([]);
  const [scenarios, setScenarios] = useState<StudioScenario[]>([]);
  const [entities, setEntities] = useState<StudioEntity[]>([]);
  const [relationships, setRelationships] = useState<StudioRelationship[]>([]);
  const [layouts, setLayouts] = useState<StudioLayout[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>('');
  const [activeScenarioId, setActiveScenarioId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [jurisdictionFilter, setJurisdictionFilter] = useState('ALL');
  const [rfNodes, setRfNodes] = useState<Node[]>([]);
  const [quickCmd, setQuickCmd] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [pendingCmd, setPendingCmd] = useState<ParsedChartCommand | null>(null);

  // Simple entity form state
  const [newEntityName, setNewEntityName] = useState('');
  const [newEntityJur, setNewEntityJur] = useState('HK');
  const [newEntityClass, setNewEntityClass] = useState<EntityClassification>('Trading');
  const [newEntityStatus, setNewEntityStatus] = useState<EntityStatus>('Active');
  const [newEntityHeadcount, setNewEntityHeadcount] = useState(0);
  const [newEntityRevenue, setNewEntityRevenue] = useState(0);
  const [newEntityCompliance, setNewEntityCompliance] = useState(0);

  // Simple relationship form state
  const [relSource, setRelSource] = useState('');
  const [relTarget, setRelTarget] = useState('');
  const [relType, setRelType] = useState<RelationshipType>('Ownership');
  const [relPct, setRelPct] = useState(100);
  const [relAmount, setRelAmount] = useState(0);
  const [relCurrency, setRelCurrency] = useState('USD');
  const [relDesc, setRelDesc] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const reloadFromDb = useCallback(async () => {
    const data = await studioDb.loadAll();
    setGroups(data.groups);
    setScenarios(data.scenarios);
    setEntities(data.entities);
    setRelationships(data.relationships);
    setLayouts(data.layouts);
    if (data.groups.length > 0 && !data.groups.some((g) => g.id === activeGroupId)) {
      const g = data.groups[0];
      setActiveGroupId(g.id);
      const s = data.scenarios.find((sc) => sc.groupId === g.id);
      if (s) setActiveScenarioId(s.id);
    }
    setLoading(false);
  }, [activeGroupId]);

  useEffect(() => {
    void reloadFromDb();
  }, [reloadFromDb]);

  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? groups[0];
  const activeScenario =
    scenarios.find((s) => s.id === activeScenarioId && s.groupId === activeGroup?.id) ??
    scenarios.find((s) => s.groupId === activeGroup?.id);

  const groupEntities = useMemo(
    () =>
      entities.filter(
        (e) =>
          e.groupId === activeGroup?.id &&
          e.scenarioId === activeScenario?.id
      ),
    [entities, activeGroup?.id, activeScenario?.id]
  );

  const groupRelationships = useMemo(
    () =>
      relationships.filter(
        (r) =>
          r.groupId === activeGroup?.id &&
          r.scenarioId === activeScenario?.id
      ),
    [relationships, activeGroup?.id, activeScenario?.id]
  );

  const ownershipAnalysis = useMemo(
    () => analyzeOwnership(groupEntities, groupRelationships),
    [groupEntities, groupRelationships]
  );

  const jurisdictions = useMemo(
    () => Array.from(new Set(groupEntities.map((e) => e.jurisdiction))).sort(),
    [groupEntities]
  );

  const filteredEntities = useMemo(
    () =>
      groupEntities.filter((e) => {
        if (jurisdictionFilter !== 'ALL' && e.jurisdiction !== jurisdictionFilter) return false;
        if (
          search.trim() &&
          !`${e.legalName} ${e.jurisdiction} ${e.classification}`
            .toLowerCase()
            .includes(search.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [groupEntities, jurisdictionFilter, search]
  );

  // Sync React Flow nodes when scenario entities/mode/layout change
  useEffect(() => {
    const layout = layouts.find((l) => l.scenarioId === activeScenario?.id);
    const nextNodes: Node[] = filteredEntities.map((entity, idx) => {
      const pos = layout?.positions[entity.id] ?? {
        x: (idx % 4) * 260 + 40,
        y: Math.floor(idx / 4) * 140 + 40,
      };
      const isDormant = entity.status === 'Dormant' || entity.classification === 'Dormant';
      const hasZeroHeadcount = entity.headcount === 0 && entity.classification !== 'Holding';
      const borderColor =
        chartMode === 'risk'
          ? isDormant
            ? '#dc2626'
            : hasZeroHeadcount
              ? '#d97706'
              : '#16a34a'
          : isDormant
            ? '#94a3b8'
            : '#1e3a5f';

      return {
        id: entity.id,
        position: pos,
        data: {
          label: (
            <div className="text-left leading-tight">
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <span>{entity.jurisdiction}</span>
                <span>{entity.status}</span>
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-900">{entity.legalName}</div>
              <div className="mt-0.5 text-[10px] text-slate-600">
                {entity.classification} · {entity.headcount} emp
              </div>
            </div>
          ),
        },
        style: {
          width: 210,
          borderRadius: 8,
          border: `2px solid ${borderColor}`,
          background: connectSourceId === entity.id ? '#eff6ff' : '#ffffff',
          padding: 8,
        },
      };
    });
    setRfNodes(nextNodes);
  }, [filteredEntities, layouts, activeScenario?.id, chartMode, connectSourceId]);

  const rfEdges: Edge[] = useMemo(() => {
    const visibleIds = new Set(filteredEntities.map((e) => e.id));
    return groupRelationships
      .filter((r) => visibleIds.has(r.sourceEntityId) && visibleIds.has(r.targetEntityId))
      .filter((r) => (chartMode === 'flows' ? r.type !== 'Ownership' : chartMode === 'ownership' ? r.type === 'Ownership' : true))
      .map((r) => ({
        id: r.id,
        type: 'step',
        source: r.sourceEntityId,
        target: r.targetEntityId,
        label:
          r.type === 'Ownership'
            ? `${r.ownershipPct ?? '?'}%`
            : `${r.type}${r.annualAmount ? ` (${r.currency ?? 'USD'} ${(r.annualAmount / 1_000_000).toFixed(1)}M)` : ''}`,
        markerEnd: { type: MarkerType.ArrowClosed },
        style: {
          stroke: r.type === 'Ownership' ? '#1e3a5f' : r.type === 'Royalty / IP' ? '#7c3aed' : '#2563eb',
          strokeWidth: r.type === 'Ownership' ? 2 : 1.5,
        },
        labelStyle: { fontSize: 10, fill: '#0f172a', fontWeight: 600 },
      }));
  }, [groupRelationships, filteredEntities, chartMode]);

  const handleNodeDragStop = useCallback((_: MouseEvent | TouchEvent, node: Node) => {
    setRfNodes((nds) => nds.map((n) => (n.id === node.id ? { ...n, position: node.position } : n)));
  }, []);

  const handleSaveLayout = async () => {
    if (!activeScenario) return;
    const positions: Record<string, { x: number; y: number }> = {};
    for (const n of rfNodes) {
      positions[n.id] = { x: Math.round(n.position.x), y: Math.round(n.position.y) };
    }
    const layout: StudioLayout = {
      scenarioId: activeScenario.id,
      positions,
      updatedAt: new Date().toISOString(),
    };
    await studioDb.saveLayout(layout);
    setLayouts((prev) => [...prev.filter((l) => l.scenarioId !== activeScenario.id), layout]);
    setStatusMsg('Chart layout saved locally in IndexedDB.');
  };

  const handleConnect = async (conn: Connection) => {
    if (!conn.source || !conn.target || !activeGroup || !activeScenario) return;
    const newRel: StudioRelationship = {
      id: makeId('rel'),
      groupId: activeGroup.id,
      scenarioId: activeScenario.id,
      sourceEntityId: conn.source,
      targetEntityId: conn.target,
      type: chartMode === 'flows' ? 'Services' : 'Ownership',
      ownershipPct: chartMode === 'flows' ? undefined : 100,
      votingPct: chartMode === 'flows' ? undefined : 100,
      financialYear: 2026,
      verificationStatus: 'User entered',
      lastUpdated: new Date().toISOString(),
    };
    await studioDb.saveRelationship(newRel);
    setRelationships((prev) => [...prev, newRel]);
    setStatusMsg(`Created ${newRel.type} link.`);
  };

  const handleNodeClick = async (_: React.MouseEvent, node: Node) => {
    if (!connectSourceId) return;
    if (connectSourceId === node.id) {
      setConnectSourceId(null);
      return;
    }
    await handleConnect({ source: connectSourceId, target: node.id, sourceHandle: null, targetHandle: null });
    setConnectSourceId(null);
  };

  const handleLoadDemo = async () => {
    const bundle = createGlobalHorizonDemo();
    await studioDb.loadBundle(bundle);
    setActiveGroupId(DEMO_GROUP_ID);
    setActiveScenarioId(bundle.scenario.id);
    await reloadFromDb();
    setStatusMsg('Loaded fictional GLOBAL HORIZON GROUP demo data.');
  };

  const handleCreateUserGroup = async () => {
    const now = new Date().toISOString();
    const g: StudioGroup = {
      id: makeId('grp'),
      name: 'New Corporate Group',
      reportingCurrency: 'USD',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    const s: StudioScenario = {
      id: makeId('scn'),
      groupId: g.id,
      name: 'Existing Structure',
      isBaseline: true,
      createdAt: now,
      updatedAt: now,
    };
    await studioDb.saveGroup(g);
    await studioDb.saveScenario(s);
    setGroups((prev) => [...prev, g]);
    setScenarios((prev) => [...prev, s]);
    setActiveGroupId(g.id);
    setActiveScenarioId(s.id);
    setStatusMsg('Created blank local group.');
  };

  const handleAddEntity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEntityName.trim() || !activeGroup || !activeScenario) return;
    const entity: StudioEntity = {
      id: makeId('ent'),
      groupId: activeGroup.id,
      scenarioId: activeScenario.id,
      legalName: newEntityName.trim(),
      jurisdiction: newEntityJur.trim().toUpperCase(),
      taxResidence: newEntityJur.trim().toUpperCase(),
      classification: newEntityClass,
      businessActivity: `${newEntityClass} operations`,
      status: newEntityStatus,
      headcount: Number(newEntityHeadcount) || 0,
      annualRevenue: { amount: Number(newEntityRevenue) || 0, currency: 'USD', financialYear: 2026 },
      annualExpenses: { amount: 0, currency: 'USD', financialYear: 2026 },
      totalAssets: { amount: 0, currency: 'USD', financialYear: 2026 },
      complianceCost: { amount: Number(newEntityCompliance) || 0, currency: 'USD', financialYear: 2026 },
      verificationStatus: 'User entered',
      isDemo: activeGroup.isDemo,
      lastUpdated: new Date().toISOString(),
    };
    await studioDb.saveEntity(entity);
    setEntities((prev) => [...prev, entity]);
    setNewEntityName('');
    setStatusMsg(`Added entity: ${entity.legalName}`);
  };

  const handleDeleteEntity = async (id: string) => {
    await studioDb.deleteEntity(id);
    const linked = relationships.filter((r) => r.sourceEntityId === id || r.targetEntityId === id);
    for (const r of linked) await studioDb.deleteRelationship(r.id);
    setEntities((prev) => prev.filter((e) => e.id !== id));
    setRelationships((prev) => prev.filter((r) => r.sourceEntityId !== id && r.targetEntityId !== id));
    setStatusMsg('Entity and linked relationships removed.');
  };

  const handleAddRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relSource || !relTarget || !activeGroup || !activeScenario) return;
    const rel: StudioRelationship = {
      id: makeId('rel'),
      groupId: activeGroup.id,
      scenarioId: activeScenario.id,
      sourceEntityId: relSource,
      targetEntityId: relTarget,
      type: relType,
      ownershipPct: relType === 'Ownership' ? Number(relPct) : undefined,
      votingPct: relType === 'Ownership' ? Number(relPct) : undefined,
      annualAmount: relType !== 'Ownership' ? Number(relAmount) : undefined,
      amount: relType !== 'Ownership' ? Number(relAmount) : undefined,
      currency: relType !== 'Ownership' ? relCurrency : undefined,
      financialYear: 2026,
      description: relDesc || undefined,
      verificationStatus: 'User entered',
      isDemo: activeGroup.isDemo,
      lastUpdated: new Date().toISOString(),
    };
    await studioDb.saveRelationship(rel);
    setRelationships((prev) => [...prev, rel]);
    setRelDesc('');
    setStatusMsg(`Added ${rel.type} relationship.`);
  };

  const handleExportJson = async () => {
    const payload = await studioDb.exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ers-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('JSON backup exported.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text) as StudioBackupPayload;
      await studioDb.restoreBackup(payload);
      await reloadFromDb();
      setStatusMsg('Backup restored successfully from JSON.');
    } catch (err) {
      setStatusMsg(`Import failed: ${err instanceof Error ? err.message : 'Invalid file'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Delete ALL local Entity Rationalization Studio data from this browser?')) return;
    await studioDb.clearAll();
    setGroups([]);
    setScenarios([]);
    setEntities([]);
    setRelationships([]);
    setLayouts([]);
    setActiveGroupId('');
    setActiveScenarioId('');
    setStatusMsg('All local Studio data deleted.');
  };

  const entityName = (id: string) => groupEntities.find((e) => e.id === id)?.legalName ?? id;
  const totalCompliance = groupEntities.reduce((sum, e) => sum + e.complianceCost.amount, 0);
  const dormantCount = groupEntities.filter((e) => e.status === 'Dormant' || e.classification === 'Dormant').length;

  const navItems: { id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: t.tabs.overview, icon: LayoutDashboard },
    { id: 'structure', label: t.tabs.structure, icon: GitFork },
    { id: 'entities', label: t.tabs.entities, icon: Building2 },
    { id: 'relationships', label: t.tabs.relationships, icon: Link2 },
    { id: 'tax', label: t.tabs.tax, icon: ShieldAlert },
    { id: 'rationalize', label: t.tabs.rationalize, icon: SlidersHorizontal },
    { id: 'implementation', label: t.tabs.implementation, icon: CheckSquare },
    { id: 'settings', label: t.tabs.settings, icon: Settings },
  ];

  return (
    <div className="studio-root flex min-h-screen flex-col bg-slate-50 text-slate-900 md:flex-row">
      {/* Left Navigation Sidebar (Desktop/Tablet) */}
      <aside className="hidden w-60 shrink-0 flex-col bg-slate-900 text-slate-100 md:flex">
        <div className="border-b border-slate-800 p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-sky-400">
            {t.appTitle}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Local-First · IndexedDB MVP</div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition ${
                  active ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
        {onBackToAtlas && (
          <div className="border-t border-slate-800 p-3">
            <button
              onClick={onBackToAtlas}
              className="w-full rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              {t.backToAtlas}
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        {/* Global Toolbar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-semibold text-slate-900">
              {activeGroup ? activeGroup.name : lang === 'zh' ? '尚未載入集團' : 'No Group Loaded'}
            </h1>
            {activeGroup?.isDemo && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                {DEMO_LABEL}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex overflow-hidden rounded border border-slate-300 bg-white text-xs">
              <button
                type="button"
                onClick={() => toggleLang('en')}
                className={`px-2 py-1 font-medium transition ${
                  lang === 'en' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => toggleLang('zh')}
                className={`px-2 py-1 font-medium transition ${
                  lang === 'zh' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                繁中
              </button>
            </div>
            <div className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs">
              <span className="text-[11px] text-slate-500">{lang === 'zh' ? '報表幣種' : 'Rpt'}</span>
              <select
                value={reportingCurrency}
                onChange={(e) => handleChangeReportingCurrency(e.target.value)}
                className="bg-transparent font-medium text-slate-800 focus:outline-none"
                title={`FX: ${fxSnapshot.source === 'live' ? 'Live market rate' : 'Baseline fallback'}`}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              title={lang === 'zh' ? '下載已修改版本 JSON' : 'Download modified version as JSON'}
            >
              <Download className="h-3.5 w-3.5" /> JSON
            </button>
            {groups.length > 0 && (
              <select
                value={activeGroup?.id ?? ''}
                onChange={(e) => {
                  setActiveGroupId(e.target.value);
                  const s = scenarios.find((sc) => sc.groupId === e.target.value);
                  if (s) setActiveScenarioId(s.id);
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} {g.isDemo ? (lang === 'zh' ? '(示範)' : '(Demo)') : ''}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" /> {lang === 'zh' ? '載入示範集團' : 'Load Demo Group'}
            </button>
            <button
              onClick={handleCreateUserGroup}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5" /> {lang === 'zh' ? '新增集團' : 'New Group'}
            </button>
          </div>
        </header>

        {statusMsg && (
          <div className="border-b border-sky-200 bg-sky-50 px-4 py-1.5 text-xs text-sky-900">
            {statusMsg}
          </div>
        )}

        <main className="flex-1 p-4">
          {loading ? (
            <div className="text-sm text-slate-500">Loading local IndexedDB workspace…</div>
          ) : !activeGroup ? (
            <div className="mx-auto mt-12 max-w-lg rounded-lg border border-slate-200 bg-white p-6 text-center shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">Welcome to Entity Rationalization Studio</h2>
              <p className="mt-2 text-sm text-slate-600">
                All data stays strictly in your browser&apos;s IndexedDB. Load the fictional{' '}
                <strong>GLOBAL HORIZON GROUP</strong> demo (15 entities across HK, SG, AU, UK, CN, US) or create a blank group.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  onClick={handleLoadDemo}
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Load GLOBAL HORIZON Demo
                </button>
                <button
                  onClick={handleCreateUserGroup}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Create Blank Group
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {tab === 'overview' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="text-xs font-medium text-slate-500">Legal Entities</div>
                      <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{groupEntities.length}</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="text-xs font-medium text-slate-500">Jurisdictions</div>
                      <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{jurisdictions.length}</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="text-xs font-medium text-slate-500">Dormant Entities</div>
                      <div className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{dormantCount}</div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="text-xs font-medium text-slate-500">Est. Annual Compliance Cost</div>
                      <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                        USD {totalCompliance.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {ownershipAnalysis.warnings.length > 0 && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                        <AlertTriangle className="h-4 w-4" /> Ownership Validation Warnings ({ownershipAnalysis.warnings.length})
                      </div>
                      <ul className="mt-2 list-disc pl-5 text-xs text-amber-800">
                        {ownershipAnalysis.warnings.map((w, i) => (
                          <li key={i}>
                            <strong>[{w.code}]</strong> {w.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <h2 className="text-sm font-semibold text-slate-900">Indirect Ownership Trace (Top Paths)</h2>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-2 pr-3">Ultimate / Ancestor</th>
                            <th className="py-2 pr-3">Subsidiary</th>
                            <th className="py-2 pr-3 text-right">Effective %</th>
                            <th className="py-2">Traceable Path</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {ownershipAnalysis.results
                            .filter((r) => r.paths.some((p) => p.nodeIds.length > 2))
                            .slice(0, 12)
                            .map((r) => (
                              <tr key={`${r.fromEntityId}-${r.toEntityId}`}>
                                <td className="py-2 pr-3 font-medium">{entityName(r.fromEntityId)}</td>
                                <td className="py-2 pr-3">{entityName(r.toEntityId)}</td>
                                <td className="py-2 pr-3 text-right font-semibold tabular-nums">
                                  {r.effectiveEconomicPct}%
                                </td>
                                <td className="py-2 text-slate-600">
                                  {r.paths.map((p) => p.nodeIds.map(entityName).join(' → ')).join(' | ')}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* GROUP STRUCTURE STUDIO TAB */}
              {tab === 'structure' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['ownership', 'flows', 'risk'] as ChartMode[]).map((m) => (
                        <button
                          key={m}
                          onClick={() => setChartMode(m)}
                          className={`rounded px-2.5 py-1 text-xs font-medium ${
                            chartMode === m
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {m === 'ownership' ? 'Ownership' : m === 'flows' ? 'Operational Flows' : 'Tax Risk Flags'}
                        </button>
                      ))}
                      <input
                        type="text"
                        placeholder="Search entity…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="ml-2 rounded border border-slate-300 px-2 py-1 text-xs"
                      />
                      <select
                        value={jurisdictionFilter}
                        onChange={(e) => setJurisdictionFilter(e.target.value)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                      >
                        <option value="ALL">All Jurisdictions</option>
                        {jurisdictions.map((j) => (
                          <option key={j} value={j}>{j}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
                      <select
                        value={connectSourceId ?? ''}
                        onChange={(e) => setConnectSourceId(e.target.value || null)}
                        className="min-w-0 max-w-full flex-1 rounded border border-slate-300 px-2 py-1 text-xs sm:flex-none"
                      >
                        <option value="">Tap-to-Connect: Select Source…</option>
                        {groupEntities.map((e) => (
                          <option key={e.id} value={e.id}>{e.legalName}</option>
                        ))}
                      </select>
                      <select
                        value={activeScenario?.id ?? ''}
                        onChange={(e) => setActiveScenarioId(e.target.value)}
                        className="min-w-0 max-w-full flex-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium sm:flex-none"
                        title="Switch saved version"
                      >
                        {scenarios
                          .filter((s) => s.groupId === activeGroup.id)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                      <button
                        onClick={handleSaveLayout}
                        className="shrink-0 whitespace-nowrap rounded bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700"
                      >
                        Save Layout
                      </button>
                    </div>
                  </div>

                  {/* Voice / Text Quick-Edit Bar */}
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const SR =
                            (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void } }).SpeechRecognition ||
                            (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void } }).webkitSpeechRecognition;
                          if (!SR) {
                            setStatusMsg('此瀏覽器不支援語音輸入，請直接輸入文字。');
                            return;
                          }
                          const rec = new SR();
                          rec.lang = 'zh-HK';
                          setIsListening(true);
                          rec.onresult = (ev) => {
                            const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
                            setQuickCmd(transcript);
                            const parsed = parseGroupChartCommand(transcript, groupEntities);
                            setPendingCmd(parsed);
                          };
                          rec.onend = () => setIsListening(false);
                          rec.onerror = () => setIsListening(false);
                          rec.start();
                        }}
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-medium ${
                          isListening ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        <Mic className="h-3.5 w-3.5" />
                        {isListening ? 'Listening…' : '語音 / Voice'}
                      </button>
                      <input
                        type="text"
                        placeholder="例：在美國公司下開一間日本branch 與香港公司做trading business"
                        value={quickCmd}
                        onChange={(e) => setQuickCmd(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            setPendingCmd(parseGroupChartCommand(quickCmd, groupEntities));
                          }
                        }}
                        className="min-w-[240px] flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setPendingCmd(parseGroupChartCommand(quickCmd, groupEntities))}
                        className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Send className="h-3.5 w-3.5" /> 預覽修改
                      </button>
                    </div>

                    {pendingCmd && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-slate-800">
                        <div>
                          <div className="font-semibold text-sky-900">
                            預覽新增：{pendingCmd.legalName} ({pendingCmd.jurisdiction} · {pendingCmd.classification})
                          </div>
                          <div className="text-[11px] text-slate-700">
                            {pendingCmd.parentEntityName
                              ? `母公司：${pendingCmd.parentEntityName} (100% Ownership)`
                              : '未找到對應母公司（將新增為獨立實體）'}
                            {pendingCmd.counterpartyEntityName
                              ? ` · 交易對手：${pendingCmd.counterpartyEntityName} (${pendingCmd.flowType ?? 'Trade'})`
                              : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPendingCmd(null)}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!activeGroup || !activeScenario || !pendingCmd) return;
                              const now = new Date().toISOString();
                              const groupScenarios = scenarios.filter((s) => s.groupId === activeGroup.id);
                              const nextVer = groupScenarios.length + 1;
                              const newScenario: StudioScenario = {
                                id: makeId('scn'),
                                groupId: activeGroup.id,
                                name: `v${nextVer} (${pendingCmd.jurisdiction} ${pendingCmd.classification})`,
                                description: `Forked from ${activeScenario.name}: ${pendingCmd.rawText}`,
                                isBaseline: false,
                                createdAt: now,
                                updatedAt: now,
                              };
                              const entIdMap = new Map<string, string>();
                              const clonedEntities = groupEntities.map((e) => {
                                const newId = makeId('ent');
                                entIdMap.set(e.id, newId);
                                return { ...e, id: newId, scenarioId: newScenario.id, lastUpdated: now };
                              });
                              const clonedRels = groupRelationships.map((r) => ({
                                ...r,
                                id: makeId('rel'),
                                scenarioId: newScenario.id,
                                sourceEntityId: entIdMap.get(r.sourceEntityId) ?? r.sourceEntityId,
                                targetEntityId: entIdMap.get(r.targetEntityId) ?? r.targetEntityId,
                                lastUpdated: now,
                              }));

                              const newEntId = makeId('ent');
                              const newEnt: StudioEntity = {
                                id: newEntId,
                                groupId: activeGroup.id,
                                scenarioId: newScenario.id,
                                legalName: pendingCmd.legalName,
                                jurisdiction: pendingCmd.jurisdiction,
                                taxResidence: pendingCmd.jurisdiction,
                                classification: pendingCmd.classification,
                                businessActivity: pendingCmd.rawText,
                                status: 'Proposed',
                                headcount: 0,
                                annualRevenue: { amount: 0, currency: 'USD', financialYear: 2026 },
                                annualExpenses: { amount: 0, currency: 'USD', financialYear: 2026 },
                                totalAssets: { amount: 0, currency: 'USD', financialYear: 2026 },
                                complianceCost: { amount: 0, currency: 'USD', financialYear: 2026 },
                                verificationStatus: 'AI extracted',
                                isDemo: activeGroup.isDemo,
                                lastUpdated: now,
                              };

                              const addedRels: StudioRelationship[] = [];
                              if (pendingCmd.parentEntityId && entIdMap.has(pendingCmd.parentEntityId)) {
                                addedRels.push({
                                  id: makeId('rel'),
                                  groupId: activeGroup.id,
                                  scenarioId: newScenario.id,
                                  sourceEntityId: entIdMap.get(pendingCmd.parentEntityId)!,
                                  targetEntityId: newEntId,
                                  type: 'Ownership',
                                  ownershipPct: pendingCmd.ownershipPct,
                                  votingPct: pendingCmd.ownershipPct,
                                  financialYear: 2026,
                                  verificationStatus: 'AI extracted',
                                  isDemo: activeGroup.isDemo,
                                  lastUpdated: now,
                                });
                              }
                              if (pendingCmd.counterpartyEntityId && entIdMap.has(pendingCmd.counterpartyEntityId)) {
                                addedRels.push({
                                  id: makeId('rel'),
                                  groupId: activeGroup.id,
                                  scenarioId: newScenario.id,
                                  sourceEntityId: newEntId,
                                  targetEntityId: entIdMap.get(pendingCmd.counterpartyEntityId)!,
                                  type: pendingCmd.flowType ?? 'Trade',
                                  currency: 'USD',
                                  financialYear: 2026,
                                  description: pendingCmd.rawText,
                                  verificationStatus: 'AI extracted',
                                  isDemo: activeGroup.isDemo,
                                  lastUpdated: now,
                                });
                              }

                              // Copy layout and place new node under parent
                              const oldLayout = layouts.find((l) => l.scenarioId === activeScenario.id);
                              const newPositions: Record<string, { x: number; y: number }> = {};
                              for (const [oldId, pos] of Object.entries(oldLayout?.positions ?? {})) {
                                const mapped = entIdMap.get(oldId);
                                if (mapped) newPositions[mapped] = { ...pos };
                              }
                              const parentMapped = pendingCmd.parentEntityId ? entIdMap.get(pendingCmd.parentEntityId) : undefined;
                              const parentPos = parentMapped ? newPositions[parentMapped] : undefined;
                              newPositions[newEntId] = parentPos
                                ? { x: parentPos.x, y: parentPos.y + 160 }
                                : { x: 460, y: 660 };
                              const newLayout: StudioLayout = {
                                scenarioId: newScenario.id,
                                positions: newPositions,
                                updatedAt: now,
                              };

                              await studioDb.saveScenario(newScenario);
                              for (const e of [...clonedEntities, newEnt]) await studioDb.saveEntity(e);
                              for (const r of [...clonedRels, ...addedRels]) await studioDb.saveRelationship(r);
                              await studioDb.saveLayout(newLayout);

                              setScenarios((prev) => [...prev, newScenario]);
                              setEntities((prev) => [...prev, ...clonedEntities, newEnt]);
                              setRelationships((prev) => [...prev, ...clonedRels, ...addedRels]);
                              setLayouts((prev) => [...prev, newLayout]);
                              setActiveScenarioId(newScenario.id);
                              setPendingCmd(null);
                              setQuickCmd('');
                              setStatusMsg(`已儲存 ${newScenario.name}（保留原有 ${activeScenario.name}）。`);
                            }}
                            className="rounded bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                          >
                            確認並儲存為新版本 (保留 v1)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="h-[580px] w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <ReactFlow
                      nodes={rfNodes}
                      edges={rfEdges}
                      defaultEdgeOptions={{ type: 'step' }}
                      onNodeDragStop={handleNodeDragStop}
                      onConnect={handleConnect}
                      onNodeClick={handleNodeClick}
                      fitView
                    >
                      <Background />
                      <Controls />
                      <MiniMap />
                    </ReactFlow>
                  </div>
                </div>
              )}

              {/* ENTITIES TAB */}
              {tab === 'entities' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleAddEntity}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4"
                  >
                    <input
                      required
                      placeholder="Legal entity name"
                      value={newEntityName}
                      onChange={(e) => setNewEntityName(e.target.value)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs sm:col-span-2"
                    />
                    <input
                      required
                      placeholder="Jurisdiction (e.g. HK, SG)"
                      value={newEntityJur}
                      onChange={(e) => setNewEntityJur(e.target.value)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={newEntityClass}
                      onChange={(e) => setNewEntityClass(e.target.value as EntityClassification)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      {CLASSIFICATIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <select
                      value={newEntityStatus}
                      onChange={(e) => setNewEntityStatus(e.target.value as EntityStatus)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                      {lang === 'zh' ? '員工人數 (Headcount)' : 'Headcount'}
                      <input
                        type="number"
                        min={0}
                        placeholder="Headcount"
                        value={newEntityHeadcount}
                        onChange={(e) => setNewEntityHeadcount(Number(e.target.value))}
                        className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-normal text-slate-900"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                      {lang === 'zh' ? `年收入 (Revenue · ${reportingCurrency})` : `Revenue (${reportingCurrency})`}
                      <input
                        type="number"
                        min={0}
                        placeholder={`Revenue (${reportingCurrency})`}
                        value={newEntityRevenue}
                        onChange={(e) => setNewEntityRevenue(Number(e.target.value))}
                        className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-normal text-slate-900"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600">
                      {lang === 'zh' ? `合規成本 (Compliance Cost · ${reportingCurrency})` : `Compliance Cost (${reportingCurrency})`}
                      <input
                        type="number"
                        min={0}
                        placeholder={`Compliance Cost (${reportingCurrency})`}
                        value={newEntityCompliance}
                        onChange={(e) => setNewEntityCompliance(Number(e.target.value))}
                        className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-normal text-slate-900"
                      />
                    </label>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 sm:col-span-4"
                    >
                      <Plus className="h-3.5 w-3.5" /> {lang === 'zh' ? '新增實體' : 'Add Entity'}
                    </button>
                  </form>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="sticky left-0 z-20 min-w-[140px] max-w-[180px] border-r border-slate-200 bg-slate-50 px-3 py-2 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)]">
                            {lang === 'zh' ? '公司名稱' : 'Legal Name'}
                          </th>
                          <th className="px-3 py-2 whitespace-nowrap">{lang === 'zh' ? '實體編號' : 'Entity Code'}</th>
                          <th className="px-3 py-2 whitespace-nowrap">{lang === 'zh' ? '地區' : 'Jur.'}</th>
                          <th className="px-3 py-2 whitespace-nowrap">{lang === 'zh' ? '類別' : 'Classification'}</th>
                          <th className="px-3 py-2 whitespace-nowrap">{lang === 'zh' ? '狀態' : 'Status'}</th>
                          <th className="px-3 py-2 text-right whitespace-nowrap">{lang === 'zh' ? '人數' : 'Emp.'}</th>
                          <th className="px-3 py-2 text-right whitespace-nowrap">{lang === 'zh' ? '收入' : 'Revenue'}</th>
                          <th className="px-3 py-2 text-right whitespace-nowrap">{lang === 'zh' ? '合規成本' : 'Compliance'}</th>
                          <th className="px-3 py-2"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {groupEntities.map((e) => (
                          <tr key={e.id} className="group hover:bg-slate-50">
                            <td className="sticky left-0 z-10 min-w-[140px] max-w-[180px] border-r border-slate-200 bg-white px-3 py-2 font-medium shadow-[2px_0_4px_-2px_rgba(15,23,42,0.08)] group-hover:bg-slate-50">
                              {e.legalName}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <input
                                type="text"
                                aria-label={lang === 'zh' ? '編輯實體編號' : 'Edit entity code'}
                                defaultValue={e.entityCode ?? ''}
                                key={`${e.id}-code-${e.entityCode ?? ''}`}
                                placeholder={lang === 'zh' ? '例如 E001' : 'e.g. E001'}
                                onBlur={async (ev) => {
                                  const next = ev.target.value.trim();
                                  if (next === (e.entityCode ?? '')) return;
                                  const updated: StudioEntity = {
                                    ...e,
                                    entityCode: next || undefined,
                                    lastUpdated: new Date().toISOString(),
                                  };
                                  await studioDb.saveEntity(updated);
                                  setEntities((prev) => prev.map((x) => (x.id === e.id ? updated : x)));
                                }}
                                onKeyDown={(ev) => {
                                  if (ev.key === 'Enter') {
                                    (ev.currentTarget as HTMLInputElement).blur();
                                  }
                                }}
                                className="w-24 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                              />
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">{e.jurisdiction}</td>
                            <td className="px-3 py-2">{e.classification}</td>
                            <td className="px-3 py-2">{e.status}</td>
                            <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                              <input
                                type="number"
                                min={0}
                                aria-label={lang === 'zh' ? '編輯人數' : 'Edit headcount'}
                                defaultValue={e.headcount}
                                key={`${e.id}-hc-${e.headcount}`}
                                onBlur={async (ev) => {
                                  const next = Math.max(0, Math.round(Number(ev.target.value) || 0));
                                  if (next === e.headcount) return;
                                  const updated: StudioEntity = {
                                    ...e,
                                    headcount: next,
                                    verificationStatus: 'User entered',
                                    lastUpdated: new Date().toISOString(),
                                  };
                                  await studioDb.saveEntity(updated);
                                  setEntities((prev) => prev.map((x) => (x.id === e.id ? updated : x)));
                                }}
                                onKeyDown={(ev) => {
                                  if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur();
                                }}
                                className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs tabular-nums focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                              />
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                <select
                                  value={e.annualRevenue.currency}
                                  aria-label={lang === 'zh' ? '選擇幣種' : 'Select currency'}
                                  onChange={async (ev) => {
                                    const cur = ev.target.value;
                                    const updated: StudioEntity = {
                                      ...e,
                                      annualRevenue: { ...e.annualRevenue, currency: cur },
                                      complianceCost: { ...e.complianceCost, currency: cur },
                                      verificationStatus: 'User entered',
                                      lastUpdated: new Date().toISOString(),
                                    };
                                    await studioDb.saveEntity(updated);
                                    setEntities((prev) => prev.map((x) => (x.id === e.id ? updated : x)));
                                  }}
                                  className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[11px] text-slate-600 focus:border-sky-500 focus:outline-none"
                                >
                                  {SUPPORTED_CURRENCIES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  min={0}
                                  step={1000}
                                  aria-label={lang === 'zh' ? '編輯收入' : 'Edit revenue'}
                                  defaultValue={e.annualRevenue.amount}
                                  key={`${e.id}-rev-${e.annualRevenue.amount}`}
                                  onBlur={async (ev) => {
                                    const next = Math.max(0, Number(ev.target.value) || 0);
                                    if (next === e.annualRevenue.amount) return;
                                    const updated: StudioEntity = {
                                      ...e,
                                      annualRevenue: { ...e.annualRevenue, amount: next },
                                      verificationStatus: 'User entered',
                                      lastUpdated: new Date().toISOString(),
                                    };
                                    await studioDb.saveEntity(updated);
                                    setEntities((prev) => prev.map((x) => (x.id === e.id ? updated : x)));
                                  }}
                                  onKeyDown={(ev) => {
                                    if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur();
                                  }}
                                  className="w-24 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs tabular-nums focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                                />
                              </div>
                              {e.annualRevenue.currency !== reportingCurrency && (
                                <div className="mt-0.5 text-[10px] text-sky-700">
                                  ≈ {reportingCurrency}{' '}
                                  {Math.round(
                                    convertCurrency(
                                      e.annualRevenue.amount,
                                      e.annualRevenue.currency,
                                      reportingCurrency,
                                      fxSnapshot.rates
                                    )
                                  ).toLocaleString()}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                <span className="text-[11px] text-slate-500">{e.complianceCost.currency}</span>
                                <input
                                  type="number"
                                  min={0}
                                  step={500}
                                  aria-label={lang === 'zh' ? '編輯合規成本' : 'Edit compliance cost'}
                                  defaultValue={e.complianceCost.amount}
                                  key={`${e.id}-${e.complianceCost.amount}`}
                                  onBlur={async (ev) => {
                                    const next = Math.max(0, Number(ev.target.value) || 0);
                                    if (next === e.complianceCost.amount) return;
                                    const updated: StudioEntity = {
                                      ...e,
                                      complianceCost: { ...e.complianceCost, amount: next },
                                      verificationStatus: 'User entered',
                                      lastUpdated: new Date().toISOString(),
                                    };
                                    await studioDb.saveEntity(updated);
                                    setEntities((prev) => prev.map((x) => (x.id === e.id ? updated : x)));
                                    setStatusMsg(
                                      lang === 'zh'
                                        ? `已更新「${e.legalName}」合規成本為 ${updated.complianceCost.currency} ${next.toLocaleString()}。`
                                        : `Updated compliance cost for ${e.legalName} to ${updated.complianceCost.currency} ${next.toLocaleString()}.`
                                    );
                                  }}
                                  onKeyDown={(ev) => {
                                    if (ev.key === 'Enter') {
                                      (ev.currentTarget as HTMLInputElement).blur();
                                    }
                                  }}
                                  className="w-24 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs tabular-nums focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                onClick={() => handleDeleteEntity(e.id)}
                                className="text-red-600 hover:text-red-800"
                                title="Delete entity"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* RELATIONSHIPS TAB */}
              {tab === 'relationships' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleAddRelationship}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3"
                  >
                    <select
                      required
                      value={relSource}
                      onChange={(e) => setRelSource(e.target.value)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Source Entity…</option>
                      {groupEntities.map((e) => (
                        <option key={e.id} value={e.id}>{e.legalName}</option>
                      ))}
                    </select>
                    <select
                      required
                      value={relTarget}
                      onChange={(e) => setRelTarget(e.target.value)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Destination Entity…</option>
                      {groupEntities.map((e) => (
                        <option key={e.id} value={e.id}>{e.legalName}</option>
                      ))}
                    </select>
                    <select
                      value={relType}
                      onChange={(e) => setRelType(e.target.value as RelationshipType)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      {REL_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    {relType === 'Ownership' ? (
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        placeholder="Ownership %"
                        value={relPct}
                        onChange={(e) => setRelPct(Number(e.target.value))}
                        className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    ) : (
                      <>
                        <input
                          type="number"
                          placeholder="Annual Amount"
                          value={relAmount}
                          onChange={(e) => setRelAmount(Number(e.target.value))}
                          className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          placeholder="Currency (USD)"
                          value={relCurrency}
                          onChange={(e) => setRelCurrency(e.target.value)}
                          className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                      </>
                    )}
                    <input
                      placeholder="Description / notes"
                      value={relDesc}
                      onChange={(e) => setRelDesc(e.target.value)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 sm:col-span-3"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Relationship
                    </button>
                  </form>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2">From</th>
                          <th className="px-3 py-2">To</th>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2 text-right">Value</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {groupRelationships.map((r) => (
                          <tr key={r.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-medium">{entityName(r.sourceEntityId)}</td>
                            <td className="px-3 py-2">{entityName(r.targetEntityId)}</td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <select
                                value={r.type}
                                aria-label={lang === 'zh' ? '編輯關係類型' : 'Edit relationship type'}
                                onChange={async (ev) => {
                                  const nextType = ev.target.value as RelationshipType;
                                  const updated: StudioRelationship = {
                                    ...r,
                                    type: nextType,
                                    verificationStatus: 'User entered',
                                    lastUpdated: new Date().toISOString(),
                                  };
                                  await studioDb.saveRelationship(updated);
                                  setRelationships((prev) => prev.map((x) => (x.id === r.id ? updated : x)));
                                  setStatusMsg(
                                    lang === 'zh'
                                      ? '已更新關係 — 總覽 (Overview) 已同步，請記得檢查「集團架構圖 (Group Chart)」。'
                                      : 'Relationship updated — Overview is synced. Please review the Group Chart.'
                                  );
                                }}
                                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs focus:border-sky-500 focus:outline-none"
                              >
                                {REL_TYPES.map((rt) => (
                                  <option key={rt} value={rt}>{rt}</option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                              {r.type === 'Ownership' ? (
                                <div className="inline-flex items-center justify-end gap-1">
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step={0.1}
                                    aria-label={lang === 'zh' ? '編輯持股比例' : 'Edit ownership percentage'}
                                    defaultValue={r.ownershipPct ?? 0}
                                    key={`${r.id}-pct-${r.ownershipPct ?? 0}`}
                                    onBlur={async (ev) => {
                                      const next = Math.min(100, Math.max(0, Number(ev.target.value) || 0));
                                      if (next === (r.ownershipPct ?? 0)) return;
                                      const updated: StudioRelationship = {
                                        ...r,
                                        ownershipPct: next,
                                        votingPct: next,
                                        verificationStatus: 'User entered',
                                        lastUpdated: new Date().toISOString(),
                                      };
                                      await studioDb.saveRelationship(updated);
                                      setRelationships((prev) => prev.map((x) => (x.id === r.id ? updated : x)));
                                      setStatusMsg(
                                        lang === 'zh'
                                          ? `已更新持股比例為 ${next}% — 總覽已同步，請記得檢查「集團架構圖」。`
                                          : `Ownership updated to ${next}% — Overview is synced. Please review the Group Chart.`
                                      );
                                    }}
                                    onKeyDown={(ev) => {
                                      if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur();
                                    }}
                                    className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs tabular-nums focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                                  />
                                  <span className="text-[11px] text-slate-500">%</span>
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1">
                                  <span className="text-[11px] text-slate-500">{r.currency ?? 'USD'}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step={1000}
                                    aria-label={lang === 'zh' ? '編輯金額' : 'Edit amount'}
                                    defaultValue={r.annualAmount ?? r.amount ?? 0}
                                    key={`${r.id}-amt-${r.annualAmount ?? r.amount ?? 0}`}
                                    onBlur={async (ev) => {
                                      const next = Math.max(0, Number(ev.target.value) || 0);
                                      if (next === (r.annualAmount ?? r.amount ?? 0)) return;
                                      const updated: StudioRelationship = {
                                        ...r,
                                        amount: next,
                                        annualAmount: next,
                                        verificationStatus: 'User entered',
                                        lastUpdated: new Date().toISOString(),
                                      };
                                      await studioDb.saveRelationship(updated);
                                      setRelationships((prev) => prev.map((x) => (x.id === r.id ? updated : x)));
                                      setStatusMsg(
                                        lang === 'zh'
                                          ? `已更新關係金額為 ${r.currency ?? 'USD'} ${next.toLocaleString()} — 總覽已同步，請記得檢查「集團架構圖」。`
                                          : `Amount updated to ${r.currency ?? 'USD'} ${next.toLocaleString()} — Overview is synced. Please review the Group Chart.`
                                      );
                                    }}
                                    onKeyDown={(ev) => {
                                      if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur();
                                    }}
                                    className="w-24 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs tabular-nums focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                                  />
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2">{r.verificationStatus}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                onClick={async () => {
                                  await studioDb.deleteRelationship(r.id);
                                  setRelationships((prev) => prev.filter((x) => x.id !== r.id));
                                }}
                                className="text-red-600 hover:text-red-800"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAX INTELLIGENCE TAB */}
              {tab === 'tax' && (
                <TaxIntelligencePanel
                  entities={groupEntities}
                  relationships={groupRelationships}
                />
              )}

              {/* RATIONALIZATION & SCENARIOS TAB */}
              {tab === 'rationalize' && activeScenario && (
                <RationalizationPanel
                  entities={groupEntities}
                  relationships={groupRelationships}
                  scenarios={scenarios.filter((s) => s.groupId === activeGroup.id)}
                  activeScenario={activeScenario}
                  onForkScenario={async (name) => {
                    const now = new Date().toISOString();
                    const newScenario: StudioScenario = {
                      id: makeId('scn'),
                      groupId: activeGroup.id,
                      name,
                      description: `Forked from ${activeScenario.name}`,
                      isBaseline: false,
                      createdAt: now,
                      updatedAt: now,
                    };
                    const entIdMap = new Map<string, string>();
                    const clonedEntities = groupEntities.map((e) => {
                      const newId = makeId('ent');
                      entIdMap.set(e.id, newId);
                      return { ...e, id: newId, scenarioId: newScenario.id, lastUpdated: now };
                    });
                    const clonedRels = groupRelationships.map((r) => ({
                      ...r,
                      id: makeId('rel'),
                      scenarioId: newScenario.id,
                      sourceEntityId: entIdMap.get(r.sourceEntityId) ?? r.sourceEntityId,
                      targetEntityId: entIdMap.get(r.targetEntityId) ?? r.targetEntityId,
                      lastUpdated: now,
                    }));
                    await studioDb.saveScenario(newScenario);
                    for (const e of clonedEntities) await studioDb.saveEntity(e);
                    for (const r of clonedRels) await studioDb.saveRelationship(r);
                    setScenarios((prev) => [...prev, newScenario]);
                    setEntities((prev) => [...prev, ...clonedEntities]);
                    setRelationships((prev) => [...prev, ...clonedRels]);
                    setActiveScenarioId(newScenario.id);
                    setStatusMsg(`Forked isolated scenario: ${name}`);
                  }}
                />
              )}

              {/* IMPLEMENTATION PLANNER TAB */}
              {tab === 'implementation' && (
                <ImplementationPanel entities={groupEntities} />
              )}

              {/* REPORTS TAB */}
              {/* COMBINED IMPORT / EXPORT / SETTINGS TAB */}
              {tab === 'settings' && (
                <div className="space-y-8">
                  {activeScenario && (
                    <section className="space-y-3">
                      <h2 className="text-sm font-semibold text-slate-900">
                        {lang === 'zh' ? '1. 匯入資料' : '1. Import Data'}
                      </h2>
                      <ImportPanel
                        groupId={activeGroup.id}
                        scenarioId={activeScenario.id}
                        isDemo={activeGroup.isDemo}
                        lang={lang}
                        onPublish={async (newEnts, newRels) => {
                          for (const ent of newEnts) await studioDb.saveEntity(ent);
                          for (const rel of newRels) await studioDb.saveRelationship(rel);
                          setEntities((prev) => [...prev, ...newEnts]);
                          setRelationships((prev) => [...prev, ...newRels]);
                          setStatusMsg(
                            lang === 'zh'
                              ? `已匯入 ${newEnts.length} 間實體及 ${newRels.length} 條關聯至目前版本。`
                              : `Imported ${newEnts.length} entities and ${newRels.length} relationships into the current version.`
                          );
                          setTab('structure');
                        }}
                        onPublishAsNewVersion={async (newEnts, newRels, versionName) => {
                          const now = new Date().toISOString();
                          const newScenario: StudioScenario = {
                            id: makeId('scn'),
                            groupId: activeGroup.id,
                            name: versionName,
                            description: `Created from imported file (${versionName})`,
                            isBaseline: false,
                            createdAt: now,
                            updatedAt: now,
                          };
                          const versionEnts = newEnts.map((e) => ({ ...e, scenarioId: newScenario.id }));
                          const versionRels = newRels.map((r) => ({ ...r, scenarioId: newScenario.id }));

                          await studioDb.saveScenario(newScenario);
                          for (const ent of versionEnts) await studioDb.saveEntity(ent);
                          for (const rel of versionRels) await studioDb.saveRelationship(rel);

                          setScenarios((prev) => [...prev, newScenario]);
                          setEntities((prev) => [...prev, ...versionEnts]);
                          setRelationships((prev) => [...prev, ...versionRels]);
                          setActiveScenarioId(newScenario.id);
                          setStatusMsg(
                            lang === 'zh'
                              ? `已建立新架構圖版本「${versionName}」（${versionEnts.length} 間實體、${versionRels.length} 條關聯）。你可以隨時喺「匯入／匯出／設定」匯出呢個版本嘅 Excel。`
                              : `Saved new Group Chart version "${versionName}" (${versionEnts.length} entities, ${versionRels.length} relationships). You can export this version as Excel from Import / Export / Settings.`
                          );
                          setTab('structure');
                        }}
                      />
                    </section>
                  )}

                  {activeScenario && (
                    <section className="space-y-3">
                      <h2 className="text-sm font-semibold text-slate-900">
                        {lang === 'zh' ? '2. 匯出報告' : '2. Export Reports'}
                      </h2>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="rounded-lg border border-slate-200 bg-white p-5">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Excel Workbook (.xlsx)
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {lang === 'zh'
                              ? '匯出集團總覽、實體名冊、直接／間接持股、集團內部交易及數據驗證工作表。'
                              : 'Exports Group Summary, Entity Register, Direct Ownership, Indirect Ownership, Intercompany Flows, and Data Validation sheets.'}
                          </p>
                          <button
                            onClick={() => exportStudioWorkbook(activeGroup, activeScenario, groupEntities, groupRelationships)}
                            className="mt-4 inline-flex items-center gap-1.5 rounded bg-emerald-700 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                          >
                            <Download className="h-3.5 w-3.5" /> {lang === 'zh' ? '匯出 Excel 工作簿' : 'Export Excel Workbook'}
                          </button>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-5">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <FileText className="h-4 w-4 text-red-600" /> PDF Summary Report (.pdf)
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {lang === 'zh'
                              ? '匯出橫向 PDF 報告，包含實體名冊、股權與關聯明細及驗證警告。'
                              : 'Exports a landscape PDF containing the entity register, relationship schedule, and ownership validation warnings.'}
                          </p>
                          <button
                            onClick={() => exportStudioPdf(activeGroup, activeScenario, groupEntities, groupRelationships)}
                            className="mt-4 inline-flex items-center gap-1.5 rounded bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                          >
                            <Download className="h-3.5 w-3.5" /> {lang === 'zh' ? '匯出 PDF 報告' : 'Export PDF Report'}
                          </button>
                        </div>
                      </div>
                    </section>
                  )}

                  <section className="max-w-2xl space-y-4">
                    <h2 className="text-sm font-semibold text-slate-900">
                      {lang === 'zh' ? '3. 設定與本地備份' : '3. Settings & Local Backup'}
                    </h2>
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {lang === 'zh' ? '本地優先私隱聲明' : 'Local-First Privacy Notice'}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        {lang === 'zh'
                          ? '所有資料只儲存於此瀏覽器的 IndexedDB（ers-local-db），不會上傳至任何外部伺服器或雲端。清除瀏覽器資料前請先匯出 JSON 備份。'
                          : "All data is stored exclusively in this browser's IndexedDB (ers-local-db). No external databases, AI APIs, or cloud uploads are used in this MVP. Clearing browser data removes local records unless backed up."}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={handleExportJson}
                        className="inline-flex items-center gap-1.5 rounded bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" /> {lang === 'zh' ? '匯出 JSON 備份' : 'Export JSON Backup'}
                      </button>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Upload className="h-3.5 w-3.5" /> {lang === 'zh' ? '還原 JSON 備份' : 'Restore JSON Backup'}
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json"
                        onChange={handleImportJson}
                        className="hidden"
                      />
                      <button
                        onClick={handleClearAll}
                        className="inline-flex items-center gap-1.5 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> {lang === 'zh' ? '清除全部本地資料' : 'Delete All Local Data'}
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-20 flex items-center justify-around border-t border-slate-200 bg-white py-2 md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-0.5 text-[10px] ${
                active ? 'font-semibold text-sky-700' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label.split(' ')[0]}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
