import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CalendarClock,
  Columns3,
  GitBranch,
  Layers,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { COUNTRY_PROFILES } from './data/countryIntelligence';
import {
  DEFAULT_AGENT0_SESSION,
  deriveAgent0Output,
  type Agent0Answers,
  type Agent0Profile,
  type Agent0PurposeId,
  type Agent0Session,
  type NavId,
} from './data/agent0Engine';
import { Agent0View } from './components/agent0/Agent0View';
import {
  CountryIntelligenceView,
  type FyeCode,
} from './components/country/CountryIntelligenceView';
import { GlobalComparisonView } from './components/country/GlobalComparisonView';
import { MasterComplianceDashboard } from './components/dashboard/MasterComplianceDashboard';
import { SourcesGovernanceView } from './components/governance/SourcesGovernanceView';
import { ClientRoadmapView } from './components/roadmap/ClientRoadmapView';
import { EntityRationalizationStudio } from './studio/components/EntityRationalizationStudio';

const SIDEBAR_STORAGE_KEY = 'atlas.sidebarCollapsed';
const CHECKED_STORAGE_KEY = 'atlas.agent0.checkedIds';
const THEME_STORAGE_KEY = 'atlas.theme';

type ThemeMode = 'light' | 'dark';

const loadStoredTheme = (): ThemeMode => {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
    return 'light';
  } catch {
    return 'light';
  }
};

const NAV_ITEMS: {
  id: NavId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'agent0',
    label: 'Agent 0',
    subtitle: 'Guided tax intake',
    icon: Bot,
  },
  {
    id: 'roadmap',
    label: 'My Roadmap',
    subtitle: 'Personalized timeline',
    icon: Layers,
  },
  {
    id: 'deadlines',
    label: 'Normal Deadlines (BAU)',
    subtitle: 'Complete reference database',
    icon: CalendarClock,
  },
  {
    id: 'events',
    label: 'Special Events (Workflows)',
    subtitle: 'Cross-functional timelines',
    icon: GitBranch,
  },
  {
    id: 'comparison',
    label: 'Global Comparison',
    subtitle: 'HK · UAE · AU · UK matrix',
    icon: Columns3,
  },
  {
    id: 'governance',
    label: 'Sources & Governance',
    subtitle: 'Citations & updates',
    icon: ShieldCheck,
  },
];

const FYE_OPTIONS: { code: FyeCode; label: string; short: string }[] = [
  { code: 'M', label: 'M Code (31 Mar)', short: 'M Code' },
  { code: 'D', label: 'D Code (31 Dec)', short: 'D Code' },
  { code: 'N', label: 'N Code (1 Apr–30 Nov)', short: 'N Code' },
];

const FYE_CODE_DEFAULT_PRESET: Record<FyeCode, string> = {
  M: 'mar-31',
  D: 'dec-31',
  N: 'apr-nov',
};

const SHORT_CODE_LABEL: Record<string, string> = {
  hk: 'HK',
  ae: 'UAE',
  au: 'AU',
  gb: 'UK',
};

const loadStoredBoolean = (key: string, fallback: boolean): boolean => {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
};

