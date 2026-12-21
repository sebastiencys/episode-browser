import type { EpisodeSource, EpisodeSyncMode, TvdbSeasonType } from '../types/tmdb';
import { sanitizeDefaultSources, sanitizeDefaultSyncMode } from './appDefaults';

const VALID_TVDB_ORDERS = new Set<TvdbSeasonType>([
  'default',
  'official',
  'dvd',
  'absolute',
]);

export interface ParsedAppUrlState {
  tvId: number | null;
  sources?: EpisodeSource[];
  syncMode?: EpisodeSyncMode;
  tvdbSeasonType?: TvdbSeasonType;
  season?: string;
  onlyDiffs?: boolean;
}

export function parseAppUrlState(search: string): ParsedAppUrlState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawTv = params.get('tv')?.trim() || '';
  const tvId =
    /^\d{1,10}$/.test(rawTv) && Number(rawTv) > 0 && Number(rawTv) <= 2_147_483_647
      ? Number(rawTv)
      : null;

  if (!tvId) {
    return { tvId: null };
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

  const rawDiffs = params.get('diffs')?.trim().toLowerCase();
  const onlyDiffs =
    rawDiffs === '1' || rawDiffs === 'true'
      ? true
      : rawDiffs === '0' || rawDiffs === 'false'
        ? false
        : undefined;

  return { tvId, sources, syncMode, tvdbSeasonType, season, onlyDiffs };
}

export function buildAppUrlSearch(state: {
  tvId: number | null;
  sources?: EpisodeSource[];
  syncMode?: EpisodeSyncMode;
  tvdbSeasonType?: TvdbSeasonType;
  season?: string;
  onlyDiffs?: boolean;
}): string {
  if (!state.tvId) return '';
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
  if (state.sources && state.sources.length >= 2 && state.onlyDiffs) {
    params.set('diffs', '1');
  }
  return `?${params.toString()}`;
}
