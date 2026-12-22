import { createHash } from 'node:crypto';
import type { RawEpisode, TitleLanguage, TvdbSeasonType } from '../src/types/tmdb.ts';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  getBaseLanguageCode,
  normalizeLocaleCode,
  toTvdbLanguageCode,
} from '../src/utils/localeLanguages.ts';

const TVDB_BASE = 'https://api4.thetvdb.com/v4';
const OMDB_BASE = 'https://www.omdbapi.com/';
const UPSTREAM_TIMEOUT_MS = 12_000;
const TVDB_TOKEN_TTL_MS = 20 * 24 * 60 * 60 * 1000;
const MAX_TVDB_PAGES = 20;
const MAX_OMDB_SEASONS = 60;

const ALLOWED_TVDB_SEASON_TYPES = new Set<TvdbSeasonType>([
  'default',
  'official',
  'dvd',
  'absolute',
]);

export class ProviderValidationError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ProviderValidationError';
    this.status = status;
  }
}

const MAX_UPSTREAM_429_RETRIES = 2;
const DEFAULT_429_WAIT_MS = 1000;
const MIN_429_WAIT_MS = 250;
const MAX_429_WAIT_MS = 5000;

export class ProviderUpstreamError extends Error {
  status: number;
  retryAfter?: string | null;

  constructor(message: string, status = 502, retryAfter?: string | null) {
    super(message);
    this.name = 'ProviderUpstreamError';
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export function parseUpstreamRetryAfterMs(
  headerValue: string | null | undefined,
  fallbackMs = DEFAULT_429_WAIT_MS,
  nowMs = Date.now()
): number {
  const clampedFallback = Math.min(MAX_429_WAIT_MS, Math.max(MIN_429_WAIT_MS, fallbackMs));
  if (!headerValue) return clampedFallback;
  const trimmed = headerValue.trim();
  if (!trimmed) return clampedFallback;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const secs = Number(trimmed);
    if (Number.isFinite(secs) && secs >= 0) {
      return Math.min(MAX_429_WAIT_MS, Math.max(MIN_429_WAIT_MS, Math.round(secs * 1000)));
    }
  }
  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    return Math.min(MAX_429_WAIT_MS, Math.max(MIN_429_WAIT_MS, Math.round(parsedDate - nowMs)));
  }
  return clampedFallback;
}

async function fetchWith429Retry(
  url: string | URL,
  init: RequestInit,
  providerLabel: string
): Promise<Response> {
  for (let attempt = 0; attempt <= MAX_UPSTREAM_429_RETRIES; attempt += 1) {
    const response = await fetch(url, init);
    if (response.status !== 429) {
      return response;
    }
    const retryAfterHeader = response.headers.get('Retry-After');
    if (attempt < MAX_UPSTREAM_429_RETRIES) {
      const waitMs = parseUpstreamRetryAfterMs(retryAfterHeader, DEFAULT_429_WAIT_MS * (attempt + 1));
      await new Promise(resolve => setTimeout(resolve, waitMs));
      continue;
    }
    throw new ProviderUpstreamError(
      `Limite de requêtes ${providerLabel} atteinte (429). Patientez quelques secondes avant de réessayer.`,
      429,
      retryAfterHeader
    );
  }
  throw new ProviderUpstreamError(
    `Limite de requêtes ${providerLabel} atteinte (429). Patientez quelques secondes avant de réessayer.`,
    429
  );
}

export async function readUpstreamJson<T>(
  response: Response,
  providerLabel: string
): Promise<T> {
  const rawText = await response.text();
  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new ProviderUpstreamError(
      `Réponse vide de ${providerLabel} (HTTP ${response.status}).`,
      502
    );
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const snippet = trimmed
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    const typePart = contentType ? `, ${contentType}` : '';
    throw new ProviderUpstreamError(
      `Réponse invalide (non-JSON) de ${providerLabel} (HTTP ${response.status}${typePart})${snippet ? ` : ${snippet}` : '.'}`,
      502
    );
  }
}

export interface ValidatedTvdbRequest {
  tvdbId: number;
  seasonType: TvdbSeasonType;
  primaryLang: string;
  secondaryLang: string;
  includeSpecials?: boolean;
  apiKey: string;
  pin: string;
}

export interface ValidatedImdbRequest {
  imdbId: string;
  seasons: number[];
  apiKey: string;
}

