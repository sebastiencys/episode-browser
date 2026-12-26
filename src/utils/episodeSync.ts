import type {
  ClassifiedEpisode,
  EpisodeSource,
  EpisodeSyncMode,
  NameSyncConfig,
} from '../types/tmdb';
import { episodeMatchesQuery } from './episodeSearch';
import { getBaseLanguageCode } from './localeLanguages';
import {
  episodeDetachToken,
  episodeStableKey,
  type ShowManualPairings,
} from './manualPairings';

export const DEFAULT_NAME_SYNC_CONFIG: NameSyncConfig = {
  threshold: 0.72,
  sameDateBonus: 0.2,
  sameNumberBonus: 0.15,
};

function clampStep(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(max, Math.max(min, num));
  return Math.round(clamped * 100) / 100;
}

export function sanitizeNameSyncConfig(raw?: Partial<NameSyncConfig> | null): NameSyncConfig {
  return {
    threshold: clampStep(raw?.threshold, 0.4, 0.95, DEFAULT_NAME_SYNC_CONFIG.threshold),
    sameDateBonus: clampStep(raw?.sameDateBonus, 0, 1.0, DEFAULT_NAME_SYNC_CONFIG.sameDateBonus),
    sameNumberBonus: clampStep(
      raw?.sameNumberBonus,
      0,
      1.0,
      DEFAULT_NAME_SYNC_CONFIG.sameNumberBonus
    ),
  };
}

export interface EpisodeRowDiffs {
  hasMissing: boolean;
  hasNumberMismatch: boolean;
  hasTitleMismatch: boolean;
  hasDateMismatch: boolean;
  hasFinaleMismatch: boolean;
  hasAnyDiff: boolean;
}

export type DiffFilterKind = 'all' | 'missing' | 'number' | 'date' | 'finale' | 'title';

export interface DiffBreakdownCounts {
  any: number;
  missing: number;
  number: number;
  date: number;
  finale: number;
  title: number;
}

export interface EpisodeMatchInfo {
  method: 'exact' | 'fuzzy' | 'fallback' | 'manual';
  score: number;
  titleSim: number;
  dateBonus: number;
  numberBonus: number;
  matchedByDate: boolean;
  matchedByNumber: boolean;
}

export type DuplicateReason =
  | 'exact_title_and_date'
  | 'exact_title'
  | 'same_date_similar_title'
  | 'similar_title';

export interface AttachedDuplicateEpisode {
  episode: ClassifiedEpisode;
  reason: DuplicateReason;
  similarity: number;
}

export interface AlignedEpisodeRow {
  key: string;
  sortSeason: number;
  sortEpisode: number;
  cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>>;
  diffs: EpisodeRowDiffs;
  matchInfoBySource?: Partial<Record<EpisodeSource, EpisodeMatchInfo>>;
  duplicateEpisodesBySource?: Partial<Record<EpisodeSource, AttachedDuplicateEpisode[]>>;
  manualPairingId?: string;
  isManualDetached?: boolean;
}

export function rowMatchesDiffFilter(row: AlignedEpisodeRow, filter: DiffFilterKind): boolean {
  if (filter === 'all') return row.diffs.hasAnyDiff;
  if (filter === 'missing') return row.diffs.hasMissing;
  if (filter === 'number') return row.diffs.hasNumberMismatch;
  if (filter === 'date') return row.diffs.hasDateMismatch;
  if (filter === 'finale') return row.diffs.hasFinaleMismatch;
  if (filter === 'title') return row.diffs.hasTitleMismatch;
  return row.diffs.hasAnyDiff;
}

export function countDiffBreakdown(rows: AlignedEpisodeRow[]): DiffBreakdownCounts {
  const counts: DiffBreakdownCounts = {
    any: 0,
    missing: 0,
    number: 0,
    date: 0,
    finale: 0,
    title: 0,
  };
  for (const row of rows) {
    if (row.diffs.hasAnyDiff) counts.any += 1;
    if (row.diffs.hasMissing) counts.missing += 1;
    if (row.diffs.hasNumberMismatch) counts.number += 1;
    if (row.diffs.hasDateMismatch) counts.date += 1;
    if (row.diffs.hasFinaleMismatch) counts.finale += 1;
    if (row.diffs.hasTitleMismatch) counts.title += 1;
  }
  return counts;
}

export interface AlignedSeasonGroup {
  season: number;
  rows: AlignedEpisodeRow[];
}

export const SOURCE_ORDER: EpisodeSource[] = ['tmdb', 'tvdb', 'imdb'];

export function sortSourcesCanonical(sources: EpisodeSource[]): EpisodeSource[] {
  const unique = Array.from(new Set(sources));
  return unique.sort((a, b) => SOURCE_ORDER.indexOf(a) - SOURCE_ORDER.indexOf(b));
}

