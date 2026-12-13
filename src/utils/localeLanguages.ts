export interface LanguageOption {
  code: string;
  shortCode: string;
  tvdbCode: string;
  flag: string;
  label: string;
}

export interface IsoLocaleValidationResult {
  valid: boolean;
  isEmpty: boolean;
  normalized: string;
  flag: string;
  displayName: string;
  error?: string;
}

export const DEFAULT_PRIMARY_LANGUAGE = 'fr-FR';

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'fr-FR', shortCode: 'FR', tvdbCode: 'fra', flag: '🇫🇷', label: 'Français (fr-FR)' },
  { code: 'en-US', shortCode: 'EN', tvdbCode: 'eng', flag: '🇺🇸', label: 'Anglais US (en-US)' },
  { code: 'en-GB', shortCode: 'EN', tvdbCode: 'eng', flag: '🇬🇧', label: 'Anglais UK (en-GB)' },
  { code: 'es-ES', shortCode: 'ES', tvdbCode: 'spa', flag: '🇪🇸', label: 'Espagnol (es-ES)' },
  { code: 'de-DE', shortCode: 'DE', tvdbCode: 'deu', flag: '🇩🇪', label: 'Allemand (de-DE)' },
  { code: 'it-IT', shortCode: 'IT', tvdbCode: 'ita', flag: '🇮🇹', label: 'Italien (it-IT)' },
  { code: 'pt-BR', shortCode: 'PT', tvdbCode: 'por', flag: '🇧🇷', label: 'Portugais BR (pt-BR)' },
  { code: 'pt-PT', shortCode: 'PT', tvdbCode: 'por', flag: '🇵🇹', label: 'Portugais PT (pt-PT)' },
  { code: 'nl-NL', shortCode: 'NL', tvdbCode: 'nld', flag: '🇳🇱', label: 'Néerlandais (nl-NL)' },
  { code: 'pl-PL', shortCode: 'PL', tvdbCode: 'pol', flag: '🇵🇱', label: 'Polonais (pl-PL)' },
  { code: 'ja-JP', shortCode: 'JA', tvdbCode: 'jpn', flag: '🇯🇵', label: 'Japonais (ja-JP)' },
  { code: 'ko-KR', shortCode: 'KO', tvdbCode: 'kor', flag: '🇰🇷', label: 'Coréen (ko-KR)' },
];

const ISO1_TO_TVDB: Record<string, string> = {
  fr: 'fra',
  en: 'eng',
  es: 'spa',
  de: 'deu',
  it: 'ita',
  pt: 'por',
  nl: 'nld',
  pl: 'pol',
  ja: 'jpn',
  ko: 'kor',
  sv: 'swe',
  da: 'dan',
  no: 'nor',
  nb: 'nob',
  nn: 'nno',
  fi: 'fin',
  tr: 'tur',
  ru: 'rus',
  zh: 'zho',
  uk: 'ukr',
  el: 'ell',
  cs: 'ces',
  hu: 'hun',
  ro: 'ron',
  he: 'heb',
  ar: 'ara',
  hi: 'hin',
  th: 'tha',
  vi: 'vie',
  id: 'ind',
  ms: 'msa',
  ca: 'cat',
  bg: 'bul',
  hr: 'hrv',
  sk: 'slk',
  sl: 'slv',
  et: 'est',
  lv: 'lav',
  lt: 'lit',
  is: 'isl',
};

const ISO1_TO_FLAG: Record<string, string> = {
  fr: '🇫🇷',
  en: '🇺🇸',
  es: '🇪🇸',
  de: '🇩🇪',
  it: '🇮🇹',
  pt: '🇵🇹',
  nl: '🇳🇱',
  pl: '🇵🇱',
  ja: '🇯🇵',
  ko: '🇰🇷',
  sv: '🇸🇪',
  da: '🇩🇰',
  no: '🇳🇴',
  fi: '🇫🇮',
  tr: '🇹🇷',
  ru: '🇷🇺',
  zh: '🇨🇳',
  uk: '🇺🇦',
  el: '🇬🇷',
  cs: '🇨🇿',
  hu: '🇭🇺',
  ro: '🇷🇴',
};

