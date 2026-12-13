import type { RawEpisode, TmdbShowDetails, TmdbShowSummary } from '../types/tmdb';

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

async function tmdbFetch<T>(
  path: string,
  apiKey: string,
  params: Record<string, string> = {}
): Promise<T> {
  const url = new URL(BASE + path);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('language', 'fr-FR');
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
  apiKey: string
): Promise<TmdbShowSummary[]> {
  const data = await tmdbFetch<{ results?: TmdbShowSummary[] }>('/search/tv', apiKey, {
    query,
  });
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
  apiKey: string
): Promise<{ show: TmdbShowDetails; episodes: RawEpisode[] }> {
  const show = await tmdbFetch<TmdbShowDetails>(`/tv/${id}`, apiKey, {
    append_to_response: 'external_ids',
  });
  const seasons = (show.seasons || []).filter(s => s.season_number > 0);

  const seasonPayloads = await Promise.all(
    seasons.map(s =>
      tmdbFetch<TmdbSeasonResponse>(`/tv/${id}/season/${s.season_number}`, apiKey).catch(
        () => null
      )
    )
  );

  const episodes: RawEpisode[] = [];
  seasonPayloads.forEach(season => {
    if (!season || !season.episodes) return;
    season.episodes.forEach(ep => {
      episodes.push({
        s: season.season_number,
        e: ep.episode_number,
        title: ep.name || '',
        overview: ep.overview || '',
        air: ep.air_date || '',
        rating: ep.vote_average || 0,
        votes: ep.vote_count || 0,
        still: ep.still_path || '',
        episodeType: ep.episode_type || undefined,
      });
    });
  });

  return { show, episodes };
}