export function validateTvdbRequest(
  body: unknown,
  env: { TVDB_API_KEY?: string; TVDB_PIN?: string }
): ValidatedTvdbRequest {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  const rawId = payload.tvdbId;
  const tvdbId =
    typeof rawId === 'number'
      ? rawId
      : typeof rawId === 'string' && /^\d{1,10}$/.test(rawId.trim())
        ? Number(rawId.trim())
        : NaN;

  if (!Number.isInteger(tvdbId) || tvdbId <= 0 || tvdbId > 2_147_483_647) {
    throw new ProviderValidationError('Identifiant TVDB invalide.');
  }

  const rawSeasonType =
    typeof payload.seasonType === 'string' ? payload.seasonType.trim().toLowerCase() : 'default';
  if (!ALLOWED_TVDB_SEASON_TYPES.has(rawSeasonType as TvdbSeasonType)) {
    throw new ProviderValidationError('Type d’ordre de saisons TVDB non pris en charge.');
  }

  const primaryLang =
    typeof payload.primaryLang === 'string'
      ? normalizeLocaleCode(payload.primaryLang, DEFAULT_PRIMARY_LANGUAGE)
      : DEFAULT_PRIMARY_LANGUAGE;

  let secondaryLang = '';
  if (typeof payload.secondaryLang === 'string' && payload.secondaryLang.trim()) {
    const normalizedSecondary = normalizeLocaleCode(payload.secondaryLang, '');
    if (
      normalizedSecondary &&
      getBaseLanguageCode(normalizedSecondary) !== getBaseLanguageCode(primaryLang)
    ) {
      secondaryLang = normalizedSecondary;
    }
  } else if (payload.includeEnglish === true && getBaseLanguageCode(primaryLang) !== 'en') {
    secondaryLang = 'en-US';
  }

  const clientKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '';
  const serverKey = (env.TVDB_API_KEY || '').trim();
  const apiKey = clientKey || serverKey;

  if (!apiKey) {
    throw new ProviderValidationError(
      'Clé API TVDB manquante. Renseignez-la dans « Paramètres » ou via TVDB_API_KEY sur le serveur.'
    );
  }

  if (apiKey.length > 256) {
    throw new ProviderValidationError('Clé API TVDB invalide.');
  }

  const clientPin = typeof payload.pin === 'string' ? payload.pin.trim() : '';
  const serverPin = (env.TVDB_PIN || '').trim();
  const pin = clientPin || serverPin;
  if (pin.length > 64) {
    throw new ProviderValidationError('Code PIN TVDB invalide.');
  }

  return {
    tvdbId,
    seasonType: rawSeasonType as TvdbSeasonType,
    primaryLang,
    secondaryLang,
    includeSpecials: payload.includeSpecials === true,
    apiKey,
    pin,
  };
}

export function validateImdbRequest(
  body: unknown,
  env: { OMDB_API_KEY?: string }
): ValidatedImdbRequest {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  const imdbId = typeof payload.imdbId === 'string' ? payload.imdbId.trim() : '';
  if (!/^tt\d{6,10}$/.test(imdbId)) {
    throw new ProviderValidationError('Identifiant IMDb invalide (format attendu : tt1234567).');
  }

  const rawSeasons = Array.isArray(payload.seasons) ? payload.seasons : [];
  const uniqueSeasons = new Set<number>();
  for (const item of rawSeasons) {
    const num =
      typeof item === 'number'
        ? item
        : typeof item === 'string' && /^\d{1,3}$/.test(item.trim())
          ? Number(item.trim())
          : NaN;
    if (Number.isInteger(num) && num > 0 && num <= 200) {
      uniqueSeasons.add(num);
    }
    if (uniqueSeasons.size >= MAX_OMDB_SEASONS) break;
  }

  const clientKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '';
  const serverKey = (env.OMDB_API_KEY || '').trim();
  const apiKey = clientKey || serverKey;

  if (!apiKey) {
    throw new ProviderValidationError(
      'Clé API OMDb manquante pour IMDb. Obtenez une clé gratuite sur omdbapi.com et saisissez-la dans « Paramètres » (ou configurez OMDB_API_KEY sur le serveur).'
    );
  }

  if (apiKey.length > 128) {
    throw new ProviderValidationError('Clé API OMDb invalide.');
  }

  return {
    imdbId,
    seasons: [...uniqueSeasons].sort((a, b) => a - b),
    apiKey,
  };
}

