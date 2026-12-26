import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  LocateFixed,
  X,
} from 'lucide-react';
import { tmdbEpisodeUrl, tvdbSeriesUrl } from '../services/tmdbApi';
import type { ClassifiedEpisode, EpisodeSource } from '../types/tmdb';
import {
  DUPLICATE_REASON_LABELS,
  type DuplicateEpisodeGroup,
  type DuplicateReason,
} from '../utils/duplicateEpisodes';
import {
  computeDateDeltaDays,
  computeTitleDiffSegments,
  formatDateDeltaLabel,
} from '../utils/episodeDiffDisplay';

interface DuplicateEpisodesModalProps {
  isOpen: boolean;
  onClose: () => void;
  showId: number;
  showTitle: string;
  tvdbId?: number | null;
  imdbId?: string | null;
  selectedSources: EpisodeSource[];
  duplicatesBySource: Record<EpisodeSource, DuplicateEpisodeGroup[]>;
  isSeason0Ignored: boolean;
  onJumpToEpisode: (source: EpisodeSource, ep: ClassifiedEpisode) => void;
}

const SOURCE_LABELS: Record<EpisodeSource, string> = {
  tmdb: 'TMDB',
  tvdb: 'TVDB',
  imdb: 'OMDb (IMDb)',
};

const SOURCE_ACCENTS: Record<EpisodeSource, { activeTab: string; dot: string; badge: string }> = {
  tmdb: {
    activeTab: 'bg-[#1a1c26] border-[#01b4e4] text-[#66d9f7]',
    dot: 'bg-[#01b4e4]',
    badge: 'text-[#66d9f7]',
  },
  tvdb: {
    activeTab: 'bg-[#18231c] border-[#90cea1] text-[#a5dbb4]',
    dot: 'bg-[#90cea1]',
    badge: 'text-[#90cea1]',
  },
  imdb: {
    activeTab: 'bg-[#262113] border-[#f5c518] text-[#f7d24b]',
    dot: 'bg-[#f5c518]',
    badge: 'text-[#f5c518]',
  },
};

const REASON_BADGE_CLASSES: Record<DuplicateReason, string> = {
  exact_title_and_date: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
  exact_title: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  same_date_similar_title: 'border-orange-400/50 bg-orange-500/15 text-orange-200',
  similar_title: 'border-[#393b4d] bg-[#1e1f2a] text-[#c7c9d8]',
};

