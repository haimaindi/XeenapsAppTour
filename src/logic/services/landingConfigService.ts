import { BRAND_ASSETS, SPREADSHEET_CONFIG } from '@ui/styles/assets';

export interface LandingConfig {
  exploreMaindiUrl: string;
  addOnStorageUrl: string;
  upgradeUrl: string;
  maindiLogoUrl: string;
  xeenapsLogoUrl: string;
  fetchedAt: number;
}

const LANDING_CONFIG_CACHE_KEY = 'xeenaps_landing_config_cache_v2';
const LANDING_CONFIG_TTL_MS = 5 * 60 * 1000;

const DEFAULT_LANDING_CONFIG: LandingConfig = {
  exploreMaindiUrl: SPREADSHEET_CONFIG.EXPLORE_MAINDI_FALLBACK,
  addOnStorageUrl: SPREADSHEET_CONFIG.ADD_ON_STORAGE_FALLBACK,
  upgradeUrl: SPREADSHEET_CONFIG.UPGRADE_FALLBACK,
  maindiLogoUrl: BRAND_ASSETS.MAINDI_LOGO,
  xeenapsLogoUrl: BRAND_ASSETS.LOGO_FULL,
  fetchedAt: 0,
};

let inMemoryLandingConfig: LandingConfig | null = null;
let inFlightLandingFetch: Promise<LandingConfig> | null = null;

