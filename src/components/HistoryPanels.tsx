import { useState } from 'react';
import { ExternalLink, Film, Pin, X } from 'lucide-react';
import { POSTER_CARD, tmdbShowUrl } from '../services/tmdbApi';
import type { RecentShowEntry } from '../types/tmdb';
import { buildExclusiveGenreSections } from '../utils/episodeSearch';

const MAX_COMPACT_SHOWS = 8;
const MAX_DETAILED_SHOWS = 24;

interface HistoryPanelsProps {
  mode: 'detailed' | 'compact';
  recentSearches: string[];
  recentShows: RecentShowEntry[];
  pinnedShows: number[];
  pinnedGenres: string[];
  onRunSearch: (term: string) => void;
  onRemoveSearch: (term: string) => void;
  onClearSearches: () => void;
  onSelectShowById: (id: number) => void;
  onRemoveShow: (id: number) => void;
  onClearShows: () => void;
  onTogglePinShow: (id: number) => void;
  onTogglePinGenre: (genre: string) => void;
}

function PosterVisual({ show }: { show: RecentShowEntry }) {
  const [failed, setFailed] = useState(false);

  if (!show.posterPath || failed) {
    return (
      <div className="w-full aspect-[2/3] bg-gradient-to-br from-[#191b24] via-[#13141b] to-[#0f1015] flex flex-col items-center justify-center p-4 text-center border-b border-[#272732]">
        <Film className="w-7 h-7 text-[#01b4e4]/60 mb-2.5" aria-hidden="true" />
        <span className="font-display font-semibold text-xs text-[#d6d8e5] line-clamp-3 leading-snug">
          {show.name}
        </span>
        {show.year && (
          <span className="text-[11px] text-[#7b7d93] mt-1 tabular-nums">{show.year}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={POSTER_CARD + show.posterPath}
      alt={`Affiche de ${show.name}`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full aspect-[2/3] object-cover bg-[#0d0d10] block border-b border-[#272732]"
    />
  );
}

function ShowPosterCard({
  show,
  pinned,
  onSelect,
  onTogglePin,
  onRemove,
}: {
  show: RecentShowEntry;
  pinned: boolean;
  onSelect: () => void;
  onTogglePin: () => void;
  onRemove: () => void;
}) {
  return (
    <article className="group relative bg-[#1a1a22] border border-[#2b2b38] hover:border-[#01b4e4]/70 rounded-xl overflow-hidden flex flex-col transition-colors">
      <div className="absolute top-2 left-2 right-2 z-10 flex items-center justify-between pointer-events-none">
        <button
          type="button"
          onClick={onTogglePin}
          aria-pressed={pinned}
          aria-label={`${pinned ? 'Désépingler' : 'Épingler'} ${show.name}`}
          title={pinned ? 'Désépingler cette émission' : 'Épingler cette émission'}
          className={`pointer-events-auto w-7 h-7 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
            pinned
              ? 'bg-[#01b4e4]/25 border-[#01b4e4] text-[#5cd4f4]'
              : 'bg-[#0d0d10]/85 border-[#2c2c38] text-[#b4b6c9] hover:border-[#01b4e4] hover:text-[#01b4e4]'
          }`}
        >
          <Pin className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onRemove}
          aria-label={`Supprimer ${show.name} de l'historique`}
          title="Supprimer"
          className="pointer-events-auto w-7 h-7 rounded-lg bg-[#0d0d10]/85 border border-[#2c2c38] text-[#b4b6c9] hover:bg-[#991b1b]/90 hover:border-[#f87171] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        onClick={onSelect}
        className="text-left flex-1 flex flex-col cursor-pointer"
      >
        <PosterVisual show={show} />
        <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
          <div className="text-xs font-semibold text-[#e6e7ef] group-hover:text-[#01b4e4] transition-colors line-clamp-2 leading-snug">
            {show.name}
          </div>
          {(show.year || show.rating > 0) && (
            <div className="text-[11px] text-[#8e90a6] tabular-nums">
              {[show.year, show.rating > 0 ? `★ ${show.rating.toFixed(1)}` : '']
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>
      </button>

      <div className="px-2.5 pb-2 pt-0 flex justify-end">
        <a
          href={tmdbShowUrl(show.id)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Ouvrir ${show.name} sur TMDB`}
          className="inline-flex items-center gap-1 text-[11px] text-[#7b7d93] hover:text-[#01b4e4] transition-colors"
        >
          <span>TMDB</span>
          <ExternalLink className="w-3 h-3" aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

export function HistoryPanels({
  mode,
  recentSearches,
  recentShows,
  pinnedShows,
  pinnedGenres,
  onRunSearch,
  onRemoveSearch,
  onClearSearches,
  onSelectShowById,
  onRemoveShow,
  onClearShows,
  onTogglePinShow,
  onTogglePinGenre,
}: HistoryPanelsProps) {
  const hasSearches = recentSearches.length > 0;
  const hasShows = recentShows.length > 0;

  if (!hasSearches && !hasShows) return null;

  const searchesBar = hasSearches ? (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-[#8e90a6] whitespace-nowrap">Recherches récentes :</span>
      {recentSearches.map(term => (
        <span
          key={term}
          className="inline-flex items-center gap-1 bg-[#1a1a22] border border-[#2b2b38] rounded-lg pl-2.5 pr-1 py-1 text-xs text-[#e6e7ef]"
        >
          <button
            type="button"
            onClick={() => onRunSearch(term)}
            className="hover:text-[#01b4e4] transition-colors cursor-pointer"
          >
            {term}
          </button>
          <button
            type="button"
            onClick={() => onRemoveSearch(term)}
            aria-label={`Supprimer ${term} de l'historique`}
            className="p-0.5 text-[#7b7d93] hover:text-[#f87171] transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={onClearSearches}
        className="ml-auto text-xs text-[#8e90a6] hover:text-[#e6e7ef] transition-colors cursor-pointer"
      >
        Tout effacer
      </button>
    </div>
  ) : null;

  if (mode === 'compact') {
    const compactShows = recentShows.slice(0, MAX_COMPACT_SHOWS);
    return (
      <div className="bg-[#141418] border border-[#272732] rounded-xl px-4 py-3 space-y-2.5">
        {searchesBar}
        {compactShows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#8e90a6] whitespace-nowrap">Émissions récentes :</span>
            {compactShows.map(show => {
              const pinned = pinnedShows.includes(show.id);
              return (
                <span
                  key={show.id}
                  className="inline-flex items-center gap-1 bg-[#1a1a22] border border-[#2b2b38] rounded-lg pl-2.5 pr-1 py-1 text-xs text-[#e6e7ef]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectShowById(show.id)}
                    className="inline-flex items-center gap-1 hover:text-[#01b4e4] transition-colors cursor-pointer"
                  >
                    {pinned && <Pin className="w-3 h-3 text-[#01b4e4]" aria-hidden="true" />}
                    <span>{show.name}</span>
                    {show.year && (
                      <span className="text-[#8e90a6] tabular-nums">({show.year})</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveShow(show.id)}
                    aria-label={`Supprimer ${show.name} des émissions récentes`}
                    className="p-0.5 text-[#7b7d93] hover:text-[#f87171] transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </span>
              );
            })}
            <button
              type="button"
              onClick={onClearShows}
              className="ml-auto text-xs text-[#8e90a6] hover:text-[#e6e7ef] transition-colors cursor-pointer"
            >
              Tout effacer
            </button>
          </div>
        )}
      </div>
    );
  }

  const pinnedShowItems = pinnedShows
    .map(id => recentShows.find(show => show.id === id))
    .filter((s): s is RecentShowEntry => Boolean(s));

  const genreSections = buildExclusiveGenreSections(recentShows, pinnedShows, pinnedGenres);

  return (
    <div className="space-y-4">
      {searchesBar}

      {hasShows && (
        <section
          aria-label="Historique des émissions consultées par genre"
          className="border-t border-[#24242f] pt-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-[#e6e7ef] tabular-nums">
              Émissions consultées récemment ({recentShows.length} / {MAX_DETAILED_SHOWS})
            </h2>
            <button
              type="button"
              onClick={onClearShows}
              className="text-xs text-[#8e90a6] hover:text-[#e6e7ef] transition-colors cursor-pointer"
            >
              Tout effacer
            </button>
          </div>

          {pinnedShowItems.length > 0 && (
            <div className="space-y-3 pb-4 border-b border-[#24242f]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#01b4e4] uppercase tracking-wider">
                <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Épinglés</span>
                <span className="text-[#8e90a6] font-normal normal-case tracking-normal tabular-nums">
                  ({pinnedShowItems.length})
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3.5">
                {pinnedShowItems.map(show => (
                  <ShowPosterCard
                    key={show.id}
                    show={show}
                    pinned={true}
                    onSelect={() => onSelectShowById(show.id)}
                    onTogglePin={() => onTogglePinShow(show.id)}
                    onRemove={() => onRemoveShow(show.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {genreSections.map(({ genre, shows, isPinnedGenre }) => (
            <div key={genre} className="space-y-3">
              <div className="flex items-center gap-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#90cea1]">
                  {genre}{' '}
                  <span className="text-[#8e90a6] font-normal normal-case tracking-normal tabular-nums">
                    ({shows.length})
                  </span>
                </h3>
                {genre !== 'Autres' && (
                  <button
                    type="button"
                    onClick={() => onTogglePinGenre(genre)}
                    aria-pressed={isPinnedGenre}
                    className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                      isPinnedGenre
                        ? 'bg-[#01b4e4]/15 border-[#01b4e4] text-[#5cd4f4]'
                        : 'bg-[#1a1a22] border-[#2b2b38] text-[#8e90a6] hover:border-[#01b4e4] hover:text-[#e6e7ef]'
                    }`}
                  >
                    <Pin className="w-3 h-3" aria-hidden="true" />
                    <span>{isPinnedGenre ? 'Genre épinglé' : 'Épingler'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3.5">
                {shows.map(show => (
                  <ShowPosterCard
                    key={show.id}
                    show={show}
                    pinned={pinnedShows.includes(show.id)}
                    onSelect={() => onSelectShowById(show.id)}
                    onTogglePin={() => onTogglePinShow(show.id)}
                    onRemove={() => onRemoveShow(show.id)}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
