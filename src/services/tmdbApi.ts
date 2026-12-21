import type {
  RawEpisode,
  ServerSourcesStatus,
  TitleLanguage,
  TmdbMovieSummary,
  TmdbShowDetails,
  TmdbShowSummary,
  TvdbSeasonType,
} from '../types/tmdb';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  getBaseLanguageCode,
  normalizeLocaleCode,
} from '../utils/localeLanguages';
import { normalizeTmdbSearchQuery } from '../utils/tmdbInputParser';

const BASE = 'https://api.themoviedb.org/3';
export const TMDB_WEB = 'https://www.themoviedb.org/tv/';
export const POSTER_THUMB = 'https://image.tmdb.org/t/p/w92';
export const POSTER_CARD = 'https://image.tmdb.org/t/p/w342';
export const STILL_IMG = 'https://image.tmdb.org/t/p/w185';

export function tmdbShowUrl(id: number): string {
  return `${TMDB_WEB}${encodeURIComponent(String(id))}`;
}

export function tmdbMovieUrl(id: number): string {
  return `https://www.themoviedb.org/movie/${encodeURIComponent(String(id))}`;
}

export function tmdbSeasonUrl(id: number, season: number): string {
  return `${tmdbShowUrl(id)}/season/${encodeURIComponent(String(season))}`;
}

export function tmdbEpisodeUrl(id: number, season: number, episode: number): string {
  return `${tmdbSeasonUrl(id, season)}/episode/${encodeURIComponent(String(episode))}`;
}

export function tvdbSeriesUrl(tvdbId: number): string {
  return `https://www.thetvdb.com/dereferrer/series/${encodeURIComponent(String(tvdbId))}`;
}

export function imdbSeasonUrl(imdbId: string, season: number): string {
  return `https://www.imdb.com/title/${encodeURIComponent(imdbId)}/episodes/?season=${encodeURIComponent(String(season))}`;
}

export interface ShowExternalLink {
  id: 'tmdb' | 'homepage' | 'imdb' | 'tvdb' | 'wikidata' | 'twitter' | 'instagram' | 'facebook';
  label: string;
  url: string;
  ariaLabel: string;
}

function sanitizeHttpUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function cleanExternalHandle(raw?: string | null, stripLeadingAt = false): string | null {
  if (!raw) return null;
  let trimmed = raw.trim();
  if (stripLeadingAt) {
    trimmed = trimmed.replace(/^@+/, '');
  }
  return trimmed.length > 0 ? trimmed : null;
}

export function buildShowExternalLinks(
  show: Pick<TmdbShowDetails, 'id' | 'name' | 'homepage' | 'external_ids'>
): ShowExternalLink[] {
  const title = (show.name || 'Série').trim();
  const links: ShowExternalLink[] = [
    {
      id: 'tmdb',
      label: 'TMDB',
      url: tmdbShowUrl(show.id),
      ariaLabel: `Voir ${title} sur TMDB`,
    },
  ];

  const ext = show.external_ids;
  if (!ext) {
    return links;
  }

  const imdbId = cleanExternalHandle(ext.imdb_id);
  if (imdbId) {
    links.push({
      id: 'imdb',
      label: 'IMDb',
      url: `https://www.imdb.com/title/${encodeURIComponent(imdbId)}/`,
      ariaLabel: `Voir ${title} sur IMDb`,
    });
  }

  if (typeof ext.tvdb_id === 'number' && Number.isInteger(ext.tvdb_id) && ext.tvdb_id > 0) {
    links.push({
      id: 'tvdb',
      label: 'TVDB',
      url: `https://www.thetvdb.com/dereferrer/series/${encodeURIComponent(String(ext.tvdb_id))}`,
      ariaLabel: `Voir ${title} sur TheTVDB`,
    });
  }

  const wikidataId = cleanExternalHandle(ext.wikidata_id);
  if (wikidataId) {
    links.push({
      id: 'wikidata',
      label: 'Wikidata',
      url: `https://www.wikidata.org/wiki/${encodeURIComponent(wikidataId)}`,
      ariaLabel: `Voir ${title} sur Wikidata`,
    });
  }

  const homepageUrl = sanitizeHttpUrl(show.homepage);
  if (homepageUrl) {
    links.push({
      id: 'homepage',
      label: 'Site officiel',
      url: homepageUrl,
      ariaLabel: `Ouvrir le site officiel de ${title}`,
    });
  }

  const twitterId = cleanExternalHandle(ext.twitter_id, true);
  if (twitterId) {
    links.push({
      id: 'twitter',
      label: 'X',
      url: `https://x.com/${encodeURIComponent(twitterId)}`,
      ariaLabel: `Voir ${title} sur X`,
    });
  }

  const instagramId = cleanExternalHandle(ext.instagram_id, true);
  if (instagramId) {
    links.push({
      id: 'instagram',
      label: 'Instagram',
      url: `https://www.instagram.com/${encodeURIComponent(instagramId)}/`,
      ariaLabel: `Voir ${title} sur Instagram`,
    });
  }

  const facebookId = cleanExternalHandle(ext.facebook_id);
  if (facebookId) {
    links.push({
      id: 'facebook',
      label: 'Facebook',
      url: `https://www.facebook.com/${encodeURIComponent(facebookId)}`,
      ariaLabel: `Voir ${title} sur Facebook`,
    });
  }

  return links;
}