export interface TvdbRawEpisodeRecord {
  id?: number | null;
  name?: string | null;
  overview?: string | null;
  aired?: string | null;
  seasonNumber?: number | null;
  number?: number | null;
  absoluteNumber?: number | null;
  image?: string | null;
  finaleType?: string | null;
}

export function mapTvdbFinaleType(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'midseason' || normalized === 'mid_season') {
    return 'mid_season';
  }
  if (normalized === 'season' || normalized === 'series') {
    return 'finale';
  }
  return undefined;
}

export function normalizeTvdbImageUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      return parsed.hostname.endsWith('thetvdb.com') ? parsed.toString() : '';
    } catch {
      return '';
    }
  }
  if (trimmed.startsWith('/')) {
    return `https://artworks.thetvdb.com${trimmed}`;
  }
  return '';
}

function resolveTvdbSeasonEpisode(
  rec: TvdbRawEpisodeRecord,
  seasonType: TvdbSeasonType,
  includeSpecials = false
): { season: number; episodeNumber: number } | null {
  const rawSeason = typeof rec.seasonNumber === 'number' ? rec.seasonNumber : 0;
  const rawNumber = typeof rec.number === 'number' ? rec.number : 0;
  const absNumber = typeof rec.absoluteNumber === 'number' ? rec.absoluteNumber : 0;

  const season = seasonType === 'absolute' ? 1 : rawSeason;
  const episodeNumber =
    seasonType === 'absolute' ? (absNumber > 0 ? absNumber : rawNumber) : rawNumber;

  const minSeason = includeSpecials ? 0 : 1;
  if (season < minSeason || episodeNumber <= 0) return null;
  return { season, episodeNumber };
}

export function normalizeTvdbEpisodes(
  records: TvdbRawEpisodeRecord[],
  tvdbSeriesId: number,
  seasonType: TvdbSeasonType,
  language?: TitleLanguage,
  secondaryRecords?: TvdbRawEpisodeRecord[],
  secondaryLanguage?: TitleLanguage,
  includeSpecials = false
): RawEpisode[] {
  const normalized: RawEpisode[] = [];
  const secondaryById = new Map<number, string>();
  const secondaryByCode = new Map<string, string>();

  if (secondaryRecords && secondaryRecords.length > 0) {
    for (const secRec of secondaryRecords) {
      const secTitle = (secRec.name || '').trim();
      if (!secTitle) continue;
      if (typeof secRec.id === 'number' && Number.isInteger(secRec.id) && secRec.id > 0) {
        secondaryById.set(secRec.id, secTitle);
      }
      const coords = resolveTvdbSeasonEpisode(secRec, seasonType, includeSpecials);
      if (coords) {
        secondaryByCode.set(`${coords.season}:${coords.episodeNumber}`, secTitle);
      }
    }
  }

  const sameBaseLanguage = Boolean(
    language &&
      secondaryLanguage &&
      getBaseLanguageCode(language) === getBaseLanguageCode(secondaryLanguage)
  );

  for (const rec of records) {
    const coords = resolveTvdbSeasonEpisode(rec, seasonType, includeSpecials);
    if (!coords) continue;
    const { season, episodeNumber } = coords;

    const epId = typeof rec.id === 'number' && Number.isInteger(rec.id) && rec.id > 0 ? rec.id : null;
    const externalUrl = epId
      ? `https://www.thetvdb.com/dereferrer/episode/${encodeURIComponent(String(epId))}`
      : `https://www.thetvdb.com/dereferrer/series/${encodeURIComponent(String(tvdbSeriesId))}`;

    const primaryTitle = (rec.name || '').trim();
    const secCandidate =
      (epId ? secondaryById.get(epId) : undefined) ||
      secondaryByCode.get(`${season}:${episodeNumber}`) ||
      '';
    const hasPrimary = primaryTitle.length > 0;
    const hasDistinctSecondary =
      hasPrimary &&
      !sameBaseLanguage &&
      secCandidate.length > 0 &&
      secCandidate.toLowerCase() !== primaryTitle.toLowerCase();

    const resolvedLang = hasPrimary
      ? language
      : secCandidate
        ? secondaryLanguage || 'en-US'
        : language;

    normalized.push({
      s: season,
      e: episodeNumber,
      title: primaryTitle || secCandidate,
      secondaryTitle: hasDistinctSecondary ? secCandidate : undefined,
      overview: (rec.overview || '').trim(),
      air: typeof rec.aired === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.aired.trim())
        ? rec.aired.trim()
        : '',
      rating: 0,
      votes: 0,
      still: normalizeTvdbImageUrl(rec.image),
      episodeId: epId ?? undefined,
      episodeType: mapTvdbFinaleType(rec.finaleType),
      externalUrl,
      language: resolvedLang,
      secondaryLanguage: hasDistinctSecondary ? secondaryLanguage : undefined,
    });
  }

  normalized.sort((a, b) => (a.s !== b.s ? a.s - b.s : a.e - b.e));
  return normalized;
}

