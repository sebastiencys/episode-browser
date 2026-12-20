import type { RecentShowEntry } from '../types/tmdb';

export interface ParsedTmdbInput {
  mediaType: 'tv' | 'movie';
  id: number;
  canonicalUrl: string;
}

const TMDB_PATH_RE =
  /^(?:(?:https?:\/\/)?(?:www\.)?themoviedb\.org\/)?\/?(tv|movie)\/(\d+)(?:[-/?#].*)?$/i;

export function parseTmdbInput(raw: string): ParsedTmdbInput | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = TMDB_PATH_RE.exec(trimmed);
  if (!match) return null;

  const mediaType = match[1].toLowerCase() === 'movie' ? 'movie' : 'tv';
  const id = Number(match[2]);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  return {
    mediaType,
    id,
    canonicalUrl: `https://www.themoviedb.org/${mediaType}/${encodeURIComponent(String(id))}`,
  };
}

/**
 * Returns the trimmed prefix before the last space once the user has typed at least one space
 * (so live TMDB autocomplete triggers on word completion rather than every keystroke).
 */
export function extractWordBoundaryQuery(raw: string): string {
  if (!raw || parseTmdbInput(raw)) return '';
  const lastSpaceIdx = raw.lastIndexOf(' ');
  if (lastSpaceIdx <= 0) return '';
  return raw.slice(0, lastSpaceIdx).trim().replace(/\s+/g, ' ');
}

export function normalizeTmdbSearchQuery(raw: string): string {
  return raw
    .replace(/[’‘]/g, "'")
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}

function normalizeMatchText(raw: string): string {
  return normalizeTmdbSearchQuery(raw).toLowerCase().trim();
}

export function filterHistorySuggestions(
  rawQuery: string,
  recentShows: RecentShowEntry[],
  recentSearches: string[],
  limits: { maxShows?: number; maxSearches?: number } = {}
): {
  shows: RecentShowEntry[];
  searches: string[];
} {
  const maxShows = limits.maxShows ?? 5;
  const maxSearches = limits.maxSearches ?? 4;
  const normQuery = normalizeMatchText(rawQuery);

  if (!normQuery) {
    return {
      shows: recentShows.slice(0, maxShows),
      searches: recentSearches.slice(0, Math.min(maxSearches, 3)),
    };
  }

  const shows = recentShows
    .filter(show => normalizeMatchText(show.name).includes(normQuery))
    .slice(0, maxShows);

  const searches = recentSearches
    .filter(term => {
      const normTerm = normalizeMatchText(term);
      return normTerm.includes(normQuery) && normTerm !== normQuery;
    })
    .slice(0, maxSearches);

  return { shows, searches };
}

/**
 * Filters cached TMDB word-boundary results (up to 20 from TMDB) locally against the full
 * current input query without making extra API calls. Prefix matches come first, then
 * substring matches, preserving TMDB's native relevance order within each group.
 */
export function filterAndRankTmdbSuggestions<
  T extends { name?: string; original_name?: string }
>(
  items: T[],
  rawQuery: string,
  limit = 6,
  includeUnmatchedFallback = false
): T[] {
  const normQuery = normalizeMatchText(rawQuery.replace(/\s+/g, ' '));
  if (!normQuery) return items.slice(0, limit);

  const prefixMatches: T[] = [];
  const containsMatches: T[] = [];
  const otherMatches: T[] = [];

  for (const item of items) {
    const normName = normalizeMatchText(item.name || '');
    const normOriginal = normalizeMatchText(item.original_name || '');
    const hasPrefix =
      (normName && normName.startsWith(normQuery)) ||
      (normOriginal && normOriginal.startsWith(normQuery));
    const hasSubstring =
      (normName && normName.includes(normQuery)) ||
      (normOriginal && normOriginal.includes(normQuery));

    if (hasPrefix) {
      prefixMatches.push(item);
    } else if (hasSubstring) {
      containsMatches.push(item);
    } else if (includeUnmatchedFallback) {
      otherMatches.push(item);
    }
  }

  return [...prefixMatches, ...containsMatches, ...otherMatches].slice(0, limit);
}