const MAX_TMDB_429_RETRIES = 2;
const DEFAULT_429_RETRY_MS = 1200;
const MIN_429_RETRY_MS = 250;
const MAX_429_RETRY_MS = 10_000;

export class TmdbApiError extends Error {
  status: number;
  retryAfterMs?: number;

  constructor(message: string, status: number, retryAfterMs?: number) {
    super(message);
    this.name = 'TmdbApiError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

export function parseRetryAfterMs(
  headerValue: string | null | undefined,
  fallbackMs = DEFAULT_429_RETRY_MS,
  nowMs = Date.now()
): number {
  const clampedFallback = Math.min(MAX_429_RETRY_MS, Math.max(MIN_429_RETRY_MS, fallbackMs));
  if (!headerValue) return clampedFallback;

  const trimmed = headerValue.trim();
  if (!trimmed) return clampedFallback;

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(MAX_429_RETRY_MS, Math.max(MIN_429_RETRY_MS, Math.round(seconds * 1000)));
    }
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const diffMs = parsedDate - nowMs;
    return Math.min(MAX_429_RETRY_MS, Math.max(MIN_429_RETRY_MS, Math.round(diffMs)));
  }

  return clampedFallback;
}

export function formatTmdbHttpError(status: number, statusText?: string): string {
  if (status === 401) {
    return 'Clé API TMDB invalide ou expirée. Vérifiez-la dans « Paramètres ».';
  }
  if (status === 403) {
    return 'Accès refusé par TMDB. Vérifiez votre clé API dans « Paramètres ».';
  }
  if (status === 404) {
    return 'Série ou ressource introuvable sur TMDB.';
  }
  if (status === 429) {
    return 'Limite de requêtes TMDB atteinte (429). Patientez quelques secondes avant de réessayer.';
  }
  if (status >= 500) {
    return `Le serveur TMDB rencontre une erreur temporaire (${status}). Réessayez dans un instant.`;
  }
  const suffix = statusText?.trim() ? ` : ${statusText.trim()}` : '';
  return `Erreur TMDB (${status}${suffix}).`;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

function extractErrorSnippet(rawText: string, maxLength = 180): string {
  const cleaned = rawText
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 3)}...` : cleaned;
}

export async function parseJsonOrThrow<T>(
  response: Response,
  serviceLabel: string,
  options?: { isProxyRoute?: boolean }
): Promise<T> {
  const rawText = await response.text();
  const contentTypeRaw = response.headers.get('content-type') || '';
  const contentType = contentTypeRaw.split(';')[0].trim().toLowerCase();
  const trimmed = rawText.trim();
  const statusLabel = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;

  if (!trimmed) {
    throw new Error(`Réponse vide de ${serviceLabel} (${statusLabel}).`);
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const looksLikeHtml =
      contentType === 'text/html' || /^<!doctype\s+html|^<html\b/i.test(trimmed);
    const snippet = extractErrorSnippet(trimmed);

    if (looksLikeHtml && options?.isProxyRoute) {
      if (response.status === 200) {
        throw new Error(
          `Route proxy ${serviceLabel} introuvable (${statusLabel}, page HTML reçue à la place du JSON — vérifiez le déploiement des fonctions serveur /api/*).`
        );
      }
      if (response.status === 404) {
        throw new Error(
          `Route proxy ${serviceLabel} introuvable (${statusLabel}, réponse HTML — vérifiez que /api/* est bien déployé).`
        );
      }
      throw new Error(
        `Erreur serveur ${serviceLabel} (${statusLabel}, réponse HTML au lieu de JSON${snippet ? ` : ${snippet}` : ''}).`
      );
    }

    const typePart = contentType ? `, ${contentType}` : '';
    const detailPart = snippet ? ` : ${snippet}` : '.';
    throw new Error(
      `Réponse invalide (non-JSON) de ${serviceLabel} (${statusLabel}${typePart})${detailPart}`
    );
  }
}

async function tmdbFetch<T>(
  path: string,
  apiKey: string,
  params: Record<string, string> = {},
  language: TitleLanguage = DEFAULT_PRIMARY_LANGUAGE
): Promise<T> {
  const normalizedLang = normalizeLocaleCode(language, DEFAULT_PRIMARY_LANGUAGE);
  const trimmedKey = apiKey.trim();
  const useServerProxy = trimmedKey.length === 0;

  let directUrl: URL | null = null;
  if (!useServerProxy) {
    directUrl = new URL(BASE + path);
    directUrl.searchParams.set('api_key', trimmedKey);
    directUrl.searchParams.set('language', normalizedLang);
    for (const [k, v] of Object.entries(params)) {
      directUrl.searchParams.set(k, v);
    }
  }

  for (let attempt = 0; attempt <= MAX_TMDB_429_RETRIES; attempt += 1) {
    let response: Response;
    try {
      response = useServerProxy
        ? await fetch('/api/tmdb', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path, params, language: normalizedLang }),
          })
        : await fetch(directUrl!);
    } catch {
      throw new Error('Impossible de joindre TMDB. Vérifiez votre connexion internet.');
    }

    if (response.ok) {
      return parseJsonOrThrow<T>(response, 'TMDB', { isProxyRoute: useServerProxy });
    }

    if (response.status === 429) {
      const retryAfterMs = parseRetryAfterMs(
        response.headers.get('Retry-After'),
        DEFAULT_429_RETRY_MS * (attempt + 1)
      );
      if (attempt < MAX_TMDB_429_RETRIES) {
        await sleep(retryAfterMs);
        continue;
      }
      throw new TmdbApiError(
        formatTmdbHttpError(response.status, response.statusText),
        response.status,
        retryAfterMs
      );
    }

    let serverErrorMessage = '';
    if (useServerProxy) {
      try {
        const body = await parseJsonOrThrow<{ error?: string }>(response, 'TMDB', {
          isProxyRoute: true,
        });
        if (typeof body?.error === 'string' && body.error.trim()) {
          serverErrorMessage = body.error.trim();
        }
      } catch (parseErr) {
        if (parseErr instanceof Error && parseErr.message) {
          serverErrorMessage = parseErr.message;
        }
      }
    }

    throw new TmdbApiError(
      serverErrorMessage || formatTmdbHttpError(response.status, response.statusText),
      response.status
    );
  }

  throw new TmdbApiError(formatTmdbHttpError(429), 429);
}

export async function searchTmdbShows(
  query: string,
  apiKey: string,
  language: TitleLanguage = DEFAULT_PRIMARY_LANGUAGE
): Promise<TmdbShowSummary[]> {
  const normalized = normalizeTmdbSearchQuery(query);
  const data = await tmdbFetch<{ results?: TmdbShowSummary[] }>(
    '/search/tv',
    apiKey,
    { query: normalized },
    language
  );
  const results = data.results || [];
  if (results.length === 0 && normalized !== query) {
    const rawData = await tmdbFetch<{ results?: TmdbShowSummary[] }>(
      '/search/tv',
      apiKey,
      { query },
      language
    );
    return rawData.results || [];
  }
  return results;
}

export async function searchTmdbMovies(
  query: string,
  apiKey: string,
  language: TitleLanguage = DEFAULT_PRIMARY_LANGUAGE
): Promise<TmdbMovieSummary[]> {
  const normalized = normalizeTmdbSearchQuery(query);
  const data = await tmdbFetch<{ results?: TmdbMovieSummary[] }>(
    '/search/movie',
    apiKey,
    { query: normalized },
    language
  );
  const results = data.results || [];
  if (results.length === 0 && normalized !== query) {
    const rawData = await tmdbFetch<{ results?: TmdbMovieSummary[] }>(
      '/search/movie',
      apiKey,
      { query },
      language
    );
    return rawData.results || [];
  }
  return results;
}

interface TmdbSeasonResponse {
  season_number: number;
  episodes?: Array<{
    episode_number: number;
    name?: string;
    overview?: string;
    air_date?: string | null;
    vote_average?: number;
    vote_count?: number;
    still_path?: string | null;
    episode_type?: string | null;
  }>;
}

export async function fetchTmdbShowWithEpisodes(
  id: number,
  apiKey: string,
  primaryLanguage: TitleLanguage = DEFAULT_PRIMARY_LANGUAGE,
  secondaryLanguage: TitleLanguage = '',
  includeSpecials = false
): Promise<{ show: TmdbShowDetails; episodes: RawEpisode[] }> {
  const primaryLocale = normalizeLocaleCode(primaryLanguage, DEFAULT_PRIMARY_LANGUAGE);
  const secondaryLocale = secondaryLanguage.trim()
    ? normalizeLocaleCode(secondaryLanguage, '')
    : '';
  const shouldFetchSecondary = Boolean(
    secondaryLocale && getBaseLanguageCode(secondaryLocale) !== getBaseLanguageCode(primaryLocale)
  );

  const [rawShowPrimary, rawShowSecondary] = await Promise.all([
    tmdbFetch<TmdbShowDetails>(
      `/tv/${id}`,
      apiKey,
      { append_to_response: 'external_ids' },
      primaryLocale
    ),
    shouldFetchSecondary
      ? tmdbFetch<TmdbShowDetails>(`/tv/${id}`, apiKey, {}, secondaryLocale).catch(() => null)
      : Promise.resolve(null),
  ]);

  const primaryShowName = (rawShowPrimary.name || '').trim();
  const secondaryShowName = (rawShowSecondary?.name || '').trim();
  const show: TmdbShowDetails = {
    ...rawShowPrimary,
    language: primaryLocale,
    secondaryName:
      shouldFetchSecondary &&
      secondaryShowName &&
      secondaryShowName.toLowerCase() !== primaryShowName.toLowerCase()
        ? secondaryShowName
        : undefined,
  };
  const seasons = (show.seasons || []).filter(s =>
    includeSpecials ? s.season_number >= 0 : s.season_number > 0
  );

  const [seasonPayloadsPrimary, seasonPayloadsSecondary] = await Promise.all([
    Promise.all(
      seasons.map(s =>
        tmdbFetch<TmdbSeasonResponse>(
          `/tv/${id}/season/${s.season_number}`,
          apiKey,
          {},
          primaryLocale
        ).catch(() => null)
      )
    ),
    shouldFetchSecondary
      ? Promise.all(
          seasons.map(s =>
            tmdbFetch<TmdbSeasonResponse>(
              `/tv/${id}/season/${s.season_number}`,
              apiKey,
              {},
              secondaryLocale
            ).catch(() => null)
          )
        )
      : Promise.resolve([] as Array<TmdbSeasonResponse | null>),
  ]);

  const secondaryTitleByCode = new Map<string, string>();
  if (shouldFetchSecondary) {
    seasonPayloadsSecondary.forEach(season => {
      if (!season || !season.episodes) return;
      season.episodes.forEach(ep => {
        const cleanSec = (ep.name || '').trim();
        if (cleanSec) {
          secondaryTitleByCode.set(`${season.season_number}:${ep.episode_number}`, cleanSec);
        }
      });
    });
  }

  const episodes: RawEpisode[] = [];
  seasonPayloadsPrimary.forEach(season => {
    if (!season || !season.episodes) return;
    season.episodes.forEach(ep => {
      const primaryTitle = (ep.name || '').trim();
      const secTitle = secondaryTitleByCode.get(`${season.season_number}:${ep.episode_number}`) || '';
      const hasPrimaryTitle = primaryTitle.length > 0;
      const resolvedTitle = hasPrimaryTitle ? primaryTitle : secTitle;
      const resolvedLang: TitleLanguage = hasPrimaryTitle
        ? primaryLocale
        : secTitle
          ? secondaryLocale
          : primaryLocale;
      const hasDistinctSecondary =
        shouldFetchSecondary &&
        hasPrimaryTitle &&
        secTitle.length > 0 &&
        secTitle.toLowerCase() !== resolvedTitle.toLowerCase();

      episodes.push({
        s: season.season_number,
        e: ep.episode_number,
        title: resolvedTitle,
        secondaryTitle: hasDistinctSecondary ? secTitle : undefined,
        overview: ep.overview || '',
        air: ep.air_date || '',
        rating: ep.vote_average || 0,
        votes: ep.vote_count || 0,
        still: ep.still_path || '',
        episodeType: ep.episode_type || undefined,
        language: resolvedLang,
        secondaryLanguage: hasDistinctSecondary ? secondaryLocale : undefined,
      });
    });
  });

  return { show, episodes };
}

export async function fetchServerSourcesStatus(): Promise<ServerSourcesStatus> {
  const fallback: ServerSourcesStatus = {
    tmdbConfiguredOnServer: false,
    tvdbConfiguredOnServer: false,
    omdbConfiguredOnServer: false,
  };
  let response: Response;
  try {
    response = await fetch('/api/sources/status');
  } catch {
    return fallback;
  }
  if (!response.ok) {
    return fallback;
  }
  try {
    const parsed = await parseJsonOrThrow<Partial<ServerSourcesStatus>>(response, 'serveur', {
      isProxyRoute: true,
    });
    return {
      tmdbConfiguredOnServer: Boolean(parsed.tmdbConfiguredOnServer),
      tvdbConfiguredOnServer: Boolean(parsed.tvdbConfiguredOnServer),
      omdbConfiguredOnServer: Boolean(parsed.omdbConfiguredOnServer),
    };
  } catch {
    return fallback;
  }
}

export async function fetchTvdbEpisodesViaProxy(params: {
  tvdbId: number;
  seasonType: TvdbSeasonType;
  primaryLang?: string;
  secondaryLang?: string;
  includeSpecials?: boolean;
  apiKey?: string;
  pin?: string;
}): Promise<{
  episodes: RawEpisode[];
  sourceUrl: string;
  seasonType: TvdbSeasonType;
  language: TitleLanguage;
  secondaryLanguage?: TitleLanguage;
}> {
  const response = await fetch('/api/episodes/tvdb', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{
    episodes?: RawEpisode[];
    sourceUrl?: string;
    seasonType?: TvdbSeasonType;
    language?: TitleLanguage;
    secondaryLanguage?: TitleLanguage;
    error?: string;
  }>(response, 'TVDB', { isProxyRoute: true });
  if (!response.ok) {
    throw new Error(data.error || `Erreur serveur TVDB (${response.status})`);
  }
  return {
    episodes: data.episodes || [],
    sourceUrl: data.sourceUrl || tvdbSeriesUrl(params.tvdbId),
    seasonType: data.seasonType || params.seasonType,
    language: data.language || normalizeLocaleCode(params.primaryLang, DEFAULT_PRIMARY_LANGUAGE),
    secondaryLanguage: data.secondaryLanguage || undefined,
  };
}

export async function fetchImdbEpisodesViaProxy(params: {
  imdbId: string;
  seasons: number[];
  apiKey?: string;
}): Promise<{ episodes: RawEpisode[]; sourceUrl: string; language: TitleLanguage }> {
  const response = await fetch('/api/episodes/imdb', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{
    episodes?: RawEpisode[];
    sourceUrl?: string;
    language?: TitleLanguage;
    error?: string;
  }>(response, 'IMDb/OMDb', { isProxyRoute: true });
  if (!response.ok) {
    throw new Error(data.error || `Erreur serveur IMDb/OMDb (${response.status})`);
  }
  return {
    episodes: data.episodes || [],
    sourceUrl:
      data.sourceUrl || `https://www.imdb.com/title/${encodeURIComponent(params.imdbId)}/episodes/`,
    language: data.language || 'en-US',
  };
}

export interface TvdbSearchSuggestion {
  tvdbId: number;
  name: string;
  year: string;
  imdbId?: string;
  url: string;
}

export async function searchTvdbViaProxy(params: {
  query: string;
  apiKey?: string;
  pin?: string;
}): Promise<TvdbSearchSuggestion[]> {
  const response = await fetch('/api/search/tvdb', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{
    results?: TvdbSearchSuggestion[];
    error?: string;
  }>(response, 'TVDB', { isProxyRoute: true });
  if (!response.ok) {
    throw new Error(data.error || `Erreur serveur TVDB (${response.status})`);
  }
  return Array.isArray(data.results) ? data.results : [];
}

export interface ImdbSearchSuggestion {
  imdbId: string;
  name: string;
  year: string;
  url: string;
}

export async function searchImdbViaProxy(params: {
  query: string;
  apiKey?: string;
}): Promise<ImdbSearchSuggestion[]> {
  const response = await fetch('/api/search/imdb', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{
    results?: ImdbSearchSuggestion[];
    error?: string;
  }>(response, 'IMDb/OMDb', { isProxyRoute: true });
  if (!response.ok) {
    throw new Error(data.error || `Erreur serveur IMDb/OMDb (${response.status})`);
  }
  return Array.isArray(data.results) ? data.results : [];
}