export interface OmdbSeasonEpisodeRecord {
  Title?: string;
  Released?: string;
  Episode?: string;
  imdbRating?: string;
  imdbID?: string;
}

export function normalizeOmdbSeasonEpisodes(
  records: OmdbSeasonEpisodeRecord[],
  seasonNumber: number,
  seriesImdbId: string
): RawEpisode[] {
  const normalized: RawEpisode[] = [];

  for (const rec of records) {
    const epNum = rec.Episode ? Number.parseInt(rec.Episode, 10) : NaN;
    if (!Number.isInteger(epNum) || epNum <= 0) continue;

    const title = rec.Title && rec.Title !== 'N/A' ? rec.Title.trim() : '';
    const air =
      rec.Released && /^\d{4}-\d{2}-\d{2}$/.test(rec.Released.trim())
        ? rec.Released.trim()
        : '';
    const parsedRating =
      rec.imdbRating && rec.imdbRating !== 'N/A' ? Number.parseFloat(rec.imdbRating) : 0;
    const rating = Number.isFinite(parsedRating) && parsedRating > 0 ? parsedRating : 0;

    const epImdbId =
      typeof rec.imdbID === 'string' && /^tt\d{6,10}$/.test(rec.imdbID.trim())
        ? rec.imdbID.trim()
        : '';
    const externalUrl = epImdbId
      ? `https://www.imdb.com/title/${encodeURIComponent(epImdbId)}/`
      : `https://www.imdb.com/title/${encodeURIComponent(seriesImdbId)}/episodes/?season=${encodeURIComponent(String(seasonNumber))}`;

    normalized.push({
      s: seasonNumber,
      e: epNum,
      title,
      overview: '',
      air,
      rating,
      votes: 0,
      still: '',
      episodeId: epImdbId || undefined,
      externalUrl,
      language: 'en-US',
    });
  }

  normalized.sort((a, b) => a.e - b.e);
  return normalized;
}

const tvdbTokenCache = new Map<string, { token: string; expiresAt: number }>();

function hashCredentials(apiKey: string, pin: string): string {
  return createHash('sha256').update(`${apiKey}\0${pin}`).digest('hex');
}

async function getTvdbBearerToken(
  apiKey: string,
  pin: string,
  forceRefresh = false
): Promise<string> {
  const cacheKey = hashCredentials(apiKey, pin);
  if (!forceRefresh) {
    const cached = tvdbTokenCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.token;
    }
  }

  const loginBody: Record<string, string> = { apikey: apiKey };
  if (pin) loginBody.pin = pin;

  const response = await fetchWith429Retry(
    `${TVDB_BASE}/login`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(loginBody),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    },
    'TVDB'
  );

  if (response.status === 401 || response.status === 403) {
    throw new ProviderUpstreamError(
      'Authentification TVDB refusée : vérifiez votre clé API TVDB (et votre PIN d’abonnement si votre clé l’exige).',
      401
    );
  }

  if (!response.ok) {
    throw new ProviderUpstreamError(`Erreur TVDB (${response.status}) lors de l’authentification.`, 502);
  }

  const payload = await readUpstreamJson<{ data?: { token?: string } }>(response, 'TVDB');
  const token = payload?.data?.token;
  if (!token) {
    throw new ProviderUpstreamError('Réponse d’authentification TVDB invalide.', 502);
  }

  tvdbTokenCache.set(cacheKey, { token, expiresAt: Date.now() + TVDB_TOKEN_TTL_MS });
  return token;
}

