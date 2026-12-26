import type { EpisodeSource, EpisodeSyncMode, TvdbSeasonType } from '../types/tmdb';
import { sanitizeDefaultSources, sanitizeDefaultSyncMode } from './appDefaults';
import type { DiffFilterKind } from './episodeSync';

const VALID_TVDB_ORDERS = new Set<TvdbSeasonType>([
  'default',
  'official',
  'dvd',
  'absolute',
]);

const VALID_DIFF_FILTERS = new Set<DiffFilterKind>([
  'all',
  'missing',
  'number',
  'date',
  'finale',
  'title',
]);

export interface ParsedAppUrlState {
  tvId: number | null;
  searchQuery?: string;
  sources?: EpisodeSource[];
  syncMode?: EpisodeSyncMode;
  tvdbSeasonType?: TvdbSeasonType;
  season?: string;
  includeSpecials?: boolean;
  onlyDiffs?: boolean;
  diffFilter?: DiffFilterKind;
  query?: string;
}

export function parseAppUrlState(search: string): ParsedAppUrlState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawTv = params.get('tv')?.trim() || '';
  const tvId =
    /^\d{1,10}$/.test(rawTv) && Number(rawTv) > 0 && Number(rawTv) <= 2_147_483_647
      ? Number(rawTv)
      : null;

  if (!tvId) {
    const rawSearch = params.get('q')?.trim() || params.get('search')?.trim() || '';
    const searchQuery = rawSearch ? rawSearch.slice(0, 120) : undefined;
    return searchQuery ? { tvId: null, searchQuery } : { tvId: null };
  }

  const rawSources = params.get('sources')?.trim();
  let sources: EpisodeSource[] | undefined;
  if (rawSources) {
    const tokens = rawSources
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);
    const cleaned = sanitizeDefaultSources(tokens);
    if (cleaned.length > 0) sources = cleaned;
  }

  const rawSync = params.get('sync')?.trim().toLowerCase();
  const syncMode =
    rawSync && (rawSync === 'numbering' || rawSync === 'name' || rawSync === 'date')
      ? sanitizeDefaultSyncMode(rawSync)
      : undefined;

  const rawOrder = params.get('order')?.trim().toLowerCase();
  const tvdbSeasonType =
    rawOrder && VALID_TVDB_ORDERS.has(rawOrder as TvdbSeasonType)
      ? (rawOrder as TvdbSeasonType)
      : undefined;

  const rawSeason = params.get('season')?.trim();
  const season =
    rawSeason && /^\d{1,3}$/.test(rawSeason) && Number(rawSeason) >= 0 ? rawSeason : undefined;

  const rawS0 = params.get('s0')?.trim().toLowerCase();
  const includeSpecials =
    season === '0'
      ? true
      : rawS0 === '1' || rawS0 === 'true'
        ? true
        : rawS0 === '0' || rawS0 === 'false'
          ? false
          : undefined;

  const rawDiffs = params.get('diffs')?.trim().toLowerCase();
  const onlyDiffs =
    rawDiffs === '1' || rawDiffs === 'true'
      ? true
      : rawDiffs === '0' || rawDiffs === 'false'
        ? false
        : undefined;

  const rawDiffFilter = params.get('diff')?.trim().toLowerCase();
  const diffFilter =
    rawDiffFilter && VALID_DIFF_FILTERS.has(rawDiffFilter as DiffFilterKind)
      ? (rawDiffFilter as DiffFilterKind)
      : undefined;

  const rawQuery = params.get('q');
  const query = rawQuery && rawQuery.trim() ? rawQuery.trim().slice(0, 120) : undefined;

  return {
    tvId,
    sources,
    syncMode,
    tvdbSeasonType,
    season,
    includeSpecials,
    onlyDiffs: onlyDiffs ?? (diffFilter && diffFilter !== 'all' ? true : undefined),
    diffFilter,
    query,
  };
}

export function buildAppUrlSearch(state: {
  tvId: number | null;
  searchQuery?: string;
  sources?: EpisodeSource[];
  syncMode?: EpisodeSyncMode;
  tvdbSeasonType?: TvdbSeasonType;
  season?: string;
  includeSpecials?: boolean;
  onlyDiffs?: boolean;
  diffFilter?: DiffFilterKind;
  query?: string;
}): string {
  if (!state.tvId) {
    const cleanSearch = state.searchQuery?.trim();
    if (!cleanSearch) return '';
    const params = new URLSearchParams();
    params.set('q', cleanSearch.slice(0, 120));
    return `?${params.toString()}`;
  }
  const params = new URLSearchParams();
  params.set('tv', String(state.tvId));
  if (state.sources && state.sources.length > 0) {
    params.set('sources', state.sources.join(','));
  }
  if (state.sources && state.sources.length >= 2 && state.syncMode) {
    params.set('sync', state.syncMode);
  }
  if (
    state.sources?.includes('tvdb') &&
    state.tvdbSeasonType &&
    state.tvdbSeasonType !== 'default'
  ) {
    params.set('order', state.tvdbSeasonType);
  }
  if (state.season && state.season !== 'all') {
    params.set('season', state.season);
  }
  if (state.includeSpecials && state.season !== '0') {
    params.set('s0', '1');
  }
  if (state.sources && state.sources.length >= 2 && state.onlyDiffs) {
    params.set('diffs', '1');
    if (state.diffFilter && state.diffFilter !== 'all') {
      params.set('diff', state.diffFilter);
    }
  }
  const cleanQuery = state.query?.trim();
  if (cleanQuery) {
    params.set('q', cleanQuery.slice(0, 120));
  }
  return `?${params.toString()}`;
}