export function normalizeEpisodeTitle(title?: string | null): string {
  return (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeNumericToken(token: string): string {
  return /^\d+$/.test(token) ? token.replace(/^0+(?=\d)/, '') : token;
}

function extractTitleDigitList(normTitle: string): string[] {
  return (normTitle.match(/\d+/g) || []).map(normalizeNumericToken);
}

function tokenizeTitle(normTitle: string): string[] {
  if (!normTitle) return [];
  return normTitle.split(/\s+/).filter(Boolean).map(normalizeNumericToken);
}

const PART_MARKER_PREFIX_RE =
  /\b(?:part|partie|pt|ep|episode|chap|chapter|chapitre|act|acte|vol|volume|saison|season|tome|emission)(?:\s+(?:n|no|num|numero))?\s*(\d+)\b/g;
const PART_MARKER_SUFFIX_RE =
  /\b(\d+)(?:er|re|ere|eme|e|st|nd|rd|th)\s+(?:part|partie|pt|ep|episode|chap|chapter|chapitre|act|acte|vol|volume|saison|season|tome|emission)\b/g;

function extractPartNumbers(normTitle: string): string[] {
  const nums: string[] = [];
  for (const match of normTitle.matchAll(PART_MARKER_PREFIX_RE)) {
    nums.push(normalizeNumericToken(match[1]));
  }
  for (const match of normTitle.matchAll(PART_MARKER_SUFFIX_RE)) {
    nums.push(normalizeNumericToken(match[1]));
  }
  return nums;
}

function hasConflictingDigits(aNorm: string, bNorm: string): boolean {
  const aDigits = extractTitleDigitList(aNorm);
  const bDigits = extractTitleDigitList(bNorm);
  if (aDigits.length === 0 && bDigits.length === 0) return false;

  const aParts = extractPartNumbers(aNorm);
  const bParts = extractPartNumbers(bNorm);

  // Both titles have explicit part/episode markers: require identical part numbers
  if (aParts.length > 0 && bParts.length > 0) {
    return aParts.join('|') !== bParts.join('|');
  }

  // Only one title has an explicit part/episode marker: allow matching when the other title
  // contains that same number (even alongside prose digits like "années 70 (1)" vs "Partie 1"),
  // and block when it does not (e.g. "années 70 (1)" vs "Partie 2", or "Finale" vs "Partie 2").
  if (aParts.length > 0) {
    const bSet = new Set(bDigits);
    return !aParts.every(num => bSet.has(num));
  }
  if (bParts.length > 0) {
    const aSet = new Set(aDigits);
    return !bParts.every(num => aSet.has(num));
  }

  // Neither has explicit markers: if both contain digits, require identical digit sequences
  if (aDigits.length > 0 && bDigits.length > 0) {
    return aDigits.join('|') !== bDigits.join('|');
  }

  // Only one title contains prose digits (e.g. "17 ans", "années 70"): no conflict
  return false;
}

const STOPWORDS = new Set([
  // French articles, prepositions, conjunctions, pronouns, common auxiliaries
  'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'l', 'n',
  'et', 'ou', 'mais', 'donc', 'or', 'ni', 'car',
  'a', 'au', 'aux', 'en', 'dans', 'sur', 'sous', 'pour', 'par', 'avec', 'sans', 'chez', 'vers',
  'ce', 'cet', 'cette', 'ces', 'son', 'sa', 'ses', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes',
  'ne', 'pas', 'plus', 'que', 'qui', 'quoi', 'dont', 'est', 'sont',
  // English articles, prepositions, conjunctions, pronouns, common auxiliaries
  'the', 'an', 'of', 'to', 'in', 'on', 'at', 'for', 'by', 'with', 'from', 'into',
  'and', 'but', 'nor', 'is', 'are', 'was', 'were', 'be', 'as', 'it', 'its', 'this', 'that',
]);

function filterSignificantTokens(tokens: string[]): string[] {
  const filtered = tokens.filter(token => !STOPWORDS.has(token));
  return filtered.length > 0 ? filtered : tokens;
}

function sumTokenChars(tokens: Iterable<string>): number {
  let total = 0;
  for (const token of tokens) total += token.length;
  return total;
}

export function titleSimilarity(aNorm: string, bNorm: string): number {
  if (!aNorm || !bNorm) return 0;
  if (aNorm === bNorm) return 1;

  // Prevent e.g. "Part 1" matching "Part 2" or "Finale" matching "Finale (Partie 2)"
  if (hasConflictingDigits(aNorm, bNorm)) {
    return 0;
  }

  const aTokens = tokenizeTitle(aNorm);
  const bTokens = tokenizeTitle(bNorm);
  if (aTokens.length === 0 || bTokens.length === 0) return 0;

  const aSigTokens = filterSignificantTokens(aTokens);
  const bSigTokens = filterSignificantTokens(bTokens);

  const aSigSet = new Set(aSigTokens);
  const bSigSet = new Set(bSigTokens);
  let intersection = 0;
  let matchedChars = 0;
  for (const token of aSigSet) {
    if (bSigSet.has(token)) {
      intersection += 1;
      matchedChars += token.length;
    }
  }
  if (intersection === 0) return 0;

  // Identical significant words after stripping liaison words (e.g. "La Chute" vs "Chute")
  if (intersection === aSigSet.size && intersection === bSigSet.size) {
    return 0.9;
  }

  const aChars = sumTokenChars(aSigSet);
  const bChars = sumTokenChars(bSigSet);
  const unionChars = aChars + bChars - matchedChars;
  const charJaccard = unionChars > 0 ? matchedChars / unionChars : 0;

  const smallerSet = aSigSet.size <= bSigSet.size ? aSigSet : bSigSet;
  const smallerChars = sumTokenChars(smallerSet);
  const isFullTokenSubset =
    intersection === Math.min(aSigSet.size, bSigSet.size) &&
    (smallerSet.size >= 2 || smallerChars >= 6);

  if (isFullTokenSubset) {
    return 0.85;
  }

  if (
    aNorm.length >= 4 &&
    bNorm.length >= 4 &&
    (aNorm.includes(bNorm) || bNorm.includes(aNorm)) &&
    charJaccard >= 0.5
  ) {
    return Math.max(charJaccard, 0.8);
  }

  if (intersection >= 2 && aSigSet.size >= 2 && bSigSet.size >= 2) {
    // Raw character-weighted containment of significant words (e.g. "Affaire Chillou • ..."
    // vs "Affaire Chantal de Chillou": 14/21 = 66.7%) so the score matches user expectations
    // directly before adding configured date/numbering bonuses.
    return smallerChars > 0 ? matchedChars / smallerChars : 0;
  }

  return charJaccard;
}

const GENERIC_EPISODE_TITLE_RE =
  /^(?:episode|ep|emission|special|hors serie|bonus|part|partie|chapter|chapitre|pilote|pilot|finale|tba|tbd|untitled|sans titre|a venir|inconnu|unknown|to be announced|to be determined|preview|trailer|bande annonce|recap|resume)(?:\s+\d+)?$/;

const MIN_DUP_NORM_LENGTH = 3;
const DUP_SAME_DATE_MIN_SIM = 0.72;
const DUP_SIMILAR_TITLE_MIN_SIM = 0.85;

export function normalizeTitleForDuplicate(title?: string | null): string {
  // Replace apostrophes with spaces so French elisions like "L’affaire" match "Affaire"
  // (single-letter tokens like "l", "d", "n" are filtered by STOPWORDS in titleSimilarity).
  const spaced = (title || '').replace(/['’`]/g, ' ');
  return normalizeEpisodeTitle(spaced);
}

export function isGenericEpisodeTitle(normTitle: string): boolean {
  if (!normTitle || normTitle.length < MIN_DUP_NORM_LENGTH) return true;
  if (/^\d+$/.test(normTitle)) return true;
  return GENERIC_EPISODE_TITLE_RE.test(normTitle);
}

export function evaluateDuplicateEpisodeMatch(
  a: { normTitle: string; normSecondary: string; hasUsablePrimary: boolean; hasUsableSecondary: boolean; air: string },
  b: { normTitle: string; normSecondary: string; hasUsablePrimary: boolean; hasUsableSecondary: boolean; air: string }
): { reason: DuplicateReason; similarity: number } | null {
  let bestScore = 0;
  let hasExactTitle = false;

  if (a.hasUsablePrimary && b.hasUsablePrimary) {
    if (a.normTitle === b.normTitle) {
      hasExactTitle = true;
      bestScore = 1;
    } else {
      bestScore = Math.max(bestScore, titleSimilarity(a.normTitle, b.normTitle));
    }
  }

  if (!hasExactTitle && a.hasUsableSecondary && b.hasUsableSecondary) {
    if (a.normSecondary === b.normSecondary) {
      hasExactTitle = true;
      bestScore = 1;
    } else {
      bestScore = Math.max(bestScore, titleSimilarity(a.normSecondary, b.normSecondary));
    }
  }

  if (bestScore === 0) return null;

  const sameAirDate = Boolean(a.air && b.air && a.air === b.air);

  if (hasExactTitle && sameAirDate) {
    return { reason: 'exact_title_and_date', similarity: 1 };
  }
  if (hasExactTitle) {
    return { reason: 'exact_title', similarity: 1 };
  }
  if (sameAirDate && bestScore >= DUP_SAME_DATE_MIN_SIM) {
    return { reason: 'same_date_similar_title', similarity: bestScore };
  }
  if (bestScore >= DUP_SIMILAR_TITLE_MIN_SIM) {
    return { reason: 'similar_title', similarity: bestScore };
  }
  return null;
}

const DUP_REASON_RANK: Record<DuplicateReason, number> = {
  exact_title_and_date: 4,
  exact_title: 3,
  same_date_similar_title: 2,
  similar_title: 1,
};

function parseOptionalBaseLang(locale?: string | null): string | null {
  const clean = (locale || '').trim();
  return clean ? getBaseLanguageCode(clean) : null;
}

function computeHasTitleMismatch(present: ClassifiedEpisode[]): boolean {
  if (present.length < 2) return false;

  const entries = present.map(ep => {
    const primaryNorm = normalizeEpisodeTitle(ep.title);
    const primaryLang = parseOptionalBaseLang(ep.language);
    const secondaryNorm = normalizeEpisodeTitle(ep.secondaryTitle);
    const secondaryLang = parseOptionalBaseLang(ep.secondaryLanguage);
    const variantsByLang = new Map<string, string>();
    if (primaryLang && primaryNorm) variantsByLang.set(primaryLang, primaryNorm);
    if (secondaryLang && secondaryNorm) variantsByLang.set(secondaryLang, secondaryNorm);
    return {
      primaryNorm,
      secondaryNorm,
      variantsByLang,
      hasLang: Boolean(primaryLang || secondaryLang),
    };
  });

  if (!entries.some(e => e.hasLang)) {
    const titleKeys = new Set(entries.map(e => e.primaryNorm).filter(Boolean));
    return titleKeys.size > 1;
  }

  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const a = entries[i];
      const b = entries[j];
      const sharedLangs: string[] = [];
      for (const lang of a.variantsByLang.keys()) {
        if (b.variantsByLang.has(lang)) sharedLangs.push(lang);
      }

      if (sharedLangs.length > 0) {
        for (const lang of sharedLangs) {
          if (a.variantsByLang.get(lang) !== b.variantsByLang.get(lang)) {
            return true;
          }
        }
      } else {
        const aSet = new Set([a.primaryNorm, a.secondaryNorm].filter(Boolean));
        const bSet = new Set([b.primaryNorm, b.secondaryNorm].filter(Boolean));
        if (aSet.size === 0 || bSet.size === 0) continue;
        let anyMatch = false;
        for (const t of aSet) {
          if (bSet.has(t)) {
            anyMatch = true;
            break;
          }
        }
        if (!anyMatch) return true;
      }
    }
  }

  return false;
}

function computeRowDiffs(
  cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>>,
  loadedSources: EpisodeSource[]
): EpisodeRowDiffs {
  if (loadedSources.length < 2) {
    return {
      hasMissing: false,
      hasNumberMismatch: false,
      hasTitleMismatch: false,
      hasDateMismatch: false,
      hasFinaleMismatch: false,
      hasAnyDiff: false,
    };
  }

  const present = loadedSources
    .map(src => cells[src])
    .filter((ep): ep is ClassifiedEpisode => Boolean(ep));

  const hasMissing = present.length > 0 && present.length < loadedSources.length;

  const numberKeys = new Set(present.map(ep => `${ep.s}:${ep.e}`));
  const hasNumberMismatch = numberKeys.size > 1;

  const hasTitleMismatch = computeHasTitleMismatch(present);

  const dateKeys = new Set(present.map(ep => (ep.air || '').trim()).filter(Boolean));
  const hasDateMismatch = dateKeys.size > 1;

  const finaleKeys = new Set(present.map(ep => ep.finaleKind || 'standard'));
  const hasFinaleMismatch = present.length >= 2 && finaleKeys.size > 1;

  const hasAnyDiff =
    hasMissing ||
    hasNumberMismatch ||
    hasDateMismatch ||
    hasFinaleMismatch;

  return {
    hasMissing,
    hasNumberMismatch,
    hasTitleMismatch,
    hasDateMismatch,
    hasFinaleMismatch,
    hasAnyDiff,
  };
}

function buildRowsByNumbering(
  sources: EpisodeSource[],
  episodesBySource: Partial<Record<EpisodeSource, ClassifiedEpisode[]>>,
  loadedSources: EpisodeSource[]
): AlignedEpisodeRow[] {
  const bucketMap = new Map<
    string,
    { s: number; e: number; cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>> }
  >();

  for (const src of sources) {
    const list = episodesBySource[src] || [];
    for (const ep of list) {
      const key = `${ep.s}:${ep.e}`;
      let bucket = bucketMap.get(key);
      if (!bucket) {
        bucket = { s: ep.s, e: ep.e, cells: {} };
        bucketMap.set(key, bucket);
      }
      if (!bucket.cells[src]) {
        bucket.cells[src] = ep;
      }
    }
  }

  return Array.from(bucketMap.entries())
    .sort((a, b) => a[1].s - b[1].s || a[1].e - b[1].e)
    .map(([key, bucket]) => {
      const cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>> = {};
      for (const src of sources) {
        cells[src] = bucket.cells[src] ?? null;
      }
      return {
        key: `num-${key}`,
        sortSeason: bucket.s,
        sortEpisode: bucket.e,
        cells,
        diffs: computeRowDiffs(cells, loadedSources),
      };
    });
}

function getCandidateNormTitles(ep: ClassifiedEpisode): string[] {
  const norms = [normalizeEpisodeTitle(ep.title), normalizeEpisodeTitle(ep.secondaryTitle)].filter(
    Boolean
  );
  return Array.from(new Set(norms));
}

function buildRowsByName(
  sources: EpisodeSource[],
  episodesBySource: Partial<Record<EpisodeSource, ClassifiedEpisode[]>>,
  loadedSources: EpisodeSource[],
  nameSyncConfig: NameSyncConfig = DEFAULT_NAME_SYNC_CONFIG
): AlignedEpisodeRow[] {
  const config = sanitizeNameSyncConfig(nameSyncConfig);

  interface NameBucket {
    id: number;
    normTitles: string[];
    anchorSeason: number;
    anchorEpisode: number;
    cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>>;
    matchInfoBySource: Partial<Record<EpisodeSource, EpisodeMatchInfo>>;
  }

  const bucketHasAir = (bucket: NameBucket, air: string): boolean => {
    if (!air) return false;
    return Object.values(bucket.cells).some(cell => cell && cell.air.trim() === air);
  };

  const bucketHasNumber = (bucket: NameBucket, s: number, e: number): boolean => {
    return Object.values(bucket.cells).some(cell => cell && cell.s === s && cell.e === e);
  };

  const buckets: NameBucket[] = [];
  let nextId = 1;

  for (const src of sources) {
    const list = episodesBySource[src] || [];
    const usedBucketIds = new Set<number>();
    const pendingFuzzy: Array<{ ep: ClassifiedEpisode; norms: string[] }> = [];

    // Pass 1: exact normalized title match (against primary or secondary title)
    for (const ep of list) {
      const norms = getCandidateNormTitles(ep);
      if (norms.length === 0) {
        pendingFuzzy.push({ ep, norms });
        continue;
      }

      const exactMatch = buckets.find(
        b => !usedBucketIds.has(b.id) && norms.some(n => b.normTitles.includes(n))
      );
      if (exactMatch) {
        const matchedByDate = bucketHasAir(exactMatch, ep.air.trim());
        const matchedByNumber = bucketHasNumber(exactMatch, ep.s, ep.e);
        exactMatch.cells[src] = ep;
        exactMatch.matchInfoBySource[src] = {
          method: 'exact',
          score: 1,
          titleSim: 1,
          dateBonus: 0,
          numberBonus: 0,
          matchedByDate,
          matchedByNumber,
        };
        for (const n of norms) {
          if (!exactMatch.normTitles.includes(n)) exactMatch.normTitles.push(n);
        }
        usedBucketIds.add(exactMatch.id);
      } else {
        pendingFuzzy.push({ ep, norms });
      }
    }

    // Pass 2: configurable fuzzy title match with 1x same-date / same-number bonuses
    const pendingFallback: Array<{ ep: ClassifiedEpisode; norms: string[]; epAir: string }> = [];
    for (const { ep, norms } of pendingFuzzy) {
      let bestBucket: NameBucket | null = null;
      let bestRankScore = 0;
      let bestInfo: EpisodeMatchInfo | null = null;
      const epAir = ep.air.trim();

      if (norms.length > 0) {
        for (const b of buckets) {
          if (usedBucketIds.has(b.id) || b.normTitles.length === 0) continue;
          let maxTitleSim = 0;
          for (const epNorm of norms) {
            for (const bNorm of b.normTitles) {
              const sim = titleSimilarity(epNorm, bNorm);
              if (sim > maxTitleSim) maxTitleSim = sim;
            }
          }
          if (maxTitleSim <= 0) continue;

          const matchedByDate = bucketHasAir(b, epAir);
          const matchedByNumber = bucketHasNumber(b, ep.s, ep.e);
          const dateBonus = matchedByDate ? config.sameDateBonus : 0;
          const numberBonus = matchedByNumber ? config.sameNumberBonus : 0;
          const combinedScore = Math.min(1, maxTitleSim + dateBonus + numberBonus);

          if (combinedScore >= config.threshold) {
            // Tiny tie-breaker for matching season without bypassing the configured threshold
            const rankScore = combinedScore + (b.anchorSeason === ep.s ? 0.01 : 0);
            if (rankScore > bestRankScore) {
              bestRankScore = rankScore;
              bestBucket = b;
              bestInfo = {
                method: 'fuzzy',
                score: combinedScore,
                titleSim: maxTitleSim,
                dateBonus,
                numberBonus,
                matchedByDate,
                matchedByNumber,
              };
            }
          }
        }
      }

      if (bestBucket) {
        bestBucket.cells[src] = ep;
        if (bestInfo) {
          bestBucket.matchInfoBySource[src] = bestInfo;
        }
        for (const n of norms) {
          if (!bestBucket.normTitles.includes(n)) bestBucket.normTitles.push(n);
        }
        usedBucketIds.add(bestBucket.id);
      } else {
        pendingFallback.push({ ep, norms, epAir });
      }
    }

    // Pass 3: fallback among remaining unmatched episodes/buckets using 2x date & numbering bonuses
    // (same threshold), so very different titles sharing the same air date and numbering can still align.
    for (const { ep, norms, epAir } of pendingFallback) {
      let bestBucket: NameBucket | null = null;
      let bestRankScore = 0;
      let bestInfo: EpisodeMatchInfo | null = null;

      for (const b of buckets) {
        if (usedBucketIds.has(b.id)) continue;

        const matchedByDate = bucketHasAir(b, epAir);
        const matchedByNumber = bucketHasNumber(b, ep.s, ep.e);
        const dateBonus = matchedByDate ? config.sameDateBonus * 2 : 0;
        const numberBonus = matchedByNumber ? config.sameNumberBonus * 2 : 0;
        if (dateBonus === 0 && numberBonus === 0) continue;

        const hasDigitConflict =
          norms.length > 0 &&
          b.normTitles.length > 0 &&
          norms.every(epNorm => b.normTitles.every(bNorm => hasConflictingDigits(epNorm, bNorm)));
        if (hasDigitConflict) continue;

        let maxTitleSim = 0;
        for (const epNorm of norms) {
          for (const bNorm of b.normTitles) {
            const sim = titleSimilarity(epNorm, bNorm);
            if (sim > maxTitleSim) maxTitleSim = sim;
          }
        }

        const combinedScore = Math.min(1, maxTitleSim + dateBonus + numberBonus);
        if (combinedScore >= config.threshold) {
          const rankScore = combinedScore + (b.anchorSeason === ep.s ? 0.01 : 0);
          if (rankScore > bestRankScore) {
            bestRankScore = rankScore;
            bestBucket = b;
            bestInfo = {
              method: 'fallback',
              score: combinedScore,
              titleSim: maxTitleSim,
              dateBonus,
              numberBonus,
              matchedByDate,
              matchedByNumber,
            };
          }
        }
      }

      if (bestBucket) {
        bestBucket.cells[src] = ep;
        if (bestInfo) {
          bestBucket.matchInfoBySource[src] = bestInfo;
        }
        for (const n of norms) {
          if (!bestBucket.normTitles.includes(n)) bestBucket.normTitles.push(n);
        }
        usedBucketIds.add(bestBucket.id);
      } else {
        const created: NameBucket = {
          id: nextId++,
          normTitles: [...norms],
          anchorSeason: ep.s,
          anchorEpisode: ep.e,
          cells: { [src]: ep },
          matchInfoBySource: {},
        };
        buckets.push(created);
        usedBucketIds.add(created.id);
      }
    }
  }

  // Post-pass: attach orphan single-source episodes that look like duplicates of an already-matched
  // bucket (e.g. TVDB S03E05 sharing the same title as TMDB S01E05 + TVDB S01E05) directly onto
  // that bucket instead of displaying a misleading "Absent sur une source" orphan row at the bottom.
  const duplicateAttachmentsByBucketId = new Map<
    number,
    Partial<Record<EpisodeSource, AttachedDuplicateEpisode[]>>
  >();
  const removedBucketIds = new Set<number>();

  if (loadedSources.length >= 2) {
    const buildDupMeta = (ep: ClassifiedEpisode) => {
      const normTitle = normalizeTitleForDuplicate(ep.title);
      const normSecondary = normalizeTitleForDuplicate(ep.secondaryTitle);
      return {
        normTitle,
        normSecondary,
        hasUsablePrimary: !isGenericEpisodeTitle(normTitle),
        hasUsableSecondary: !isGenericEpisodeTitle(normSecondary),
        air: (ep.air || '').trim(),
      };
    };

    const anchorCandidates = buckets
      .map(bucket => {
        const presentSources = loadedSources.filter(src => Boolean(bucket.cells[src]));
        if (presentSources.length < 2) return null;
        return {
          bucket,
          metas: presentSources.map(src => buildDupMeta(bucket.cells[src]!)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (anchorCandidates.length > 0) {
      for (const bucket of buckets) {
        const presentSources = loadedSources.filter(src => Boolean(bucket.cells[src]));
        if (presentSources.length !== 1) continue;

        const orphanSrc = presentSources[0];
        const orphanEp = bucket.cells[orphanSrc];
        if (!orphanEp) continue;
        const orphanMeta = buildDupMeta(orphanEp);
        if (!orphanMeta.hasUsablePrimary && !orphanMeta.hasUsableSecondary) continue;

        let bestAnchor: NameBucket | null = null;
        let bestMatch: { reason: DuplicateReason; similarity: number } | null = null;

        for (const anchor of anchorCandidates) {
          if (anchor.bucket.id === bucket.id) continue;
          // Anchor must already have an episode for orphanSrc AND at least one other source
          if (!anchor.bucket.cells[orphanSrc]) continue;

          let anchorBest: { reason: DuplicateReason; similarity: number } | null = null;
          for (const m of anchor.metas) {
            const match = evaluateDuplicateEpisodeMatch(orphanMeta, m);
            if (!match) continue;
            if (
              !anchorBest ||
              DUP_REASON_RANK[match.reason] > DUP_REASON_RANK[anchorBest.reason] ||
              (DUP_REASON_RANK[match.reason] === DUP_REASON_RANK[anchorBest.reason] &&
                match.similarity > anchorBest.similarity)
            ) {
              anchorBest = match;
            }
          }
          if (!anchorBest) continue;

          if (
            !bestMatch ||
            DUP_REASON_RANK[anchorBest.reason] > DUP_REASON_RANK[bestMatch.reason] ||
            (DUP_REASON_RANK[anchorBest.reason] === DUP_REASON_RANK[bestMatch.reason] &&
              anchorBest.similarity > bestMatch.similarity)
          ) {
            bestMatch = anchorBest;
            bestAnchor = anchor.bucket;
          }
        }

        if (bestAnchor && bestMatch) {
          let bySource = duplicateAttachmentsByBucketId.get(bestAnchor.id);
          if (!bySource) {
            bySource = {};
            duplicateAttachmentsByBucketId.set(bestAnchor.id, bySource);
          }
          const list = bySource[orphanSrc] ?? [];
          list.push({
            episode: orphanEp,
            reason: bestMatch.reason,
            similarity: bestMatch.similarity,
          });
          list.sort((a, b) => a.episode.s - b.episode.s || a.episode.e - b.episode.e);
          bySource[orphanSrc] = list;
          removedBucketIds.add(bucket.id);
        }
      }
    }
  }

  return buckets
    .filter(bucket => !removedBucketIds.has(bucket.id))
    .map(bucket => {
      const cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>> = {};
      let primaryEp: ClassifiedEpisode | null = null;
      for (const src of sources) {
        const ep = bucket.cells[src] ?? null;
        cells[src] = ep;
        if (!primaryEp && ep) {
          primaryEp = ep;
        }
      }
      const sortSeason = primaryEp ? primaryEp.s : bucket.anchorSeason;
      const sortEpisode = primaryEp ? primaryEp.e : bucket.anchorEpisode;
      const attached = duplicateAttachmentsByBucketId.get(bucket.id);

      return {
        key: `name-${bucket.id}`,
        sortSeason,
        sortEpisode,
        cells,
        diffs: computeRowDiffs(cells, loadedSources),
        matchInfoBySource:
          Object.keys(bucket.matchInfoBySource).length > 0 ? bucket.matchInfoBySource : undefined,
        duplicateEpisodesBySource:
          attached && Object.keys(attached).length > 0 ? attached : undefined,
      };
    })
    .sort((a, b) => a.sortSeason - b.sortSeason || a.sortEpisode - b.sortEpisode);
}

function buildRowsByDate(
  sources: EpisodeSource[],
  episodesBySource: Partial<Record<EpisodeSource, ClassifiedEpisode[]>>,
  loadedSources: EpisodeSource[]
): AlignedEpisodeRow[] {
  interface DateBucket {
    id: number;
    air: string;
    anchorSeason: number;
    anchorEpisode: number;
    cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>>;
  }

  const buckets: DateBucket[] = [];
  let nextId = 1;

  for (const src of sources) {
    const list = episodesBySource[src] || [];
    const usedBucketIds = new Set<number>();

    for (const ep of list) {
      const air = ep.air.trim();
      let matched: DateBucket | undefined;

      if (air) {
        // Match first available bucket on the same date (supports same-day double episodes in order)
        matched = buckets.find(b => !usedBucketIds.has(b.id) && b.air === air);
      }

      if (matched) {
        matched.cells[src] = ep;
        usedBucketIds.add(matched.id);
      } else {
        const created: DateBucket = {
          id: nextId++,
          air,
          anchorSeason: ep.s,
          anchorEpisode: ep.e,
          cells: { [src]: ep },
        };
        buckets.push(created);
        usedBucketIds.add(created.id);
      }
    }
  }

  return buckets
    .map(bucket => {
      const cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>> = {};
      let primaryEp: ClassifiedEpisode | null = null;
      for (const src of sources) {
        const ep = bucket.cells[src] ?? null;
        cells[src] = ep;
        if (!primaryEp && ep) {
          primaryEp = ep;
        }
      }
      const sortSeason = primaryEp ? primaryEp.s : bucket.anchorSeason;
      const sortEpisode = primaryEp ? primaryEp.e : bucket.anchorEpisode;

      return {
        key: `date-${bucket.id}`,
        sortSeason,
        sortEpisode,
        cells,
        diffs: computeRowDiffs(cells, loadedSources),
      };
    })
    .sort((a, b) => a.sortSeason - b.sortSeason || a.sortEpisode - b.sortEpisode);
}

export function alignEpisodesAcrossSources(options: {
  sources: EpisodeSource[];
  episodesBySource: Partial<Record<EpisodeSource, ClassifiedEpisode[]>>;
  loadedSources: EpisodeSource[];
  syncMode: EpisodeSyncMode;
  query: string;
  season: string;
  nameSyncConfig?: NameSyncConfig;
  manualPairings?: ShowManualPairings | null;
}): {
  allRowsCount: number;
  seasonScopedCount: number;
  filteredRows: AlignedEpisodeRow[];
  diffRowsCount: number;
  groupedBySeason: AlignedSeasonGroup[];
} {
  const orderedSources = sortSourcesCanonical(options.sources);
  const loadedSet = new Set(options.loadedSources);
  const activeLoaded = orderedSources.filter(s => loadedSet.has(s));

  const manual = options.manualPairings;
  const hasManualRules = Boolean(
    manual && (manual.pairings.length > 0 || manual.detached.length > 0)
  );

  let rows: AlignedEpisodeRow[];

  if (!hasManualRules || !manual) {
    if (options.syncMode === 'name') {
      rows = buildRowsByName(
        orderedSources,
        options.episodesBySource,
        activeLoaded,
        options.nameSyncConfig
      );
    } else if (options.syncMode === 'date') {
      rows = buildRowsByDate(orderedSources, options.episodesBySource, activeLoaded);
    } else {
      rows = buildRowsByNumbering(orderedSources, options.episodesBySource, activeLoaded);
    }
  } else {
    const detachedSet = new Set(manual.detached);
    const episodeLookup = new Map<EpisodeSource, Map<string, ClassifiedEpisode>>();
    for (const src of orderedSources) {
      const map = new Map<string, ClassifiedEpisode>();
      for (const ep of options.episodesBySource[src] || []) {
        map.set(episodeStableKey(ep), ep);
      }
      episodeLookup.set(src, map);
    }

    const reservedTokens = new Set<string>();
    const manualRows: AlignedEpisodeRow[] = [];

    for (const pairing of manual.pairings) {
      const cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>> = {};
      const matchInfoBySource: Partial<Record<EpisodeSource, EpisodeMatchInfo>> = {};
      let primaryEp: ClassifiedEpisode | null = null;
      let presentCount = 0;

      for (const src of orderedSources) {
        const key = pairing.cells[src];
        if (!key) {
          cells[src] = null;
          continue;
        }
        const token = episodeDetachToken(src, key);
        if (reservedTokens.has(token)) {
          cells[src] = null;
          continue;
        }
        const ep = episodeLookup.get(src)?.get(key) ?? null;
        if (ep) {
          cells[src] = ep;
          presentCount += 1;
          reservedTokens.add(token);
          if (!primaryEp) {
            primaryEp = ep;
          } else {
            matchInfoBySource[src] = {
              method: 'manual',
              score: 1,
              titleSim: 1,
              dateBonus: 0,
              numberBonus: 0,
              matchedByDate: false,
              matchedByNumber: false,
            };
          }
        } else {
          cells[src] = null;
        }
      }

      if (presentCount > 0 && primaryEp) {
        manualRows.push({
          key: `manual-${pairing.id}`,
          sortSeason: primaryEp.s,
          sortEpisode: primaryEp.e,
          cells,
          diffs: computeRowDiffs(cells, activeLoaded),
          matchInfoBySource:
            Object.keys(matchInfoBySource).length > 0 ? matchInfoBySource : undefined,
          manualPairingId: pairing.id,
        });
      }
    }

    const detachedRows: AlignedEpisodeRow[] = [];
    const remainingBySource: Partial<Record<EpisodeSource, ClassifiedEpisode[]>> = {};

    for (const src of orderedSources) {
      const remaining: ClassifiedEpisode[] = [];
      for (const ep of options.episodesBySource[src] || []) {
        const epKey = episodeStableKey(ep);
        const token = episodeDetachToken(src, epKey);
        if (reservedTokens.has(token)) continue;
        if (detachedSet.has(token)) {
          const cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>> = {};
          for (const s of orderedSources) {
            cells[s] = s === src ? ep : null;
          }
          detachedRows.push({
            key: `detached-${src}-${epKey}`,
            sortSeason: ep.s,
            sortEpisode: ep.e,
            cells,
            diffs: computeRowDiffs(cells, activeLoaded),
            isManualDetached: true,
          });
          continue;
        }
        remaining.push(ep);
      }
      remainingBySource[src] = remaining;
    }

    let autoRows: AlignedEpisodeRow[];
    if (options.syncMode === 'name') {
      autoRows = buildRowsByName(
        orderedSources,
        remainingBySource,
        activeLoaded,
        options.nameSyncConfig
      );
    } else if (options.syncMode === 'date') {
      autoRows = buildRowsByDate(orderedSources, remainingBySource, activeLoaded);
    } else {
      autoRows = buildRowsByNumbering(orderedSources, remainingBySource, activeLoaded);
    }

    rows = [...manualRows, ...detachedRows, ...autoRows].sort(
      (a, b) => a.sortSeason - b.sortSeason || a.sortEpisode - b.sortEpisode
    );
  }

  const seasonScoped =
    options.season === 'all'
      ? rows
      : rows.filter(row => {
          const present = orderedSources
            .map(src => row.cells[src])
            .filter((ep): ep is ClassifiedEpisode => Boolean(ep));
          if (present.some(ep => String(ep.s) === String(options.season))) return true;
          return orderedSources.some(src =>
            (row.duplicateEpisodesBySource?.[src] || []).some(
              dup => String(dup.episode.s) === String(options.season)
            )
          );
        });

  const cleanQuery = options.query.trim();
  const filteredRows = cleanQuery
    ? seasonScoped.filter(row =>
        orderedSources.some(src => {
          const ep = row.cells[src];
          if (ep && episodeMatchesQuery(ep, cleanQuery)) return true;
          return (row.duplicateEpisodesBySource?.[src] || []).some(dup =>
            episodeMatchesQuery(dup.episode, cleanQuery)
          );
        })
      )
    : seasonScoped;

  const groupMap = new Map<number, AlignedEpisodeRow[]>();
  for (const row of filteredRows) {
    const groupSeason =
      options.season !== 'all' ? Number(options.season) : row.sortSeason;
    const list = groupMap.get(groupSeason);
    if (list) {
      list.push(row);
    } else {
      groupMap.set(groupSeason, [row]);
    }
  }

  const groupedBySeason = Array.from(groupMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([season, seasonRows]) => ({
      season,
      rows: seasonRows,
    }));

  const diffRowsCount = filteredRows.filter(r => r.diffs.hasAnyDiff).length;

  return {
    allRowsCount: rows.length,
    seasonScopedCount: seasonScoped.length,
    filteredRows,
    diffRowsCount,
    groupedBySeason,
  };
}
