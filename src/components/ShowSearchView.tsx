import { ExternalLink } from 'lucide-react';
import { tmdbMovieUrl, tmdbShowUrl } from '../services/tmdbApi';
import type { RecentShowEntry, TmdbMovieSummary, TmdbShowSummary } from '../types/tmdb';
import { normalizeGenres } from '../utils/episodeSearch';
import { ResultPoster, ShowSearchBar } from './ShowSearchBar';

interface ShowSearchViewProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSearch: (rawQuery: string) => void;
  isSearching: boolean;
  hasSearched: boolean;
  results: TmdbShowSummary[];
  movieFallbackResults: TmdbMovieSummary[];
  onSelectShow: (show: TmdbShowSummary) => void;
  onSelectShowById: (id: number) => void;
  apiKey: string;
  tmdbConfiguredOnServer?: boolean;
  primaryLanguage: string;
  recentShows: RecentShowEntry[];
  recentSearches: string[];
}

export function ShowSearchView({
  query,
  onQueryChange,
  onSearch,
  isSearching,
  hasSearched,
  results,
  movieFallbackResults,
  onSelectShow,
  onSelectShowById,
  apiKey,
  tmdbConfiguredOnServer = false,
  primaryLanguage,
  recentShows,
  recentSearches,
}: ShowSearchViewProps) {
  return (
    <div className="space-y-5">
      <ShowSearchBar
        query={query}
        onQueryChange={onQueryChange}
        onSearch={onSearch}
        isSearching={isSearching}
        onSelectShow={onSelectShow}
        onSelectShowById={onSelectShowById}
        apiKey={apiKey}
        tmdbConfiguredOnServer={tmdbConfiguredOnServer}
        primaryLanguage={primaryLanguage}
        recentShows={recentShows}
        recentSearches={recentSearches}
      />

      {isSearching && (
        <div className="py-10 text-center text-sm text-[#8e90a6]" role="status">
          <div className="inline-block w-6 h-6 border-2 border-[#2c2c38] border-t-[#01b4e4] rounded-full animate-spin mb-2" />
          <div>Recherche en cours sur TMDB...</div>
        </div>
      )}

      {!isSearching && hasSearched && results.length === 0 && movieFallbackResults.length === 0 && (
        <div className="py-10 text-center text-sm text-[#8e90a6] bg-[#141418] border border-[#272732] rounded-xl">
          Aucune série trouvée pour cette recherche.
        </div>
      )}

      {!isSearching && hasSearched && results.length === 0 && movieFallbackResults.length > 0 && (
        <div className="space-y-3" aria-label="Films correspondants sur TMDB">
          <div className="bg-[#141418] border border-[#272732] rounded-xl px-4 py-3 text-sm text-[#a9abc0]">
            Aucune série trouvée pour cette recherche, mais des{' '}
            <span className="text-[#f3f4f8] font-medium">films</span> correspondent sur TMDB
            (accès externe uniquement) :
          </div>
          <div className="space-y-2">
            {movieFallbackResults.slice(0, 8).map(movie => {
              const title = movie.title || movie.original_title || 'Film sans titre';
              const year = movie.release_date ? movie.release_date.slice(0, 4) : '';
              const rating =
                typeof movie.vote_average === 'number' && movie.vote_average > 0
                  ? `★ ${movie.vote_average.toFixed(1)}`
                  : '';

              return (
                <a
                  key={movie.id}
                  href={tmdbMovieUrl(movie.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Ouvrir le film ${title} sur TMDB`}
                  className="group flex items-center gap-3.5 bg-[#141418] hover:bg-[#1b1b22] border border-[#272732] hover:border-amber-400/50 rounded-xl p-3 transition-colors"
                >
                  <ResultPoster posterPath={movie.poster_path} title={title} />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-[#e6e7ef] group-hover:text-amber-300 transition-colors truncate">
                      {title}
                    </div>
                    <div className="text-xs text-[#8e90a6] mt-1 tabular-nums flex flex-wrap items-center gap-x-1.5">
                      <span className="text-amber-300/90 font-medium">Film</span>
                      {year && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{year}</span>
                        </>
                      )}
                      {rating && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{rating}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>movie/{movie.id}</span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8e90a6] group-hover:text-amber-300 transition-colors shrink-0">
                    <span>TMDB</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      )}

      {!isSearching && results.length > 0 && (
        <div className="space-y-2" aria-label="Résultats de recherche">
          {results.slice(0, 8).map(show => {
            const title = show.name || 'Série sans titre';
            const genres = normalizeGenres(show);
            const year = show.first_air_date ? show.first_air_date.slice(0, 4) : '?';
            const rating = show.vote_average ? show.vote_average.toFixed(1) : '?';

            return (
              <div
                key={show.id}
                className="flex items-center gap-3.5 bg-[#141418] hover:bg-[#1b1b22] border border-[#272732] hover:border-[#01b4e4]/50 rounded-xl p-3 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectShow(show)}
                  className="flex items-center gap-3.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <ResultPoster posterPath={show.poster_path} title={title} />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-[#e6e7ef] truncate">{title}</div>
                    <div className="text-xs text-[#8e90a6] mt-1 tabular-nums flex flex-wrap items-center gap-x-1.5">
                      <span>{year}</span>
                      {show.number_of_seasons ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{show.number_of_seasons} saisons</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>★ {rating}</span>
                      {genres.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#90cea1]">{genres.join(' / ')}</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
                <a
                  href={tmdbShowUrl(show.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Ouvrir ${title} sur TMDB`}
                  title="Voir sur TMDB"
                  className="p-2 rounded-lg text-[#8e90a6] hover:text-[#01b4e4] hover:bg-[#23232e] transition-colors shrink-0"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
