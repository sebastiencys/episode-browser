import type { ClassifiedEpisode } from '../types/tmdb';
import { foldSearchText } from './episodeSearch';
import { getBaseLanguageCode } from './localeLanguages';

const MS_PER_DAY = 86_400_000;

export function parseIsoDateUtcMs(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

export function computeDateDeltaDays(
  referenceAir: string | null | undefined,
  targetAir: string | null | undefined
): number | null {
  const refMs = parseIsoDateUtcMs(referenceAir);
  const targetMs = parseIsoDateUtcMs(targetAir);
  if (refMs === null || targetMs === null) return null;
  return Math.round((targetMs - refMs) / MS_PER_DAY);
}

export function formatDateDeltaLabel(deltaDays: number | null): string {
  if (deltaDays === null || deltaDays === 0) return '';
  return deltaDays > 0 ? `+${deltaDays} j` : `${deltaDays} j`;
}

function normalizeTokenForDiff(raw: string): string {
  const folded = foldSearchText(raw)
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/^0+(?=\d)/, '');
  return folded;
}

export interface TitleDiffSegment {
  text: string;
  diff: boolean;
}

export function computeTitleDiffSegments(
  title: string,
  referenceTitle: string
): TitleDiffSegment[] {
  if (!title) return [];
  if (!referenceTitle) return [{ text: title, diff: false }];

  const refTokens = new Set(
    referenceTitle
      .split(/(\s+|['’\-–—:;,./()[\]!?«»"•]+)/)
      .map(normalizeTokenForDiff)
      .filter(Boolean)
  );

  const parts = title.split(/(\s+)/);
  const rawSegments: TitleDiffSegment[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      rawSegments.push({ text: part, diff: false });
      continue;
    }

    // Split internal punctuation while preserving exact original text
    const subParts = part.split(/(['’\-–—:;,./()[\]!?«»"•]+)/);
    for (const sub of subParts) {
      if (!sub) continue;
      const norm = normalizeTokenForDiff(sub);
      if (!norm) {
        rawSegments.push({ text: sub, diff: false });
      } else {
        rawSegments.push({ text: sub, diff: !refTokens.has(norm) });
      }
    }
  }

  // Merge adjacent segments with identical diff flag
  const merged: TitleDiffSegment[] = [];
  for (const seg of rawSegments) {
    const prev = merged[merged.length - 1];
    if (prev && prev.diff === seg.diff) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}

function parseOptionalBaseLang(locale?: string | null): string | null {
  const clean = (locale || '').trim();
  return clean ? getBaseLanguageCode(clean) : null;
}

function normalizeForCompare(text: string): string {
  return foldSearchText(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveBestReferenceTitle(
  ep: Pick<ClassifiedEpisode, 'title' | 'secondaryTitle' | 'language' | 'secondaryLanguage'>,
  referenceEp: Pick<
    ClassifiedEpisode,
    'title' | 'secondaryTitle' | 'language' | 'secondaryLanguage'
  >
): string | null {
  const refPrimary = (referenceEp.title || '').trim();
  const refSecondary = (referenceEp.secondaryTitle || '').trim();
  if (!refPrimary && !refSecondary) return null;

  const epTitle = (ep.title || '').trim();
  const epNorm = normalizeForCompare(epTitle);
  const refPrimaryNorm = normalizeForCompare(refPrimary);
  const refSecondaryNorm = normalizeForCompare(refSecondary);

  // Exact normalized match against either reference title wins immediately
  if (epNorm && refSecondary && epNorm === refSecondaryNorm) return refSecondary;
  if (epNorm && refPrimary && epNorm === refPrimaryNorm) return refPrimary;

  const epBase = parseOptionalBaseLang(ep.language);
  const refPrimaryBase = parseOptionalBaseLang(referenceEp.language);
  const refSecondaryBase = parseOptionalBaseLang(referenceEp.secondaryLanguage);

  // When both primary languages are known and differ (e.g. OMDb EN vs TMDB FR),
  // prefer the matching-language secondary title, or skip word-level diff if unavailable.
  if (epBase && refPrimaryBase && epBase !== refPrimaryBase) {
    if (refSecondary && (!refSecondaryBase || refSecondaryBase === epBase)) {
      return refSecondary;
    }
    return null;
  }

  if (!refSecondary) return refPrimary || null;
  if (!refPrimary) return refSecondary || null;

  if (epBase && refSecondaryBase && epBase === refSecondaryBase && epBase !== refPrimaryBase) {
    return refSecondary;
  }
  if (epBase && refPrimaryBase && epBase === refPrimaryBase) {
    return refPrimary;
  }

  // Fallback when language tags are absent: choose candidate with highest word overlap
  const epTokens = new Set(epNorm.split(' ').filter(Boolean));
  if (epTokens.size === 0) return refPrimary;
  const countShared = (norm: string) => {
    let shared = 0;
    for (const tok of new Set(norm.split(' ').filter(Boolean))) {
      if (epTokens.has(tok)) shared += 1;
    }
    return shared;
  };
  return countShared(refSecondaryNorm) > countShared(refPrimaryNorm) ? refSecondary : refPrimary;
}