const REGION_TO_FLAG: Record<string, string> = {
  FR: '🇫🇷',
  US: '🇺🇸',
  GB: '🇬🇧',
  UK: '🇬🇧',
  CA: '🇨🇦',
  ES: '🇪🇸',
  MX: '🇲🇽',
  DE: '🇩🇪',
  IT: '🇮🇹',
  BR: '🇧🇷',
  PT: '🇵🇹',
  NL: '🇳🇱',
  BE: '🇧🇪',
  CH: '🇨🇭',
  PL: '🇵🇱',
  JP: '🇯🇵',
  KR: '🇰🇷',
};

const NON_LANGUAGE_ISO_CODES = new Set(['und', 'mul', 'zxx', 'mis']);

let cachedLangDisplayNames: Intl.DisplayNames | null | undefined;
let cachedRegionDisplayNames: Intl.DisplayNames | null | undefined;

function getLangDisplayNames(): Intl.DisplayNames | null {
  if (cachedLangDisplayNames !== undefined) return cachedLangDisplayNames;
  try {
    cachedLangDisplayNames = new Intl.DisplayNames(['fr'], {
      type: 'language',
      fallback: 'none',
    });
  } catch {
    cachedLangDisplayNames = null;
  }
  return cachedLangDisplayNames;
}

function getRegionDisplayNames(): Intl.DisplayNames | null {
  if (cachedRegionDisplayNames !== undefined) return cachedRegionDisplayNames;
  try {
    cachedRegionDisplayNames = new Intl.DisplayNames(['fr'], {
      type: 'region',
      fallback: 'none',
    });
  } catch {
    cachedRegionDisplayNames = null;
  }
  return cachedRegionDisplayNames;
}

function regionToFlagEmoji(region: string): string {
  const upper = region.toUpperCase();
  if (REGION_TO_FLAG[upper]) return REGION_TO_FLAG[upper];
  if (!/^[A-Z]{2}$/.test(upper) || upper === 'ZZ') return '🌐';
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65
  );
}

function capitalizeFirst(text: string): string {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function normalizeLocaleCode(raw?: string | null, fallback = DEFAULT_PRIMARY_LANGUAGE): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  const match = /^([a-zA-Z]{2,3})(?:[-_]([a-zA-Z]{2}))?$/.exec(trimmed);
  if (!match) return fallback;
  const lang = match[1].toLowerCase();
  const region = match[2] ? match[2].toUpperCase() : '';
  return region ? `${lang}-${region}` : lang;
}

export function validateIsoLocale(raw?: string | null): IsoLocaleValidationResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      isEmpty: true,
      normalized: '',
      flag: '🌐',
      displayName: '',
      error: 'Saisissez un code langue ISO (ex : fr-FR).',
    };
  }

  const match = /^([a-zA-Z]{2,3})(?:[-_]([a-zA-Z]{2}))?$/.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      isEmpty: false,
      normalized: '',
      flag: '🌐',
      displayName: '',
      error: 'Format ISO / BCP-47 attendu : xx ou xx-YY (ex : fr-FR, en-US, sv).',
    };
  }

  const lang = match[1].toLowerCase();
  const region = match[2] ? match[2].toUpperCase() : '';
  const normalized = region ? `${lang}-${region}` : lang;

  if (NON_LANGUAGE_ISO_CODES.has(lang)) {
    return {
      valid: false,
      isEmpty: false,
      normalized: '',
      flag: '🌐',
      displayName: '',
      error: `Code langue ISO « ${lang} » non pris en charge.`,
    };
  }

  const langNames = getLangDisplayNames();
  const resolvedLangName = langNames?.of(lang);
  const isKnownLang = langNames
    ? Boolean(resolvedLangName && resolvedLangName.toLowerCase() !== lang)
    : Boolean(ISO1_TO_TVDB[lang]);

  if (!isKnownLang) {
    return {
      valid: false,
      isEmpty: false,
      normalized: '',
      flag: '🌐',
      displayName: '',
      error: `Code langue ISO « ${lang} » inconnu.`,
    };
  }

  let resolvedRegionName = '';
  if (region) {
    if (region === 'ZZ') {
      return {
        valid: false,
        isEmpty: false,
        normalized: '',
        flag: '🌐',
        displayName: '',
        error: `Code pays ISO « ${region} » invalide.`,
      };
    }
    const regionNames = getRegionDisplayNames();
    const candidateRegion = regionNames?.of(region);
    const isKnownRegion = regionNames
      ? Boolean(
          candidateRegion &&
            candidateRegion.toUpperCase() !== region &&
            !candidateRegion.toLowerCase().includes('inconnue')
        )
      : Boolean(REGION_TO_FLAG[region]);

    if (!isKnownRegion) {
      return {
        valid: false,
        isEmpty: false,
        normalized: '',
        flag: '🌐',
        displayName: '',
        error: `Code pays ISO « ${region} » inconnu.`,
      };
    }
    resolvedRegionName = candidateRegion || region;
  }

  const flag = region ? regionToFlagEmoji(region) : ISO1_TO_FLAG[lang] || '🌐';
  const langLabel = capitalizeFirst(resolvedLangName || lang.toUpperCase());
  const displayName = resolvedRegionName ? `${langLabel} (${resolvedRegionName})` : langLabel;

  return {
    valid: true,
    isEmpty: false,
    normalized,
    flag,
    displayName,
  };
}

