import { createHash } from 'node:crypto';
import type { RawEpisode, TitleLanguage, TvdbSeasonType } from '../src/types/tmdb.ts';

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

const ALLOWED_LANGUAGES = new Set<TitleLanguage>(['fr', 'en']);

export class ProviderValidationError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ProviderValidationError';
    this.status = status;
  }
}

export class ProviderUpstreamError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = 'ProviderUpstreamError';
    this.status = status;
  }
}

export interface ValidatedTvdbRequest {
  tvdbId: number;
  seasonType: TvdbSeasonType;
  includeEnglish: boolean;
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

  const includeEnglish = payload.includeEnglish === true;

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
    includeEnglish,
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
  seasonType: TvdbSeasonType
): { season: number; episodeNumber: number } | null {
  const rawSeason = typeof rec.seasonNumber === 'number' ? rec.seasonNumber : 0;
  const rawNumber = typeof rec.number === 'number' ? rec.number : 0;
  const absNumber = typeof rec.absoluteNumber === 'number' ? rec.absoluteNumber : 0;

  const season = seasonType === 'absolute' ? 1 : rawSeason;
  const episodeNumber =
    seasonType === 'absolute' ? (absNumber > 0 ? absNumber : rawNumber) : rawNumber;

  if (season <= 0 || episodeNumber <= 0) return null;
  return { season, episodeNumber };
}

