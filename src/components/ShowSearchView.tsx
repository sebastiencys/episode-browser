import { useState, type FormEvent } from 'react';
import { ExternalLink, Film, Play, Search } from 'lucide-react';
import { DEMO_SHOWS, type DemoShowBundle } from '../data/demoShows';
import { POSTER_THUMB, tmdbShowUrl } from '../services/tmdbApi';
import type { TmdbShowSummary } from '../types/tmdb';
import { normalizeGenres } from '../utils/episodeSearch';

interface ShowSearchViewProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSearch: (rawQuery: string) => void;
  isSearching: boolean;
  hasSearched: boolean;
  results: TmdbShowSummary[];
  onSelectShow: (show: TmdbShowSummary) => void;
  onSelectDemoShow: (bundle: DemoShowBundle) => void;
}

function ResultPoster({ posterPath, title }: { posterPath?: string | null; title: string }) {
  const [failed, setFailed] = useState(false);

  if (!posterPath || failed) {
    return (
      <div
        className="w-10 h-[60px] rounded bg-[#1e1e27] border border-[#2c2c38] flex items-center justify-center text-[#6f7187] shrink-0"
        aria-hidden="true"
      >
        <Film className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={POSTER_THUMB + posterPath}
      alt={`Affiche de ${title}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-10 h-[60px] object-cover rounded bg-[#1e1e27] border border-[#2c2c38] shrink-0"
    />
  );
}

export function ShowSearchView({
  query,
  onQueryChange,
  onSearch,
  isSearching,
  hasSearched,
  results,
  onSelectShow,
  onSelectDemoShow,
}: ShowSearchViewProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(query);
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#777990] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="show-search-input"
            type="text"
            value={query}
            onChange={e => onQueryChange(e.target.value)}
            aria-label="Rechercher une série"
            placeholder="Rechercher une série sur TMDB (ex: Breaking Bad, Lost, Severance...)"
            className="w-full bg-[#141418] border border-[#2c2c38] rounded-lg pl-10 pr-4 py-2.5 text-[15px] text-[#e6e7ef] placeholder:text-[#6c6e84] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching}
          className="bg-[#01b4e4] hover:bg-[#19c2f0] disabled:opacity-50 text-[#05080b] font-semibold text-sm px-5 py-2.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isSearching ? 'Recherche...' : 'Rechercher'}
        </button>
      </form>

      {!hasSearched && !isSearching && (
        <section
          aria-label="Séries de démonstration"
          className="pt-2 space-y-3"
        >
          <div>
            <h2 className="text-sm font-semibold text-[#e6e7ef]">
              Explorer immédiatement sans clé API
            </h2>
            <p className="text-xs text-[#8e90a6] mt-0.5">
              Chargez une série de démonstration pour inspecter les finaux de saison, de mi-saison et de série.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {DEMO_SHOWS.map(bundle => (
              <button
                key={bundle.show.id}
                type="button"
                onClick={() => onSelectDemoShow(bundle)}
                className="group text-left bg-[#141418] hover:bg-[#1c1c23] border border-[#272732] hover:border-[#01b4e4]/60 rounded-xl p-4 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-sm text-[#e6e7ef] group-hover:text-[#01b4e4] transition-colors">
                    {bundle.show.name}
                  </span>
                  <Play
                    className="w-3.5 h-3.5 text-[#01b4e4] opacity-75 group-hover:opacity-100 shrink-0"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs text-[#8e90a6] mt-1">{bundle.tagline}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {isSearching && (
        <div className="py-10 text-center text-sm text-[#8e90a6]" role="status">
          <div className="inline-block w-6 h-6 border-2 border-[#2c2c38] border-t-[#01b4e4] rounded-full animate-spin mb-2" />
          <div>Recherche en cours sur TMDB...</div>
        </div>
      )}

      {!isSearching && hasSearched && results.length === 0 && (
        <div className="py-10 text-center text-sm text-[#8e90a6] bg-[#141418] border border-[#272732] rounded-xl">
          Aucune série trouvée pour cette recherche.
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