export function getBaseLanguageCode(locale?: string | null): string {
  const clean = (locale || '').trim().toLowerCase();
  const part = clean.split(/[-_]/)[0] || '';
  return /^[a-z]{2,3}$/.test(part) ? part : 'fr';
}

export function getShortLanguageCode(locale?: string | null): string {
  return getBaseLanguageCode(locale).slice(0, 2).toUpperCase();
}

export function toTvdbLanguageCode(locale?: string | null): string {
  const exact = SUPPORTED_LANGUAGES.find(
    opt => opt.code.toLowerCase() === (locale || '').trim().toLowerCase()
  );
  if (exact) return exact.tvdbCode;
  const base = getBaseLanguageCode(locale);
  if (base.length === 3) return base;
  return ISO1_TO_TVDB[base] || 'eng';
}

export function getLanguageMeta(locale?: string | null): LanguageOption {
  const raw = (locale || '').trim();
  const exact = SUPPORTED_LANGUAGES.find(opt => opt.code.toLowerCase() === raw.toLowerCase());
  if (exact) return exact;

  const base = getBaseLanguageCode(raw);
  const byBase = SUPPORTED_LANGUAGES.find(opt => getBaseLanguageCode(opt.code) === base);
  const region = raw.split(/[-_]/)[1]?.toUpperCase() || '';
  const flag = region ? regionToFlagEmoji(region) : byBase?.flag || ISO1_TO_FLAG[base] || '🌐';

  const isoInfo = validateIsoLocale(raw);
  return {
    code: normalizeLocaleCode(raw, base),
    shortCode: base.slice(0, 2).toUpperCase(),
    tvdbCode: toTvdbLanguageCode(raw),
    flag,
    label: isoInfo.valid
      ? `${isoInfo.displayName} (${isoInfo.normalized})`
      : byBase
        ? byBase.label
        : raw || base.toUpperCase(),
  };
}

export function formatProviderLanguageBadge(
  primaryLocale?: string | null,
  secondaryLocale?: string | null
): { flagText: string; codeText: string; fullText: string } {
  const pMeta = getLanguageMeta(primaryLocale || DEFAULT_PRIMARY_LANGUAGE);
  const cleanSec = (secondaryLocale || '').trim();
  if (!cleanSec || getBaseLanguageCode(cleanSec) === getBaseLanguageCode(pMeta.code)) {
    return {
      flagText: pMeta.flag,
      codeText: pMeta.shortCode,
      fullText: `${pMeta.flag} ${pMeta.shortCode}`,
    };
  }
  const sMeta = getLanguageMeta(cleanSec);
  return {
    flagText: `${pMeta.flag}/${sMeta.flag}`,
    codeText: `${pMeta.shortCode}+${sMeta.shortCode}`,
    fullText: `${pMeta.flag} ${pMeta.shortCode} + ${sMeta.flag} ${sMeta.shortCode}`,
  };
}