interface TvdbEpisodesApiResponse {
  data?: {
    episodes?: TvdbRawEpisodeRecord[];
  };
  links?: {
    next?: string | null;
  };
}

async function fetchTvdbPaginatedEpisodes(
  tvdbId: number,
  seasonType: TvdbSeasonType,
  token: string,
  lang?: string
): Promise<TvdbRawEpisodeRecord[]> {
  const collected: TvdbRawEpisodeRecord[] = [];
  let page = 0;

  while (page < MAX_TVDB_PAGES) {
    const langSegment = lang ? `/${encodeURIComponent(lang)}` : '';
    const url = `${TVDB_BASE}/series/${encodeURIComponent(String(tvdbId))}/episodes/${encodeURIComponent(seasonType)}${langSegment}?page=${page}`;
    const response = await fetchWith429Retry(
      url,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      },
      'TVDB'
    );

    if (response.status === 401) {
      throw new ProviderUpstreamError('Session TVDB expirée.', 401);
    }
    if (response.status === 404) {
      if (page === 0) {
        throw new ProviderUpstreamError('Série ou ordre de saisons introuvable sur TVDB.', 404);
      }
      break;
    }
    if (!response.ok) {
      throw new ProviderUpstreamError(`Erreur TVDB (${response.status}).`, 502);
    }

    const payload = await readUpstreamJson<TvdbEpisodesApiResponse>(response, 'TVDB');
    const episodes = payload?.data?.episodes || [];
    collected.push(...episodes);

    if (!payload?.links?.next || episodes.length === 0) {
      break;
    }
    page += 1;
  }

  return collected;
}

export async function fetchTvdbEpisodesForShow(req: ValidatedTvdbRequest): Promise<{
  episodes: RawEpisode[];
  sourceUrl: string;
  language: TitleLanguage;
  secondaryLanguage?: TitleLanguage;
}> {
  let token = await getTvdbBearerToken(req.apiKey, req.pin, false);

  const primaryLocale = normalizeLocaleCode(req.primaryLang, DEFAULT_PRIMARY_LANGUAGE);
  const primaryTvdbCode = toTvdbLanguageCode(primaryLocale);
  const secondaryLocale = req.secondaryLang ? normalizeLocaleCode(req.secondaryLang, '') : '';
  const secondaryTvdbCode = secondaryLocale ? toTvdbLanguageCode(secondaryLocale) : '';
  const shouldFetchSecondary = Boolean(secondaryLocale && secondaryTvdbCode !== primaryTvdbCode);

  const loadWithLangFallback = async (
    bearer: string
  ): Promise<{
    records: TvdbRawEpisodeRecord[];
    secondaryRecords: TvdbRawEpisodeRecord[];
    language: TitleLanguage;
    secondaryLanguage?: TitleLanguage;
  }> => {
    try {
      const primaryRecords = await fetchTvdbPaginatedEpisodes(
        req.tvdbId,
        req.seasonType,
        bearer,
        primaryTvdbCode
      );
      if (primaryRecords.some(r => (r.name || '').trim().length > 0)) {
        let secondaryRecords: TvdbRawEpisodeRecord[] = [];
        if (shouldFetchSecondary) {
          try {
            secondaryRecords = await fetchTvdbPaginatedEpisodes(
              req.tvdbId,
              req.seasonType,
              bearer,
              secondaryTvdbCode
            );
          } catch (err) {
            if (err instanceof ProviderUpstreamError && (err.status === 401 || err.status === 429)) {
              throw err;
            }
          }
        }
        return {
          records: primaryRecords,
          secondaryRecords,
          language: primaryLocale,
          secondaryLanguage:
            secondaryRecords.some(r => (r.name || '').trim().length > 0)
              ? secondaryLocale
              : undefined,
        };
      }
    } catch (err) {
      if (err instanceof ProviderUpstreamError && (err.status === 401 || err.status === 429)) {
        throw err;
      }
    }

    if (shouldFetchSecondary) {
      try {
        const secAsFallback = await fetchTvdbPaginatedEpisodes(
          req.tvdbId,
          req.seasonType,
          bearer,
          secondaryTvdbCode
        );
        if (secAsFallback.some(r => (r.name || '').trim().length > 0)) {
          return { records: secAsFallback, secondaryRecords: [], language: secondaryLocale };
        }
      } catch (err) {
        if (err instanceof ProviderUpstreamError && (err.status === 401 || err.status === 429)) {
          throw err;
        }
      }
    }

    if (primaryTvdbCode !== 'eng' && secondaryTvdbCode !== 'eng') {
      try {
        const engRecords = await fetchTvdbPaginatedEpisodes(
          req.tvdbId,
          req.seasonType,
          bearer,
          'eng'
        );
        if (engRecords.some(r => (r.name || '').trim().length > 0)) {
          return { records: engRecords, secondaryRecords: [], language: 'en-US' };
        }
      } catch (err) {
        if (err instanceof ProviderUpstreamError && (err.status === 401 || err.status === 429)) {
          throw err;
        }
      }
    }

    const fallbackRecords = await fetchTvdbPaginatedEpisodes(
      req.tvdbId,
      req.seasonType,
      bearer
    );
    return { records: fallbackRecords, secondaryRecords: [], language: 'en-US' };
  };

  let loaded: {
    records: TvdbRawEpisodeRecord[];
    secondaryRecords: TvdbRawEpisodeRecord[];
    language: TitleLanguage;
    secondaryLanguage?: TitleLanguage;
  };
  try {
    loaded = await loadWithLangFallback(token);
  } catch (err) {
    if (err instanceof ProviderUpstreamError && err.status === 401) {
      token = await getTvdbBearerToken(req.apiKey, req.pin, true);
      loaded = await loadWithLangFallback(token);
    } else {
      throw err;
    }
  }

  const episodes = normalizeTvdbEpisodes(
    loaded.records,
    req.tvdbId,
    req.seasonType,
    loaded.language,
    loaded.secondaryRecords,
    loaded.secondaryLanguage,
    Boolean(req.includeSpecials)
  );

  return {
    episodes,
    sourceUrl: `https://www.thetvdb.com/dereferrer/series/${encodeURIComponent(String(req.tvdbId))}`,
    language: loaded.language,
    secondaryLanguage: episodes.some(ep => Boolean(ep.secondaryTitle))
      ? loaded.secondaryLanguage
      : undefined,
  };
}

