import type {
  RawEpisode,
  ServerSourcesStatus,
  TitleLanguage,
  TmdbShowDetails,
  TmdbShowSummary,
  TvdbSeasonType,
} from '../types/tmdb';

const BASE = 'https://api.themoviedb.org/3';
export const TMDB_WEB = 'https://www.themoviedb.org/tv/';
export const POSTER_THUMB = 'https://image.tmdb.org/t/p/w92';
export const POSTER_CARD = 'https://image.tmdb.org/t/p/w342';
export const STILL_IMG = 'https://image.tmdb.org/t/p/w185';

export function tmdbShowUrl(id: number): string {
  return `${TMDB_WEB}${encodeURIComponent(String(id))}`;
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

  const homepageUrl = sanitizeHttpUrl(show.homepage);
  if (homepageUrl) {
    links.push({
      id: 'homepage',
      label: 'Site officiel',
      url: homepageUrl,
      ariaLabel: `Ouvrir le site officiel de ${title}`,
    });
  }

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

function toTmdbLanguageParam(language: TitleLanguage): string {
  return language === 'en' ? 'en-US' : 'fr-FR';
}

async function tmdbFetch<T>(
  path: string,
  apiKey: string,
  params: Record<string, string> = {},
  language: TitleLanguage = 'fr'
): Promise<T> {
  const url = new URL(BASE + path);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('language', toTmdbLanguageParam(language));
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`TMDB ${response.status}: ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

export async function searchTmdbShows(
  query: string,
  apiKey: string,
  language: TitleLanguage = 'fr'
): Promise<TmdbShowSummary[]> {
  const data = await tmdbFetch<{ results?: TmdbShowSummary[] }>(
    '/search/tv',
    apiKey,
    { query },
    language
  );
  return data.results || [];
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
  includeEnglishTitles = false
): Promise<{ show: TmdbShowDetails; episodes: RawEpisode[] }> {
  const [rawShowFr, rawShowEn] = await Promise.all([
    tmdbFetch<TmdbShowDetails>(
      `/tv/${id}`,
      apiKey,
      { append_to_response: 'external_ids' },
      'fr'
    ),
    includeEnglishTitles
      ? tmdbFetch<TmdbShowDetails>(`/tv/${id}`, apiKey, {}, 'en').catch(() => null)
      : Promise.resolve(null),
  ]);

  const frShowName = (rawShowFr.name || '').trim();
  const enShowName = (rawShowEn?.name || '').trim();
  const show: TmdbShowDetails = {
    ...rawShowFr,
    language: 'fr',
    englishName:
      includeEnglishTitles && enShowName && enShowName.toLowerCase() !== frShowName.toLowerCase()
        ? enShowName
        : undefined,
  };
  const seasons = (show.seasons || []).filter(s => s.season_number > 0);

  const [seasonPayloadsFr, seasonPayloadsEn] = await Promise.all([
    Promise.all(
      seasons.map(s =>
        tmdbFetch<TmdbSeasonResponse>(
          `/tv/${id}/season/${s.season_number}`,
          apiKey,
          {},
          'fr'
        ).catch(() => null)
      )
    ),
    includeEnglishTitles
      ? Promise.all(
          seasons.map(s =>
            tmdbFetch<TmdbSeasonResponse>(
              `/tv/${id}/season/${s.season_number}`,
              apiKey,
              {},
              'en'
            ).catch(() => null)
          )
        )
      : Promise.resolve([] as Array<TmdbSeasonResponse | null>),
  ]);

  const englishTitleByCode = new Map<string, string>();
  if (includeEnglishTitles) {
    seasonPayloadsEn.forEach(season => {
      if (!season || !season.episodes) return;
      season.episodes.forEach(ep => {
        const cleanEn = (ep.name || '').trim();
        if (cleanEn) {
          englishTitleByCode.set(`${season.season_number}:${ep.episode_number}`, cleanEn);
        }
      });
    });
  }

  const episodes: RawEpisode[] = [];
  seasonPayloadsFr.forEach(season => {
    if (!season || !season.episodes) return;
    season.episodes.forEach(ep => {
      const frTitle = (ep.name || '').trim();
      const enTitle = englishTitleByCode.get(`${season.season_number}:${ep.episode_number}`) || '';
      const hasFrTitle = frTitle.length > 0;
      const primaryTitle = hasFrTitle ? frTitle : enTitle;
      const primaryLang: TitleLanguage = hasFrTitle ? 'fr' : enTitle ? 'en' : 'fr';

      episodes.push({
        s: season.season_number,
        e: ep.episode_number,
        title: primaryTitle,
        englishTitle:
          includeEnglishTitles &&
          primaryLang === 'fr' &&
          enTitle &&
          enTitle.toLowerCase() !== primaryTitle.toLowerCase()
            ? enTitle
            : undefined,
        overview: ep.overview || '',
        air: ep.air_date || '',
        rating: ep.vote_average || 0,
        votes: ep.vote_count || 0,
        still: ep.still_path || '',
        episodeType: ep.episode_type || undefined,
        language: primaryLang,
      });
    });
  });

  return { show, episodes };
}

export async function fetchServerSourcesStatus(): Promise<ServerSourcesStatus> {
  const response = await fetch('/api/sources/status');
  if (!response.ok) {
    return { tvdbConfiguredOnServer: false, omdbConfiguredOnServer: false };
  }
  return response.json() as Promise<ServerSourcesStatus>;
}

export async function fetchTvdbEpisodesViaProxy(params: {
  tvdbId: number;
  seasonType: TvdbSeasonType;
  includeEnglish?: boolean;
  apiKey?: string;
  pin?: string;
}): Promise<{
  episodes: RawEpisode[];
  sourceUrl: string;
  seasonType: TvdbSeasonType;
  language: TitleLanguage;
  hasEnglishTitles: boolean;
}> {
  const response = await fetch('/api/episodes/tvdb', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await response.json()) as {
    episodes?: RawEpisode[];
    sourceUrl?: string;
    seasonType?: TvdbSeasonType;
    language?: TitleLanguage;
    hasEnglishTitles?: boolean;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || `Erreur serveur TVDB (${response.status})`);
  }
  return {
    episodes: data.episodes || [],
    sourceUrl: data.sourceUrl || tvdbSeriesUrl(params.tvdbId),
    seasonType: data.seasonType || params.seasonType,
    language: data.language || 'fr',
    hasEnglishTitles: Boolean(data.hasEnglishTitles),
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
  const data = (await response.json()) as {
    episodes?: RawEpisode[];
    sourceUrl?: string;
    language?: TitleLanguage;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || `Erreur serveur IMDb/OMDb (${response.status})`);
  }
  return {
    episodes: data.episodes || [],
    sourceUrl:
      data.sourceUrl || `https://www.imdb.com/title/${encodeURIComponent(params.imdbId)}/episodes/`,
    language: data.language || 'en',
  };
}
