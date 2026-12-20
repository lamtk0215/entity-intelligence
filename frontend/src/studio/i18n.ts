export type StudioLang = 'en' | 'zh';

const LANG_STORAGE_KEY = 'atlas.studio.lang';

export function loadStudioLang(): StudioLang {
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    return raw === 'zh' ? 'zh' : 'en';
  } catch {
    return 'en';
  }
}

export function saveStudioLang(lang: StudioLang): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export const STUDIO_I18N: Record<
  StudioLang,
  {
    appTitle: string;
    appSubtitle: string;
    backToAtlas: string;
    tabs: {
      overview: string;
      structure: string;
      entities: string;
      relationships: string;
      import: string;
      tax: string;
      rationalize: string;
      implementation: string;
      reports: string;
      settings: string;
    };
    chartModes: {
      ownership: string;
      flows: string;
      risk: string;
    };
    common: {
      loading: string;
      search: string;
      allJurisdictions: string;
      addEntity: string;
      delete: string;
      exportExcel: string;
      exportPdf: string;
      voicePlaceholder: string;
    };
  }
> = {
  en: {
    appTitle: 'Entity Rationalization Studio',
    appSubtitle: 'Corporate Structure & Tax Compliance Intelligence',
    backToAtlas: 'ATLAS Compliance',
    tabs: {
      overview: 'Overview',
      structure: 'Group Chart',
      entities: 'Entities',
      relationships: 'Relationships',
      import: 'Import',
      tax: 'Tax Intelligence',
      rationalize: 'Rationalize',
      implementation: 'Implementation',
      reports: 'Reports',
      settings: 'Import / Export / Settings',
    },
    chartModes: {
      ownership: 'Ownership',
      flows: 'Flows',
      risk: 'Risk',
    },
    common: {
      loading: 'Loading Studio...',
      search: 'Search entities...',
      allJurisdictions: 'All Jurisdictions',
      addEntity: 'Add Entity',
      delete: 'Delete',
      exportExcel: 'Export Excel',
      exportPdf: 'Export PDF',
      voicePlaceholder: 'Type or speak a chart edit command...',
    },
  },
  zh: {
    appTitle: '實體架構精簡工作台',
    appSubtitle: '企業股權架構與稅務合規智能平台',
    backToAtlas: '返回 ATLAS 合規',
    tabs: {
      overview: '總覽',
      structure: '集團架構圖',
      entities: '實體列表',
      relationships: '關聯與股權',
      import: '匯入資料',
      tax: '稅務情報',
      rationalize: '架構精簡分析',
      implementation: '執行計劃',
      reports: '報告匯出',
      settings: '匯入／匯出／設定',
    },
    chartModes: {
      ownership: '股權架構',
      flows: '資金／業務流',
      risk: '風險檢視',
    },
    common: {
      loading: '載入工作台中...',
      search: '搜尋實體...',
      allJurisdictions: '全部地區',
      addEntity: '新增實體',
      delete: '刪除',
      exportExcel: '匯出 Excel',
      exportPdf: '匯出 PDF',
      voicePlaceholder: '輸入或語音說出架構修改指令...',
    },
  },
};