interface OmdbSearchRawItem {
  Title?: string;
  Year?: string;
  imdbID?: string;
  Type?: string;
}

interface OmdbResponsePayload {
  Response?: string;
  Error?: string;
  totalSeasons?: string;
  Episodes?: OmdbSeasonEpisodeRecord[];
  Search?: OmdbSearchRawItem[];
}

async function fetchOmdbJson(params: Record<string, string>): Promise<OmdbResponsePayload> {
  const url = new URL(OMDB_BASE);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const response = await fetchWith429Retry(
    url,
    {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    },
    'OMDb'
  );

  if (response.status === 401) {
    throw new ProviderUpstreamError('Clé API OMDb invalide ou non activée.', 401);
  }
  if (!response.ok) {
    throw new ProviderUpstreamError(`Erreur OMDb (${response.status}).`, 502);
  }

  const data = await readUpstreamJson<OmdbResponsePayload>(response, 'OMDb');
  if (data.Response === 'False') {
    const msg = (data.Error || '').toLowerCase();
    if (msg.includes('invalid api key')) {
      throw new ProviderUpstreamError('Clé API OMDb invalide.', 401);
    }
    if (msg.includes('limit reached')) {
      throw new ProviderUpstreamError('Quota quotidien OMDb atteint.', 429);
    }
    throw new ProviderUpstreamError(data.Error || 'Série ou saison introuvable sur OMDb.', 404);
  }

  return data;
}

