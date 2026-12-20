import type { TmdbExternalIds } from '../types/tmdb';

export interface ManualExternalIdOverride {
  tvdb_id?: number;
  imdb_id?: string;
}

export type ManualExternalIdsMap = Record<string, ManualExternalIdOverride>;

const TVDB_ID_MAX = 2_147_483_647;
const TVDB_NUMERIC_RE = /^\d{1,10}$/;
const TVDB_URL_ID_RE =
  /(?:thetvdb\.com\/(?:dereferrer\/)?series\/|thetvdb\.com\/\?(?:[^#]*&)?id=|^(?:tvdb|series)\/)(\d{1,10})(?:[/?#&]|$)/i;

const IMDB_ID_RE = /^tt\d{6,10}$/i;
const IMDB_URL_ID_RE = /(?:imdb\.com\/title\/|^title\/|^imdb\/)(tt\d{6,10})(?:[/?#]|$)/i;

export function parseManualTvdbId(
  raw: string
): { value?: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: undefined };

  let candidate: string | null = null;
  if (TVDB_NUMERIC_RE.test(trimmed)) {
    candidate = trimmed;
  } else {
    const match = TVDB_URL_ID_RE.exec(trimmed);
    if (match) candidate = match[1];
  }

  if (!candidate) {
    return {
      error: 'ID TVDB invalide (ex : 449030 ou lien thetvdb.com/dereferrer/series/449030).',
    };
  }

  const num = Number(candidate);
  if (!Number.isInteger(num) || num <= 0 || num > TVDB_ID_MAX) {
    return { error: 'ID TVDB hors limites.' };
  }
  return { value: num };
}

export function parseManualImdbId(
  raw: string
): { value?: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: undefined };

  let candidate: string | null = null;
  if (IMDB_ID_RE.test(trimmed)) {
    candidate = trimmed;
  } else {
    const match = IMDB_URL_ID_RE.exec(trimmed);
    if (match) candidate = match[1];
  }

  if (!candidate) {
    return {
      error: 'ID IMDb invalide (ex : tt1234567 ou lien imdb.com/title/tt1234567).',
    };
  }

  return { value: candidate.toLowerCase() };
}

export function mergeExternalIds(
  tmdbExternalIds?: TmdbExternalIds | null,
  override?: ManualExternalIdOverride | null
): TmdbExternalIds | null {
  if (!tmdbExternalIds && !override) return null;
  const merged: TmdbExternalIds = { ...(tmdbExternalIds || {}) };
  if (override?.tvdb_id !== undefined) {
    merged.tvdb_id = override.tvdb_id;
  }
  if (override?.imdb_id !== undefined) {
    merged.imdb_id = override.imdb_id;
  }
  return merged;
}

export function sanitizeManualExternalIdsMap(raw: unknown): ManualExternalIdsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: ManualExternalIdsMap = {};
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d+$/.test(key) || !entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const cleaned: ManualExternalIdOverride = {};
    if (typeof rec.tvdb_id === 'number' && Number.isInteger(rec.tvdb_id) && rec.tvdb_id > 0 && rec.tvdb_id <= TVDB_ID_MAX) {
      cleaned.tvdb_id = rec.tvdb_id;
    }
    if (typeof rec.imdb_id === 'string' && IMDB_ID_RE.test(rec.imdb_id.trim())) {
      cleaned.imdb_id = rec.imdb_id.trim().toLowerCase();
    }
    if (cleaned.tvdb_id !== undefined || cleaned.imdb_id !== undefined) {
      result[key] = cleaned;
    }
  }
  return result;
}
