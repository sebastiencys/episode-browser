export type FinaleKind = 'series_finale' | 'season_finale' | 'mid_season_finale';
export type EpisodeSource = 'tmdb' | 'tvdb' | 'imdb';
export type TvdbSeasonType = 'default' | 'official' | 'dvd' | 'absolute';
export type EpisodeSyncMode = 'numbering' | 'name' | 'date';
export type TitleLanguage = string;

export interface NameSyncConfig {
  threshold: number;
  sameDateBonus: number;
  sameNumberBonus: number;
}

export interface ServerSourcesStatus {
  tmdbConfiguredOnServer: boolean;
  tvdbConfiguredOnServer: boolean;
  omdbConfiguredOnServer: boolean;
}

export interface TmdbGenre {
  id?: number;
  name: string;
}

export interface TmdbSeasonSummary {
  season_number: number;
  episode_count?: number;
  name?: string;
  air_date?: string | null;
}

export interface TmdbEpisodeRef {
  season_number: number;
  episode_number: number;
  air_date?: string | null;
  episode_type?: string | null;
}

export interface TmdbShowSummary {
  id: number;
  name?: string;
  original_name?: string;
  first_air_date?: string | null;
  number_of_seasons?: number;
  number_of_episodes?: number;
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
  genre_ids?: number[];
  genres?: Array<TmdbGenre | string>;
  year?: string;
  rating?: number;
  posterPath?: string;
}

export interface TmdbMovieSummary {
  id: number;
  title?: string;
  original_title?: string;
  release_date?: string | null;
  vote_average?: number;
  poster_path?: string | null;
}

export interface TmdbExternalIds {
  imdb_id?: string | null;
  tvdb_id?: number | null;
  wikidata_id?: string | null;
  facebook_id?: string | null;
  instagram_id?: string | null;
  twitter_id?: string | null;
}

export interface TmdbShowDetails extends TmdbShowSummary {
  overview?: string;
  status?: string;
  in_production?: boolean;
  homepage?: string | null;
  external_ids?: TmdbExternalIds | null;
  seasons?: TmdbSeasonSummary[];
  next_episode_to_air?: TmdbEpisodeRef | null;
  last_episode_to_air?: TmdbEpisodeRef | null;
  language?: TitleLanguage;
  secondaryName?: string;
}

export interface RawEpisode {
  s: number;
  e: number;
  title: string;
  secondaryTitle?: string;
  overview: string;
  air: string;
  rating: number;
  votes: number;
  still: string;
  episodeType?: string;
  episodeId?: string | number;
  externalUrl?: string;
  language?: TitleLanguage;
  secondaryLanguage?: TitleLanguage;
}

export interface ClassifiedEpisode extends RawEpisode {
  code: string;
  finaleKind: FinaleKind | null;
  isFinalEpisode: boolean;
}

export interface RecentShowEntry {
  id: number;
  name: string;
  year: string;
  rating: number;
  posterPath: string;
  genres: string[];
}

export interface GenreSection {
  genre: string;
  shows: RecentShowEntry[];
  isPinnedGenre: boolean;
}

export interface FinaleSummary {
  seriesFinale: ClassifiedEpisode | null;
  seasonFinales: ClassifiedEpisode[];
  midSeasonFinales: ClassifiedEpisode[];
  totalFinales: number;
}