export async function fetchImdbEpisodesViaOmdb(
  req: ValidatedImdbRequest
): Promise<{ episodes: RawEpisode[]; sourceUrl: string; language: TitleLanguage }> {
  const showInfo = await fetchOmdbJson({ i: req.imdbId, apikey: req.apiKey });
  const parsedTotal = showInfo.totalSeasons ? Number.parseInt(showInfo.totalSeasons, 10) : 0;

  let seasonsToFetch: number[] = [];
  if (Number.isInteger(parsedTotal) && parsedTotal > 0) {
    const maxCount = Math.min(parsedTotal, MAX_OMDB_SEASONS);
    seasonsToFetch = Array.from({ length: maxCount }, (_, idx) => idx + 1);
  } else if (req.seasons.length > 0) {
    seasonsToFetch = req.seasons;
  } else {
    seasonsToFetch = [1];
  }

  const allEpisodes: RawEpisode[] = [];
  const batchSize = 5;

  for (let i = 0; i < seasonsToFetch.length; i += batchSize) {
    const batch = seasonsToFetch.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async seasonNum => {
        try {
          const payload = await fetchOmdbJson({
            i: req.imdbId,
            Season: String(seasonNum),
            apikey: req.apiKey,
          });
          return normalizeOmdbSeasonEpisodes(payload.Episodes || [], seasonNum, req.imdbId);
        } catch (err) {
          if (err instanceof ProviderUpstreamError && (err.status === 401 || err.status === 429)) {
            throw err;
          }
          return [];
        }
      })
    );
    for (const seasonEps of results) {
      allEpisodes.push(...seasonEps);
    }
  }

  allEpisodes.sort((a, b) => (a.s !== b.s ? a.s - b.s : a.e - b.e));

  return {
    episodes: allEpisodes,
    sourceUrl: `https://www.imdb.com/title/${encodeURIComponent(req.imdbId)}/episodes/`,
    language: 'en-US',
  };
}

export interface ValidatedTvdbSearchRequest {
  query: string;
  apiKey: string;
  pin: string;
}

export interface TvdbSearchSuggestion {
  tvdbId: number;
  name: string;
  year: string;
  imdbId?: string;
  url: string;
}

export function validateTvdbSearchRequest(
  body: unknown,
  env: { TVDB_API_KEY?: string; TVDB_PIN?: string }
): ValidatedTvdbSearchRequest {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const query = typeof payload.query === 'string' ? payload.query.trim() : '';
  if (!query || query.length > 120) {
    throw new ProviderValidationError('Requête de recherche TVDB invalide.');
  }

  const clientKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '';
  const serverKey = (env.TVDB_API_KEY || '').trim();
  const apiKey = clientKey || serverKey;
  if (!apiKey) {
    throw new ProviderValidationError(
      'Clé API TVDB manquante. Renseignez-la dans « Paramètres » ou via TVDB_API_KEY sur le serveur.'
    );
  }
  if (apiKey.length > 256) {
    throw new ProviderValidationError('Clé API TVDB invalide.');
  }

  const clientPin = typeof payload.pin === 'string' ? payload.pin.trim() : '';
  const serverPin = (env.TVDB_PIN || '').trim();
  const pin = clientPin || serverPin;
  if (pin.length > 64) {
    throw new ProviderValidationError('Code PIN TVDB invalide.');
  }

  return { query, apiKey, pin };
}

interface TvdbSearchRawItem {
  id?: string | number;
  tvdb_id?: string | number;
  name?: string;
  year?: string | number;
  first_air_time?: string;
  translations?: Record<string, string>;
  remote_ids?: Array<{ id?: string; sourceName?: string }>;
}

export function normalizeTvdbSearchResults(items: TvdbSearchRawItem[]): TvdbSearchSuggestion[] {
  const suggestions: TvdbSearchSuggestion[] = [];
  const seen = new Set<number>();

  for (const item of items) {
    const rawId =
      item.tvdb_id !== undefined
        ? String(item.tvdb_id)
        : typeof item.id === 'string'
          ? item.id.replace(/^series-/i, '')
          : String(item.id ?? '');
    const tvdbId = /^\d{1,10}$/.test(rawId.trim()) ? Number(rawId.trim()) : NaN;
    if (!Number.isInteger(tvdbId) || tvdbId <= 0 || seen.has(tvdbId)) continue;
    seen.add(tvdbId);

    const name =
      (item.translations?.fra || '').trim() ||
      (item.name || '').trim() ||
      (item.translations?.eng || '').trim() ||
      `TVDB #${tvdbId}`;

    const yearRaw =
      typeof item.year === 'string' || typeof item.year === 'number'
        ? String(item.year).slice(0, 4)
        : typeof item.first_air_time === 'string'
          ? item.first_air_time.slice(0, 4)
          : '';
    const year = /^\d{4}$/.test(yearRaw) ? yearRaw : '';

    let imdbId: string | undefined;
    if (Array.isArray(item.remote_ids)) {
      for (const remote of item.remote_ids) {
        if (
          typeof remote?.id === 'string' &&
          /^tt\d{6,10}$/i.test(remote.id.trim())
        ) {
          imdbId = remote.id.trim().toLowerCase();
          break;
        }
      }
    }

    suggestions.push({
      tvdbId,
      name,
      year,
      imdbId,
      url: `https://www.thetvdb.com/dereferrer/series/${encodeURIComponent(String(tvdbId))}`,
    });

    if (suggestions.length >= 6) break;
  }

  return suggestions;
}