export const normalizeExternalHttpUrl = (rawUrl: string, fallback: string): string => {
  const cleaned = String(rawUrl || '')
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!cleaned) return fallback;

  const lower = cleaned.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return fallback;
  }

  const candidate = /^https?:\/\//i.test(cleaned)
    ? cleaned
    : `https://${cleaned.replace(/^\/+/, '')}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
};

export const openExternalUrl = (
  rawUrl: string,
  fallback: string = SPREADSHEET_CONFIG.EXPLORE_MAINDI_FALLBACK
): void => {
  const safeUrl = normalizeExternalHttpUrl(rawUrl, fallback);
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = safeUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
};

const parseCsvRows = (csvText: string): string[][] => {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const normalized = String(csvText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\n' && !inQuotes) {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell !== '' || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
};

const sanitizeConfig = (raw: Partial<LandingConfig> | null | undefined): LandingConfig => ({
  exploreMaindiUrl: normalizeExternalHttpUrl(
    raw?.exploreMaindiUrl || '',
    DEFAULT_LANDING_CONFIG.exploreMaindiUrl
  ),
  addOnStorageUrl: normalizeExternalHttpUrl(
    raw?.addOnStorageUrl || '',
    DEFAULT_LANDING_CONFIG.addOnStorageUrl
  ),
  upgradeUrl: normalizeExternalHttpUrl(
    raw?.upgradeUrl || '',
    DEFAULT_LANDING_CONFIG.upgradeUrl
  ),
  maindiLogoUrl: normalizeExternalHttpUrl(
    raw?.maindiLogoUrl || '',
    DEFAULT_LANDING_CONFIG.maindiLogoUrl
  ),
  xeenapsLogoUrl: normalizeExternalHttpUrl(
    raw?.xeenapsLogoUrl || '',
    DEFAULT_LANDING_CONFIG.xeenapsLogoUrl
  ),
  fetchedAt: typeof raw?.fetchedAt === 'number' ? raw.fetchedAt : 0,
});

const readPersistedLandingConfig = (): LandingConfig | null => {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(LANDING_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LandingConfig>;
    return sanitizeConfig(parsed);
  } catch {
    return null;
  }
};

const persistLandingConfig = (config: LandingConfig): void => {
  inMemoryLandingConfig = config;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LANDING_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
};

const fetchCsvText = async (url: string): Promise<string | null> => {
  try {
    const response = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!response.ok) return null;
    const text = await response.text();
    if (!text || text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
      return null;
    }
    return text;
  } catch {
    return null;
  }
};

const parseLandingSheetCsv = (csvText: string): Partial<LandingConfig> => {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return {};

  const dataRows = rows.slice(1);
  // Landing sheet cell C2 corresponds to row 2 (index 1 in full sheet, index 0 in dataRows), column C (index 2)
  const cellC2 = dataRows[0]?.[2] || '';
  const generalRow = dataRows.find(
    (r) =>
      (r[0] || '').toLowerCase() === 'general' ||
      (r[1] || '').toLowerCase() === 'general'
  );
  const addOnRow = dataRows.find((r) => (r[1] || '').toLowerCase().includes('add-on'));
  const upgradeRow = dataRows.find((r) => (r[1] || '').toLowerCase().includes('upgrade'));

  const rawExplore = cellC2 || generalRow?.[2] || '';
  const rawAddOn = addOnRow?.[2] || dataRows[1]?.[2] || '';
  const rawUpgrade = upgradeRow?.[2] || dataRows[2]?.[2] || '';

  return {
    ...(rawExplore
      ? {
          exploreMaindiUrl: normalizeExternalHttpUrl(
            rawExplore,
            DEFAULT_LANDING_CONFIG.exploreMaindiUrl
          ),
        }
      : {}),
    ...(rawAddOn
      ? {
          addOnStorageUrl: normalizeExternalHttpUrl(
            rawAddOn,
            DEFAULT_LANDING_CONFIG.addOnStorageUrl
          ),
        }
      : {}),
    ...(rawUpgrade
      ? {
          upgradeUrl: normalizeExternalHttpUrl(
            rawUpgrade,
            DEFAULT_LANDING_CONFIG.upgradeUrl
          ),
        }
      : {}),
  };
};

const parsePublicAssetSheetCsv = (csvText: string): Partial<LandingConfig> => {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return {};

  const dataRows = rows.slice(1);
  // Public Asset sheet cell B2 corresponds to row 2 (index 0 in dataRows), column B (index 1)
  const maindiRow = dataRows.find((r) => (r[0] || '').toLowerCase().includes('maindi'));
  const xeenapsRow = dataRows.find((r) => (r[0] || '').toLowerCase().includes('xeenaps'));

  const rawMaindiLogo = maindiRow?.[1] || dataRows[0]?.[1] || '';
  const rawXeenapsLogo = xeenapsRow?.[1] || dataRows[1]?.[1] || '';

  return {
    ...(rawMaindiLogo
      ? {
          maindiLogoUrl: normalizeExternalHttpUrl(
            rawMaindiLogo,
            DEFAULT_LANDING_CONFIG.maindiLogoUrl
          ),
        }
      : {}),
    ...(rawXeenapsLogo
      ? {
          xeenapsLogoUrl: normalizeExternalHttpUrl(
            rawXeenapsLogo,
            DEFAULT_LANDING_CONFIG.xeenapsLogoUrl
          ),
        }
      : {}),
  };
};

export const getCachedLandingConfig = (): LandingConfig => {
  if (inMemoryLandingConfig) return inMemoryLandingConfig;
  const persisted = readPersistedLandingConfig();
  if (persisted) {
    inMemoryLandingConfig = persisted;
    return persisted;
  }
  return DEFAULT_LANDING_CONFIG;
};

export const fetchLandingConfig = async (forceRefresh = false): Promise<LandingConfig> => {
  const cached = getCachedLandingConfig();
  if (
    !forceRefresh &&
    cached.fetchedAt > 0 &&
    Date.now() - cached.fetchedAt < LANDING_CONFIG_TTL_MS
  ) {
    return cached;
  }

  if (inFlightLandingFetch && !forceRefresh) {
    return inFlightLandingFetch;
  }

  const promise = (async (): Promise<LandingConfig> => {
    const [landingCsv, publicAssetCsv] = await Promise.all([
      fetchCsvText(SPREADSHEET_CONFIG.LANDING_CONFIG_CSV),
      fetchCsvText(SPREADSHEET_CONFIG.PUBLIC_ASSET_CSV),
    ]);

    const landingPartial = landingCsv ? parseLandingSheetCsv(landingCsv) : {};
    const assetPartial = publicAssetCsv ? parsePublicAssetSheetCsv(publicAssetCsv) : {};

    const merged = sanitizeConfig({
      ...cached,
      ...landingPartial,
      ...assetPartial,
      fetchedAt: Date.now(),
    });

    persistLandingConfig(merged);
    return merged;
  })().finally(() => {
    if (inFlightLandingFetch === promise) {
      inFlightLandingFetch = null;
    }
  });

  inFlightLandingFetch = promise;
  return promise;
};