const loadStoredChecked = (): Record<string, boolean> => {
  try {
    const raw = window.localStorage.getItem(CHECKED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export default function App() {
  const [activeNav, setActiveNav] = useState<NavId>('agent0');
  const [selectedCountryId, setSelectedCountryId] = useState<string>('hk');
  const [taxYear, setTaxYear] = useState<string>('2025/26');
  const [selectedFyeCode, setSelectedFyeCode] = useState<FyeCode>('M');

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadStoredBoolean(SIDEBAR_STORAGE_KEY, false)
  );
  const [theme, setTheme] = useState<ThemeMode>(() => loadStoredTheme());
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [studioMode, setStudioMode] = useState<boolean>(true);

  const [agent0Session, setAgent0Session] = useState<Agent0Session>(() => ({
    ...DEFAULT_AGENT0_SESSION,
    checkedIds: loadStoredChecked(),
  }));

  const [focusTarget, setFocusTarget] = useState<{
    tab: Exclude<NavId, 'agent0'>;
    id: string;
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
    root.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CHECKED_STORAGE_KEY,
        JSON.stringify(agent0Session.checkedIds)
      );
    } catch {
      // ignore storage errors
    }
  }, [agent0Session.checkedIds]);

  const agent0Output = useMemo(
    () => deriveAgent0Output(agent0Session),
    [agent0Session]
  );

  const totalHighlights = useMemo(
    () =>
      agent0Output.badgeCounts.deadlines +
      agent0Output.badgeCounts.events +
      agent0Output.badgeCounts.comparison +
      agent0Output.badgeCounts.governance,
    [agent0Output.badgeCounts]
  );

  const selectedCountry =
    COUNTRY_PROFILES.find((c) => c.id === selectedCountryId) ?? COUNTRY_PROFILES[0];

  const handleSelectCountry = (id: string) => {
    setSelectedCountryId(id);
    setAgent0Session((prev) => ({
      ...prev,
      profile: { ...prev.profile, jurisdictionId: id },
    }));
    if (activeNav === 'comparison') {
      setActiveNav('deadlines');
    }
  };

  const handleSelectFyeCode = (code: FyeCode) => {
    setSelectedFyeCode(code);
    setAgent0Session((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        fyeCode: code,
        fyeMonthPreset:
          prev.profile.fyeCode === code
            ? prev.profile.fyeMonthPreset
            : FYE_CODE_DEFAULT_PRESET[code],
      },
    }));
  };

  const handleSelectTaxYear = (nextYear: string) => {
    setTaxYear(nextYear);
    setAgent0Session((prev) => ({
      ...prev,
      profile: { ...prev.profile, taxYear: nextYear },
    }));
  };

  const handleNavSelect = (id: NavId) => {
    setActiveNav(id);
    setMobileNavOpen(false);
    setFocusTarget(null);
  };

  const handleUpdateAgent0Profile = (patch: Partial<Agent0Profile>) => {
    setAgent0Session((prev) => {
      const nextProfile = { ...prev.profile, ...patch };
      return {
        ...prev,
        profile: nextProfile,
        appliedAt: new Date().toISOString(),
      };
    });
    if (patch.jurisdictionId) {
      setSelectedCountryId(patch.jurisdictionId);
    }
    if (patch.fyeCode) {
      setSelectedFyeCode(patch.fyeCode);
    }
    if (patch.taxYear) {
      setTaxYear(patch.taxYear);
    }
  };

  const handleSelectAgent0Purpose = (purposeId: Agent0PurposeId) => {
    setFocusTarget(null);
    setAgent0Session((prev) => ({
      ...prev,
      purposeId,
      appliedAt: new Date().toISOString(),
    }));
  };

  const handleUpdateAgent0Answers = (patch: Partial<Agent0Answers>) => {
    setAgent0Session((prev) => ({
      ...prev,
      answers: { ...prev.answers, ...patch },
      appliedAt: new Date().toISOString(),
    }));
    if (patch.newFyeCode) {
      setSelectedFyeCode(patch.newFyeCode);
    }
  };

  const handleToggleAgent0Check = (itemId: string) => {
    setAgent0Session((prev) => ({
      ...prev,
      checkedIds: {
        ...prev.checkedIds,
        [itemId]: !prev.checkedIds[itemId],
      },
    }));
  };

  const handleResetAgent0 = () => {
    setFocusTarget(null);
    setAgent0Session({
      ...DEFAULT_AGENT0_SESSION,
      profile: {
        ...DEFAULT_AGENT0_SESSION.profile,
        jurisdictionId: selectedCountryId,
        fyeCode: selectedFyeCode,
        fyeMonthPreset: FYE_CODE_DEFAULT_PRESET[selectedFyeCode],
        taxYear,
      },
      checkedIds: {},
      appliedAt: null,
    });
  };

  const handleJumpToTab = (tab: Exclude<NavId, 'agent0'>, targetId?: string) => {
    setActiveNav(tab);
    setMobileNavOpen(false);
    setFocusTarget(targetId ? { tab, id: targetId } : null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const renderNavButtons = (collapsed: boolean) => (
    <nav className="flex-1 p-2 space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeNav === item.id;
        const isAgent0 = item.id === 'agent0';
        const badgeCount =
          item.id !== 'agent0' && agent0Output.highlights.active
            ? agent0Output.badgeCounts[item.id]
            : 0;

        const activeStyle = isAgent0
          ? 'bg-indigo-500/20 text-indigo-100 border-indigo-500/50'
          : 'bg-sky-500/20 text-sky-200 border-sky-500/40';
        const subtitleActive = isAgent0 ? 'text-indigo-300/80' : 'text-sky-300/80';

        const tooltipText =
          badgeCount > 0
            ? `${item.label} (${badgeCount} Agent 0 highlights)`
            : item.label;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavSelect(item.id)}
            title={collapsed ? tooltipText : undefined}
            aria-label={collapsed ? tooltipText : undefined}
            className={`relative w-full flex items-start ${
              collapsed ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2.5'
            } rounded-md text-left transition border ${
              active
                ? activeStyle
                : 'text-slate-300 border-transparent hover:bg-slate-800/70'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5" />
            {collapsed && badgeCount > 0 && (
              <span
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-indigo-400"
                aria-hidden="true"
              />
            )}
            {!collapsed && (
              <div className="min-w-0 flex-1 flex items-center justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{item.label}</div>
                  <div
                    className={`text-[10px] truncate ${
                      active ? subtitleActive : 'text-slate-500'
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </div>
                {badgeCount > 0 && (
                  <span className="shrink-0 px-1.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-[10px] font-semibold font-mono tabular-nums">
                    {badgeCount}
                  </span>
                )}
              </div>
            )}
          </button>
        );
      })}
    </nav>
  );

  if (studioMode) {
    return <EntityRationalizationStudio onBackToAtlas={() => setStudioMode(false)} />;
  }

  return (
    <div className="min-h-screen flex bg-slate-950 text-slate-100">
      {/* Desktop Collapsible Sidebar (w-60 <-> w-14 icon rail) */}
      <aside
        className={`hidden md:flex shrink-0 border-r border-slate-800 bg-slate-900/70 flex-col transition-all duration-200 ${
          sidebarCollapsed ? 'w-14' : 'w-60'
        }`}
      >
        <div
          className={`px-3 py-3 border-b border-slate-800 flex items-center ${
            sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-white">ATLAS</div>
              <div className="text-[11px] text-slate-400 truncate">
                Tax &amp; Corporate Compliance
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-md border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {renderNavButtons(sidebarCollapsed)}

        {!sidebarCollapsed && (
          <div className="p-3 border-t border-slate-800 text-[10px] text-slate-500 leading-relaxed">
            <strong className="text-slate-400">No Evidence, No Conclusion.</strong> Verify entity-specific dates against official notices.
          </div>
        )}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/75"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] border-r border-slate-800 bg-slate-900 flex flex-col">
            <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
              <div>
                <div className="text-base font-bold tracking-tight text-white">ATLAS</div>
                <div className="text-[11px] text-slate-400">Tax &amp; Corporate Compliance</div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 rounded-md border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNavButtons(false)}
            <div className="p-3 border-t border-slate-800 text-[10px] text-slate-500 leading-relaxed">
              <strong className="text-slate-400">No Evidence, No Conclusion.</strong> Verify entity-specific dates against official notices.
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Compact Persistent Top Control Strip */}
        <header className="px-4 sm:px-5 py-2.5 border-b border-slate-800 bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Mobile menu button + Jurisdiction Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="md:hidden p-1.5 rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex flex-wrap items-center gap-1.5">
              {COUNTRY_PROFILES.map((c) => {
                const active = c.id === selectedCountryId;
                return (
                  <button
                    key={c.id}
                    onClick={() => handleSelectCountry(c.id)}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium transition ${
                      active
                        ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {c.flag} {SHORT_CODE_LABEL[c.id] ?? c.id.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Controls: Agent 0 Active Chip + HK FYE Code + Tax Year */}
          <div className="flex flex-wrap items-center gap-3">
            {agent0Output.highlights.active && (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-indigo-400/45 bg-indigo-500/15 px-2 py-1 text-[11px] text-indigo-100">
                <button
                  type="button"
                  onClick={() => setActiveNav('agent0')}
                  className="inline-flex items-center gap-1 hover:text-white font-medium"
                >
                  <Sparkles className="w-3 h-3 text-indigo-300" />
                  <span>Agent 0 Active · {totalHighlights} highlights</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetAgent0}
                  aria-label="Reset Agent 0 highlights"
                  className="ml-1 inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded border border-indigo-400/40 bg-indigo-500/20 text-[10px] text-indigo-200 hover:bg-indigo-500/35 transition"
                >
                  <RotateCcw className="w-2.5 h-2.5" /> Reset
                </button>
              </div>
            )}

            {/* HK FYE Code Selector (shown when HK is selected) */}
            {selectedCountry.id === 'hk' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
                  HK FYE:
                </span>
                <div className="flex items-center gap-1">
                  {FYE_OPTIONS.map((opt) => {
                    const active = selectedFyeCode === opt.code;
                    return (
                      <button
                        key={opt.code}
                        onClick={() => handleSelectFyeCode(opt.code)}
                        className={`px-2 py-1 rounded text-[11px] font-medium border transition ${
                          active
                            ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
                            : 'bg-slate-950/60 text-slate-400 border-slate-700 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tax Year Selector */}
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="atlas-tax-year"
                className="text-[10px] uppercase tracking-wider text-slate-400 font-medium"
              >
                Year:
              </label>
              <select
                id="atlas-tax-year"
                value={taxYear}
                onChange={(e) => handleSelectTaxYear(e.target.value)}
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              >
                <option value="2026/27">2026/27</option>
                <option value="2025/26">2025/26</option>
                <option value="2024/25">2024/25</option>
              </select>
            </div>

            {/* Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 transition"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden sm:inline">Light</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Active View Content */}
        <div className="flex-1 p-4 sm:p-5 space-y-5">
          {activeNav === 'agent0' ? (
            <Agent0View
              session={agent0Session}
              output={agent0Output}
              onUpdateProfile={handleUpdateAgent0Profile}
              onSelectPurpose={handleSelectAgent0Purpose}
              onUpdateAnswers={handleUpdateAgent0Answers}
              onToggleCheck={handleToggleAgent0Check}
              onReset={handleResetAgent0}
              onJumpToTab={handleJumpToTab}
            />
          ) : activeNav === 'roadmap' ? (
            <ClientRoadmapView
              session={agent0Session}
              onNavigate={(tab) => setActiveNav(tab)}
              onToggleCheck={handleToggleAgent0Check}
            />
          ) : activeNav === 'deadlines' ? (
            <CountryIntelligenceView
              country={selectedCountry}
              allCountries={COUNTRY_PROFILES}
              onSelectCountry={handleSelectCountry}
              selectedFyeCode={selectedFyeCode}
              onSelectFyeCode={handleSelectFyeCode}
              taxYear={taxYear}
              agent0Highlights={agent0Output.highlights}
              focusRowId={focusTarget?.tab === 'deadlines' ? focusTarget.id : undefined}
              onReturnToAgent0={() => setActiveNav('agent0')}
              onOpenRoadmap={() => setActiveNav('roadmap')}
              onResetAgent0={handleResetAgent0}
            />
          ) : activeNav === 'events' ? (
            <MasterComplianceDashboard
              highlightedEventIds={
                agent0Output.highlights.active ? agent0Output.highlights.eventIds : []
              }
              preferredEventId={
                focusTarget?.tab === 'events'
                  ? focusTarget.id
                  : agent0Output.highlights.active
                    ? agent0Output.highlights.primaryEventId
                    : undefined
              }
              highlightedDomains={
                agent0Output.highlights.active
                  ? agent0Output.highlights.eventDomainFocus
                  : []
              }
              agent0Summary={
                agent0Output.highlights.active
                  ? agent0Output.highlights.summary
                  : undefined
              }
              onReturnToAgent0={() => setActiveNav('agent0')}
              onResetAgent0={handleResetAgent0}
            />
          ) : activeNav === 'comparison' ? (
            <GlobalComparisonView
              countries={COUNTRY_PROFILES}
              onSelectCountry={handleSelectCountry}
              highlightedRowKeys={
                agent0Output.highlights.active
                  ? agent0Output.highlights.comparisonRowKeys
                  : []
              }
              highlightedCountryIds={
                agent0Output.highlights.active
                  ? agent0Output.highlights.comparisonCountryIds
                  : []
              }
              agent0Summary={
                agent0Output.highlights.active
                  ? agent0Output.highlights.summary
                  : undefined
              }
              onReturnToAgent0={() => setActiveNav('agent0')}
              onResetAgent0={handleResetAgent0}
            />
          ) : (
            <SourcesGovernanceView
              country={selectedCountry}
              highlightedSourceNames={
                agent0Output.highlights.active
                  ? agent0Output.highlights.sourceNames
                  : []
              }
              highlightedUpdateCategories={
                agent0Output.highlights.active
                  ? agent0Output.highlights.updateCategories
                  : []
              }
              agent0Summary={
                agent0Output.highlights.active
                  ? agent0Output.highlights.summary
                  : undefined
              }
              onOpenAgent0={() => setActiveNav('agent0')}
              onResetAgent0={handleResetAgent0}
            />
          )}
        </div>

        {/* Subtle Slim Footer Disclaimer linking to Sources & Governance */}
        <footer className="px-5 py-2 border-t border-slate-800/80 bg-slate-950 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            Research &amp; compliance tool — verify entity-specific filing dates against official notices &amp; annual circulars.
          </span>
          <button
            onClick={() => setActiveNav('governance')}
            className="text-sky-400 hover:underline font-medium"
          >
            Sources &amp; Governance →
          </button>
        </footer>
      </main>
    </div>
  );
}