export async function searchTvdbSeries(
  req: ValidatedTvdbSearchRequest
): Promise<TvdbSearchSuggestion[]> {
  let token = await getTvdbBearerToken(req.apiKey, req.pin, false);

  const runSearch = async (bearer: string) => {
    const url = new URL(`${TVDB_BASE}/search`);
    url.searchParams.set('query', req.query);
    url.searchParams.set('type', 'series');
    url.searchParams.set('limit', '8');
    const response = await fetchWith429Retry(
      url,
      {
        headers: {
          Authorization: `Bearer ${bearer}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      },
      'TVDB'
    );
    if (response.status === 401) {
      throw new ProviderUpstreamError('Session TVDB expirée.', 401);
    }
    if (!response.ok) {
      throw new ProviderUpstreamError(`Erreur TVDB (${response.status}).`, 502);
    }
    const payload = await readUpstreamJson<{ data?: TvdbSearchRawItem[] }>(response, 'TVDB');
    return normalizeTvdbSearchResults(Array.isArray(payload?.data) ? payload.data : []);
  };

  try {
    return await runSearch(token);
  } catch (err) {
    if (err instanceof ProviderUpstreamError && err.status === 401) {
      token = await getTvdbBearerToken(req.apiKey, req.pin, true);
      return await runSearch(token);
    }
    throw err;
  }
}

export interface ValidatedImdbSearchRequest {
  query: string;
  apiKey: string;
}

export interface ImdbSearchSuggestion {
  imdbId: string;
  name: string;
  year: string;
  url: string;
}

export function validateImdbSearchRequest(
  body: unknown,
  env: { OMDB_API_KEY?: string }
): ValidatedImdbSearchRequest {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const query = typeof payload.query === 'string' ? payload.query.trim() : '';
  if (!query || query.length > 120) {
    throw new ProviderValidationError('Requête de recherche IMDb/OMDb invalide.');
  }

  const clientKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '';
  const serverKey = (env.OMDB_API_KEY || '').trim();
  const apiKey = clientKey || serverKey;
  if (!apiKey) {
    throw new ProviderValidationError(
      'Clé API OMDb manquante pour rechercher sur IMDb. Renseignez-la dans « Paramètres » ou via OMDB_API_KEY sur le serveur.'
    );
  }
  if (apiKey.length > 128) {
    throw new ProviderValidationError('Clé API OMDb invalide.');
  }

  return { query, apiKey };
}

export function normalizeOmdbSearchResults(items: OmdbSearchRawItem[]): ImdbSearchSuggestion[] {
  const suggestions: ImdbSearchSuggestion[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const rawId = typeof item.imdbID === 'string' ? item.imdbID.trim().toLowerCase() : '';
    if (!/^tt\d{6,10}$/.test(rawId) || seen.has(rawId)) continue;
    seen.add(rawId);

    const name = typeof item.Title === 'string' && item.Title.trim() ? item.Title.trim() : rawId;
    const rawYear = typeof item.Year === 'string' ? item.Year.trim() : '';
    const yearMatch = /^(\d{4})/.exec(rawYear);
    const year = yearMatch ? yearMatch[1] : '';

    suggestions.push({
      imdbId: rawId,
      name,
      year,
      url: `https://www.imdb.com/title/${encodeURIComponent(rawId)}/`,
    });

    if (suggestions.length >= 6) break;
  }

  return suggestions;
}

export async function searchImdbSeriesViaOmdb(
  req: ValidatedImdbSearchRequest
): Promise<ImdbSearchSuggestion[]> {
  try {
    const payload = await fetchOmdbJson({
      s: req.query,
      type: 'series',
      apikey: req.apiKey,
    });
    return normalizeOmdbSearchResults(Array.isArray(payload.Search) ? payload.Search : []);
  } catch (err) {
    if (err instanceof ProviderUpstreamError && err.status === 404) {
      return [];
    }
    throw err;
  }
}
