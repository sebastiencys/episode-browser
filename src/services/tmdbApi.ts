import type { RawEpisode, TmdbShowDetails, TmdbShowSummary } from '../types/tmdb';

const BASE = 'https://api.themoviedb.org/3';
export const TMDB_WEB = 'https://www.themoviedb.org/tv/';
export const POSTER_THUMB = 'https://image.tmdb.org/t/p/w92';
export const POSTER_CARD = 'https://image.tmdb.org/t/p/w342';
export const STILL_IMG = 'https://image.tmdb.org/t/p/w185';

export function tmdbShowUrl(id: number): string {
  return `${TMDB_WEB}${encodeURIComponent(String(id))}`;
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
  const show = await tmdbFetch<TmdbShowDetails>(`/tv/${id}`, apiKey);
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
