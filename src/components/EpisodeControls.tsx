import { Search, X } from 'lucide-react';
import type { TmdbSeasonSummary } from '../types/tmdb';

interface EpisodeControlsProps {
  query: string;
  onQueryChange: (val: string) => void;
  onClearQuery: () => void;
  selectedSeason: string;
  onSeasonChange: (val: string) => void;
  seasons: TmdbSeasonSummary[];
  seasonsCollapsedPreference: boolean;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  countLabel: string;
}

export function EpisodeControls({
  query,
  onQueryChange,
  onClearQuery,
  selectedSeason,
  onSeasonChange,
  seasons,
  seasonsCollapsedPreference,
  onExpandAll,
  onCollapseAll,
  countLabel,
}: EpisodeControlsProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="w-4 h-4 text-[#777990] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="ep-search-input"
            type="text"
            value={query}
            onChange={e => onQueryChange(e.target.value)}
            aria-label="Filtrer les épisodes"
            placeholder="Filtrer les épisodes (titre, S05E16, date, résumé...)"
            className="w-full bg-[#141418] border border-[#2c2c38] rounded-lg pl-9 pr-8 py-2 text-sm text-[#e6e7ef] placeholder:text-[#6c6e84] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={onClearQuery}
              aria-label="Effacer la recherche"
              title="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-[#8e90a6] hover:text-[#e6e7ef] hover:bg-[#23232e] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <select
          id="season-filter"
          value={selectedSeason}
          onChange={e => onSeasonChange(e.target.value)}
          aria-label="Filtrer par saison"
          className="bg-[#141418] border border-[#2c2c38] rounded-lg px-3 py-2 text-xs font-medium text-[#e6e7ef] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
        >
          <option value="all">Toutes les saisons ({seasons.length})</option>
          {seasons.map(s => (
            <option key={s.season_number} value={String(s.season_number)}>
              Saison {s.season_number}
            </option>
          ))}
        </select>

        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={onExpandAll}
            aria-pressed={!seasonsCollapsedPreference}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              !seasonsCollapsedPreference
                ? 'bg-[#1a1a22] border-[#01b4e4] text-[#5cd4f4]'
                : 'bg-[#141418] border-[#2c2c38] text-[#c7c9d8] hover:bg-[#1e1e26]'
            }`}
          >
            Tout déplier
          </button>
          <button
            type="button"
            onClick={onCollapseAll}
            aria-pressed={seasonsCollapsedPreference}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              seasonsCollapsedPreference
                ? 'bg-[#1a1a22] border-[#01b4e4] text-[#5cd4f4]'
                : 'bg-[#141418] border-[#2c2c38] text-[#c7c9d8] hover:bg-[#1e1e26]'
            }`}
          >
            Tout replier
          </button>
        </div>

        <span
          id="ep-count"
          className="text-xs text-[#8e90a6] whitespace-nowrap ml-auto tabular-nums"
        >
          {countLabel}
        </span>
      </div>
    </div>
  );
}