export function normalizeTvdbEpisodes(
  records: TvdbRawEpisodeRecord[],
  tvdbSeriesId: number,
  seasonType: TvdbSeasonType,
  language?: TitleLanguage,
  englishRecords?: TvdbRawEpisodeRecord[]
): RawEpisode[] {
  const normalized: RawEpisode[] = [];
  const englishById = new Map<number, string>();
  const englishByCode = new Map<string, string>();

  if (englishRecords && englishRecords.length > 0) {
    for (const enRec of englishRecords) {
      const enTitle = (enRec.name || '').trim();
      if (!enTitle) continue;
      if (typeof enRec.id === 'number' && Number.isInteger(enRec.id) && enRec.id > 0) {
        englishById.set(enRec.id, enTitle);
      }
      const coords = resolveTvdbSeasonEpisode(enRec, seasonType);
      if (coords) {
        englishByCode.set(`${coords.season}:${coords.episodeNumber}`, enTitle);
      }
    }
  }

  for (const rec of records) {
    const coords = resolveTvdbSeasonEpisode(rec, seasonType);
    if (!coords) continue;
    const { season, episodeNumber } = coords;

    const epId = typeof rec.id === 'number' && Number.isInteger(rec.id) && rec.id > 0 ? rec.id : null;
    const externalUrl = epId
      ? `https://www.thetvdb.com/dereferrer/episode/${encodeURIComponent(String(epId))}`
      : `https://www.thetvdb.com/dereferrer/series/${encodeURIComponent(String(tvdbSeriesId))}`;

    const primaryTitle = (rec.name || '').trim();
    const enCandidate =
      (epId ? englishById.get(epId) : undefined) ||
      englishByCode.get(`${season}:${episodeNumber}`) ||
      '';
    const hasDistinctEnglish =
      language !== 'en' &&
      enCandidate.length > 0 &&
      enCandidate.toLowerCase() !== primaryTitle.toLowerCase();

    normalized.push({
      s: season,
      e: episodeNumber,
      title: primaryTitle || enCandidate,
      englishTitle: hasDistinctEnglish ? enCandidate : undefined,
      overview: (rec.overview || '').trim(),
      air: typeof rec.aired === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.aired.trim())
        ? rec.aired.trim()
        : '',
      rating: 0,
      votes: 0,
      still: normalizeTvdbImageUrl(rec.image),
      episodeId: epId ?? undefined,
      externalUrl,
      language: primaryTitle ? language : enCandidate ? 'en' : language,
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
      language: 'en',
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

  const response = await fetch(`${TVDB_BASE}/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(loginBody),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (response.status === 401 || response.status === 403) {
    throw new ProviderUpstreamError(
      'Authentification TVDB refusée : vérifiez votre clé API TVDB (et votre PIN d’abonnement si votre clé l’exige).',
      401
    );
  }

  if (!response.ok) {
    throw new ProviderUpstreamError(`Erreur TVDB (${response.status}) lors de l’authentification.`, 502);
  }

  const payload = (await response.json()) as { data?: { token?: string } };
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
  lang?: 'fra' | 'eng'
): Promise<TvdbRawEpisodeRecord[]> {
  const collected: TvdbRawEpisodeRecord[] = [];
  let page = 0;

  while (page < MAX_TVDB_PAGES) {
    const langSegment = lang ? `/${lang}` : '';
    const url = `${TVDB_BASE}/series/${encodeURIComponent(String(tvdbId))}/episodes/${encodeURIComponent(seasonType)}${langSegment}?page=${page}`;
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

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

    const payload = (await response.json()) as TvdbEpisodesApiResponse;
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
  hasEnglishTitles: boolean;
}> {
  let token = await getTvdbBearerToken(req.apiKey, req.pin, false);

  const loadWithLangFallback = async (
    bearer: string
  ): Promise<{
    records: TvdbRawEpisodeRecord[];
    englishRecords: TvdbRawEpisodeRecord[];
    language: TitleLanguage;
  }> => {
    try {
      const frRecords = await fetchTvdbPaginatedEpisodes(
        req.tvdbId,
        req.seasonType,
        bearer,
        'fra'
      );
      if (frRecords.some(r => (r.name || '').trim().length > 0)) {
        let englishRecords: TvdbRawEpisodeRecord[] = [];
        if (req.includeEnglish) {
          try {
            englishRecords = await fetchTvdbPaginatedEpisodes(
              req.tvdbId,
              req.seasonType,
              bearer,
              'eng'
            );
          } catch (err) {
            if (err instanceof ProviderUpstreamError && err.status === 401) {
              throw err;
            }
          }
        }
        return { records: frRecords, englishRecords, language: 'fr' };
      }
    } catch (err) {
      if (err instanceof ProviderUpstreamError && err.status === 401) {
        throw err;
      }
    }

    try {
      const engRecords = await fetchTvdbPaginatedEpisodes(
        req.tvdbId,
        req.seasonType,
        bearer,
        'eng'
      );
      if (engRecords.some(r => (r.name || '').trim().length > 0)) {
        return { records: engRecords, englishRecords: [], language: 'en' };
      }
    } catch (err) {
      if (err instanceof ProviderUpstreamError && err.status === 401) {
        throw err;
      }
    }

    const fallbackRecords = await fetchTvdbPaginatedEpisodes(
      req.tvdbId,
      req.seasonType,
      bearer
    );
    return { records: fallbackRecords, englishRecords: [], language: 'en' };
  };

  let loaded: {
    records: TvdbRawEpisodeRecord[];
    englishRecords: TvdbRawEpisodeRecord[];
    language: TitleLanguage;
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
    loaded.englishRecords
  );
  const hasEnglishTitles = episodes.some(ep => Boolean(ep.englishTitle));

  return {
    episodes,
    sourceUrl: `https://www.thetvdb.com/dereferrer/series/${encodeURIComponent(String(req.tvdbId))}`,
    language: loaded.language,
    hasEnglishTitles,
  };
}

interface OmdbResponsePayload {
  Response?: string;
  Error?: string;
  totalSeasons?: string;
  Episodes?: OmdbSeasonEpisodeRecord[];
}

async function fetchOmdbJson(params: Record<string, string>): Promise<OmdbResponsePayload> {
  const url = new URL(OMDB_BASE);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (response.status === 401) {
    throw new ProviderUpstreamError('Clé API OMDb invalide ou non activée.', 401);
  }
  if (!response.ok) {
    throw new ProviderUpstreamError(`Erreur OMDb (${response.status}).`, 502);
  }

  const data = (await response.json()) as OmdbResponsePayload;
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
    language: 'en',
  };
}