function formatDateFr(iso?: string): string {
  if (!iso) return 'Date inconnue';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts.map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getExternalEpisodeUrl(
  source: EpisodeSource,
  showId: number,
  ep: ClassifiedEpisode,
  tvdbId?: number | null,
  imdbId?: string | null
): string | null {
  if (ep.externalUrl) return ep.externalUrl;
  if (source === 'tmdb') return tmdbEpisodeUrl(showId, ep.s, ep.e);
  if (source === 'tvdb' && tvdbId) return tvdbSeriesUrl(tvdbId);
  if (source === 'imdb' && imdbId) {
    return `https://www.imdb.com/title/${encodeURIComponent(imdbId)}/episodes/?season=${ep.s}`;
  }
  return null;
}

function DiffedDuplicateTitle({
  title,
  primaryTitle,
}: {
  title: string;
  primaryTitle: string;
}) {
  const segments = useMemo(
    () => computeTitleDiffSegments(title, primaryTitle),
    [title, primaryTitle]
  );

  if (!segments || segments.every(seg => !seg.diff)) {
    return <>{title || 'Sans titre'}</>;
  }

  return (
    <>
      {segments.map((seg, idx) =>
        seg.diff ? (
          <mark
            key={idx}
            className="bg-amber-500/20 text-amber-200 rounded px-0.5 not-italic"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </>
  );
}

export function DuplicateEpisodesModal({
  isOpen,
  onClose,
  showId,
  showTitle,
  tvdbId,
  imdbId,
  selectedSources,
  duplicatesBySource,
  isSeason0Ignored,
  onJumpToEpisode,
}: DuplicateEpisodesModalProps) {
  const [activeSource, setActiveSource] = useState<EpisodeSource>(selectedSources[0] || 'tmdb');
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  // Pick the first selected source that actually has duplicates when opening
  useEffect(() => {
    if (!isOpen) return;
    const firstWithDuplicates =
      selectedSources.find(src => duplicatesBySource[src]?.length > 0) ??
      selectedSources[0] ??
      'tmdb';
    setActiveSource(firstWithDuplicates);
    setExpandedGroupIds({});
  }, [isOpen, selectedSources, duplicatesBySource]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const activeGroups = duplicatesBySource[activeSource] || [];
  const totalExtraInActive = useMemo(
    () => activeGroups.reduce((sum, g) => sum + g.duplicates.length, 0),
    [activeGroups]
  );

  const allExpanded =
    activeGroups.length > 0 && activeGroups.every(g => Boolean(expandedGroupIds[g.id]));

  const toggleGroup = (id: string) => {
    setExpandedGroupIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedGroupIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const g of activeGroups) next[g.id] = true;
    setExpandedGroupIds(next);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="duplicate-modal-title"
        className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl border border-[#2c2c38] bg-[#141418] shadow-2xl shadow-black/60 overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-4 border-b border-[#272732] bg-[#16161d]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/40 bg-rose-500/15 text-rose-300 shrink-0">
              <Copy className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="duplicate-modal-title"
                className="font-display text-base sm:text-lg font-bold text-[#f3f4f8] leading-tight"
              >
                Doublons potentiels — {showTitle}
              </h2>
              <p className="text-xs text-[#9ca0b5] mt-1">
                {activeGroups.length} groupe{activeGroups.length > 1 ? 's' : ''} ·{' '}
                {totalExtraInActive} doublon{totalExtraInActive > 1 ? 's' : ''} suspecté
                {totalExtraInActive > 1 ? 's' : ''} dans{' '}
                <span className={SOURCE_ACCENTS[activeSource].badge}>
                  {SOURCE_LABELS[activeSource]}
                </span>
                {isSeason0Ignored ? ' · Saison 0 ignorée (repliée)' : ''}
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre des doublons"
            className="p-1.5 rounded-lg text-[#8e90a6] hover:text-[#f3f4f8] hover:bg-[#23232e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01b4e4]/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {(selectedSources.length > 1 || activeGroups.length > 1) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-[#272732] bg-[#121217]">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Sources">
              {selectedSources.length > 1 &&
                selectedSources.map(source => {
                  const count = duplicatesBySource[source]?.length ?? 0;
                  const isActive = source === activeSource;
                  return (
                    <button
                      key={source}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setActiveSource(source);
                        setExpandedGroupIds({});
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                        isActive
                          ? SOURCE_ACCENTS[source].activeTab
                          : count === 0
                            ? 'bg-[#111115] border-[#22222c] text-[#5e6076] hover:text-[#9ca0b5]'
                            : 'bg-[#18181f] border-[#2c2c38] text-[#c7c9d8] hover:text-[#e6e7ef] hover:bg-[#20202a]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${SOURCE_ACCENTS[source].dot} ${
                          count === 0 && !isActive ? 'opacity-40' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {SOURCE_LABELS[source]} ({count})
                      </span>
                    </button>
                  );
                })}
            </div>

            {activeGroups.length > 1 && (
              <button
                type="button"
                onClick={handleToggleAll}
                className="text-xs font-medium text-[#66d9f7] hover:text-[#9be4f8] transition-colors cursor-pointer whitespace-nowrap"
              >
                {allExpanded ? 'Tout replier' : 'Tout déplier'}
              </button>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-2.5">
          {activeGroups.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#8e90a6]">
              Aucun doublon potentiel détecté dans {SOURCE_LABELS[activeSource]}.
            </div>
          ) : (
            activeGroups.map(group => {
              const isExpanded = Boolean(expandedGroupIds[group.id]);
              const primaryUrl = getExternalEpisodeUrl(
                group.source,
                showId,
                group.primary,
                tvdbId,
                imdbId
              );

              return (
                <div
                  key={group.id}
                  className="rounded-xl border border-[#2a2a36] bg-[#18181f] overflow-hidden"
                >
                  <div className="flex items-start sm:items-center gap-2 p-3 hover:bg-[#1e1e28] transition-colors">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      aria-expanded={isExpanded}
                      className="flex-1 min-w-0 flex items-start sm:items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01b4e4]/70 rounded-md"
                    >
                      {isExpanded ? (
                        <ChevronDown
                          className="w-4 h-4 text-[#01b4e4] mt-0.5 sm:mt-0 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronRight
                          className="w-4 h-4 text-[#8e90a6] mt-0.5 sm:mt-0 shrink-0"
                          aria-hidden="true"
                        />
                      )}

                      <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#101016] border border-[#2c2c38] text-[#66d9f7] tabular-nums shrink-0">
                        {group.primary.code}
                      </span>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-[#f3f4f8] truncate">
                            {group.primary.title || 'Sans titre'}
                          </span>
                          {group.primary.secondaryTitle && (
                            <span className="text-xs text-[#8e90a6] truncate">
                              ({group.primary.secondaryTitle})
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-[11px] text-[#8e90a6] tabular-nums">
                          <span>{formatDateFr(group.primary.air)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center rounded border px-1.5 py-0 text-[10px] font-medium ${
                              REASON_BADGE_CLASSES[group.strongestReason]
                            }`}
                          >
                            {DUPLICATE_REASON_LABELS[group.strongestReason]}
                          </span>
                        </div>
                      </div>

                      <span className="inline-flex items-center rounded-md border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-200 whitespace-nowrap shrink-0 tabular-nums">
                        +{group.duplicates.length} doublon
                        {group.duplicates.length > 1 ? 's' : ''}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onJumpToEpisode(group.source, group.primary)}
                        title={`Aller à ${group.primary.code} dans la liste`}
                        aria-label={`Aller à ${group.primary.code}`}
                        className="p-1.5 rounded-md border border-[#2c2c38] bg-[#141418] text-[#9ca0b5] hover:text-[#66d9f7] hover:border-[#01b4e4]/50 transition-colors cursor-pointer"
                      >
                        <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      {primaryUrl && (
                        <a
                          href={primaryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Ouvrir ${group.primary.code} sur ${SOURCE_LABELS[group.source]}`}
                          aria-label={`Ouvrir ${group.primary.code} sur ${SOURCE_LABELS[group.source]}`}
                          className="p-1.5 rounded-md border border-[#2c2c38] bg-[#141418] text-[#9ca0b5] hover:text-[#e6e7ef] hover:border-[#3c3c4e] transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[#272732] bg-[#121217] px-3 py-2.5 pl-6 sm:pl-10 space-y-2">
                      <p className="text-[11px] font-medium text-[#8e90a6]">
                        Doublon{group.duplicates.length > 1 ? 's' : ''} suspecté
                        {group.duplicates.length > 1 ? 's' : ''} avec une numérotation suivante :
                      </p>

                      {group.duplicates.map(({ episode, reason, similarity }) => {
                        const dateDeltaDays = computeDateDeltaDays(
                          episode.air || null,
                          group.primary.air || null
                        );
                        const dateDeltaLabel =
                          dateDeltaDays !== null && dateDeltaDays !== 0
                            ? formatDateDeltaLabel(dateDeltaDays)
                            : '';
                        const epUrl = getExternalEpisodeUrl(
                          group.source,
                          showId,
                          episode,
                          tvdbId,
                          imdbId
                        );

                        return (
                          <div
                            key={`${episode.code}-${episode.episodeId ?? episode.air}`}
                            className="flex items-start sm:items-center justify-between gap-2 rounded-lg border border-[#262632] bg-[#18181f] px-3 py-2"
                          >
                            <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-rose-500/10 border border-rose-400/35 text-rose-200 tabular-nums shrink-0">
                                {episode.code}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium text-[#e6e7ef]">
                                  <DiffedDuplicateTitle
                                    title={episode.title}
                                    primaryTitle={group.primary.title}
                                  />
                                  {episode.secondaryTitle && (
                                    <span className="text-xs text-[#8e90a6] font-normal">
                                      {' '}
                                      ({episode.secondaryTitle})
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-[11px] text-[#8e90a6] tabular-nums">
                                  <span>{formatDateFr(episode.air)}</span>
                                  {dateDeltaLabel && (
                                    <span className="text-amber-300/90">({dateDeltaLabel})</span>
                                  )}
                                  {episode.rating > 0 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>★ {episode.rating.toFixed(1)}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`inline-flex items-center rounded border px-1.5 py-0 text-[10px] font-medium ${REASON_BADGE_CLASSES[reason]}`}
                                  >
                                    {DUPLICATE_REASON_LABELS[reason]}
                                    {similarity < 1 ? ` · ${Math.round(similarity * 100)} %` : ''}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => onJumpToEpisode(group.source, episode)}
                                title={`Aller à ${episode.code} dans la liste`}
                                aria-label={`Aller à ${episode.code}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#2c2c38] bg-[#141418] text-[11px] font-medium text-[#c7c9d8] hover:text-[#66d9f7] hover:border-[#01b4e4]/50 transition-colors cursor-pointer"
                              >
                                <LocateFixed className="w-3 h-3" aria-hidden="true" />
                                <span className="hidden sm:inline">Voir</span>
                              </button>
                              {epUrl && (
                                <a
                                  href={epUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Ouvrir ${episode.code} sur ${SOURCE_LABELS[group.source]}`}
                                  aria-label={`Ouvrir ${episode.code} sur ${SOURCE_LABELS[group.source]}`}
                                  className="p-1.5 rounded-md border border-[#2c2c38] bg-[#141418] text-[#9ca0b5] hover:text-[#e6e7ef] hover:border-[#3c3c4e] transition-colors"
                                >
                                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-[#272732] bg-[#121217] text-[11px] text-[#8e90a6]">
          <span>
            Chaque ligne affiche l&apos;épisode à la numérotation la plus basse. Cliquez pour voir
            les doublons suspectés suivants.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-[#2c2c38] bg-[#18181f] hover:bg-[#23232e] text-xs font-semibold text-[#e6e7ef] transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
