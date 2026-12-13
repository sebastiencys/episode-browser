import { useEffect, useState } from 'react';
import { Award, ChevronDown, ChevronRight, ExternalLink, Flag, Tv } from 'lucide-react';
import { STILL_IMG, tmdbEpisodeUrl, tmdbSeasonUrl } from '../services/tmdbApi';
import type { ClassifiedEpisode, FinaleKind } from '../types/tmdb';
import {
  episodeMatchesDate,
  formatFrenchDate,
  splitHighlightSegments,
} from '../utils/episodeSearch';
import { getFinaleLabel } from '../utils/finaleDetector';

interface EpisodeListProps {
  showId: number;
  groupedBySeason: Array<{ season: number; episodes: ClassifiedEpisode[] }>;
  query: string;
  forceExpandAll: boolean;
  seasonsCollapsedPreference: boolean;
  collapseEpoch: number;
  onResetFilters?: () => void;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = splitHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="bg-[#01b4e4]/30 text-[#f5f7ff] rounded-sm px-0.5 font-medium"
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

function FinaleTag({ kind }: { kind: FinaleKind }) {
  const label = getFinaleLabel(kind);

  if (kind === 'series_finale') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0">
        <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (kind === 'season_finale') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#01b4e4]/45 bg-[#01b4e4]/15 px-2 py-0.5 text-[11px] font-semibold text-[#66d9f7] whitespace-nowrap shrink-0">
        <Flag className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#90cea1]/40 bg-[#90cea1]/12 px-2 py-0.5 text-[11px] font-semibold text-[#90cea1] whitespace-nowrap shrink-0">
      <Flag className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function EpisodeStill({
  still,
  code,
  title,
  finaleKind,
}: {
  still: string;
  code: string;
  title: string;
  finaleKind: FinaleKind | null;
}) {
  const [failed, setFailed] = useState(false);

  if (!still || failed) {
    return (
      <div
        className={`w-[104px] h-[59px] rounded-md border flex flex-col items-center justify-center shrink-0 ${
          finaleKind === 'series_finale'
            ? 'bg-amber-500/[0.08] border-amber-400/35 text-amber-300/80'
            : finaleKind === 'season_finale'
              ? 'bg-[#01b4e4]/[0.06] border-[#01b4e4]/30 text-[#5cd4f4]/80'
              : 'bg-[#1b1b23] border-dashed border-[#2f2f3d] text-[#6d7088]'
        }`}
        aria-hidden="true"
      >
        <Tv className="w-4 h-4 mb-0.5" />
        <span className="font-mono text-[10px] tabular-nums">{code}</span>
      </div>
    );
  }

  return (
    <img
      src={STILL_IMG + still}
      alt={`Aperçu de ${code} - ${title}`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-[104px] h-[59px] object-cover rounded-md bg-[#1b1b23] border border-[#2c2c38] shrink-0"
    />
  );
}

function EpisodeRow({
  showId,
  ep,
  query,
}: {
  showId: number;
  ep: ClassifiedEpisode;
  query: string;
}) {
  const overviewMatches = Boolean(
    query && ep.overview && ep.overview.toLowerCase().includes(query.toLowerCase())
  );
  const titleMatches = Boolean(
    query && ep.title && ep.title.toLowerCase().includes(query.toLowerCase())
  );
  const dateMatches = Boolean(query && episodeMatchesDate(ep.air, query));

  const [showOverview, setShowOverview] = useState(overviewMatches);

  useEffect(() => {
    if (overviewMatches) {
      setShowOverview(true);
    }
  }, [overviewMatches]);

  const epTitle = ep.title || `Épisode ${ep.e}`;
  const formattedAir = formatFrenchDate(ep.air);

  const rowSurfaceClass =
    ep.finaleKind === 'series_finale'
      ? 'bg-amber-500/[0.06] border-amber-400/50 hover:bg-amber-500/[0.1]'
      : ep.finaleKind === 'season_finale'
        ? 'bg-[#01b4e4]/[0.05] border-[#01b4e4]/40 hover:bg-[#01b4e4]/[0.08]'
        : ep.finaleKind === 'mid_season_finale'
          ? 'bg-[#90cea1]/[0.04] border-[#90cea1]/35 hover:bg-[#90cea1]/[0.08]'
          : titleMatches || overviewMatches || dateMatches
            ? 'bg-[#1a1c26] border-[#01b4e4]/60'
            : 'bg-[#141418] border-[#272732] hover:bg-[#1a1a22] hover:border-[#343445]';

  return (
    <div
      id={`ep-${ep.code}`}
      data-finale-kind={ep.finaleKind || 'standard'}
      className={`rounded-lg border p-3 flex flex-col sm:flex-row sm:items-start gap-3 transition-colors ${rowSurfaceClass}`}
    >
      <div className="flex items-start gap-3 shrink-0">
        <span
          className={`font-mono text-xs font-medium tabular-nums pt-0.5 min-w-[54px] ${
            ep.finaleKind === 'series_finale'
              ? 'text-amber-300'
              : ep.finaleKind === 'season_finale'
                ? 'text-[#5cd4f4]'
                : 'text-[#8e90a6]'
          }`}
        >
          {ep.code}
        </span>

        <EpisodeStill
          still={ep.still}
          code={ep.code}
          title={epTitle}
          finaleKind={ep.finaleKind}
        />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h4 className="text-sm font-semibold text-[#f1f2f7] leading-snug">
              <HighlightedText text={epTitle} query={query} />
            </h4>
            {ep.finaleKind === 'series_finale' ? (
              <>
                <FinaleTag kind="season_finale" />
                <FinaleTag kind="series_finale" />
              </>
            ) : (
              ep.finaleKind && <FinaleTag kind={ep.finaleKind} />
            )}
          </div>

          <a
            href={tmdbEpisodeUrl(showId, ep.s, ep.e)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Voir ${ep.code} sur TMDB`}
            title={`Ouvrir ${ep.code} sur TMDB`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-[#6d7088] hover:text-[#01b4e4] hover:bg-[#1f222d] border border-transparent hover:border-[#2c3142] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01b4e4]/70 transition-colors whitespace-nowrap shrink-0"
          >
            <span>TMDB</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>

        <div className="text-xs text-[#8e90a6] mt-1 tabular-nums flex flex-wrap items-center gap-x-1.5">
          <span>
            {dateMatches ? (
              formattedAir.toLowerCase().includes(query.trim().toLowerCase()) ? (
                <HighlightedText text={formattedAir} query={query} />
              ) : (
                <mark className="bg-[#01b4e4]/30 text-[#f5f7ff] rounded-sm px-1 font-medium">
                  {formattedAir}
                </mark>
              )
            ) : (
              formattedAir
            )}
          </span>
          {ep.rating > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                ★ {ep.rating.toFixed(1)} ({ep.votes})
              </span>
            </>
          )}
        </div>

        {ep.overview && (
          <div className="mt-1.5">
            <button
              type="button"
              onClick={() => setShowOverview(prev => !prev)}
              aria-expanded={showOverview}
              className="text-xs font-medium text-[#8e90a6] hover:text-[#e6e7ef] transition-colors cursor-pointer"
            >
              {showOverview ? 'Masquer le résumé ▴' : 'Résumé ▾'}
            </button>
            {showOverview && (
              <p className="text-xs text-[#a9abc0] mt-1.5 leading-relaxed">
                <HighlightedText text={ep.overview} query={query} />
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function EpisodeList({
  showId,
  groupedBySeason,
  query,
  forceExpandAll,
  seasonsCollapsedPreference,
  collapseEpoch,
  onResetFilters,
}: EpisodeListProps) {
  const [manualExpanded, setManualExpanded] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setManualExpanded({});
  }, [collapseEpoch, seasonsCollapsedPreference]);

  if (!groupedBySeason.length) {
    return (
      <div className="py-12 px-4 text-center bg-[#141418] border border-[#272732] rounded-xl space-y-3">
        <p className="text-sm text-[#8e90a6]">
          Aucun épisode ne correspond aux filtres actifs.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="text-xs font-semibold text-[#01b4e4] hover:text-[#4dd0f5] transition-colors cursor-pointer"
          >
            Réinitialiser les filtres
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groupedBySeason.map(({ season, episodes }) => {
        const defaultExpanded = forceExpandAll || !seasonsCollapsedPreference;
        const isExpanded =
          season in manualExpanded ? manualExpanded[season] : defaultExpanded;

        return (
          <section key={season} className="space-y-2" aria-label={`Saison ${season}`}>
            <div className="flex items-center rounded-lg bg-[#141418] border border-[#272732] overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  setManualExpanded(prev => ({ ...prev, [season]: !isExpanded }))
                }
                aria-expanded={isExpanded}
                className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2.5 text-left hover:bg-[#191920] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#01b4e4]/70 transition-colors cursor-pointer"
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4 text-[#90cea1] shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[#8e90a6] shrink-0" aria-hidden="true" />
                )}
                <span className="font-display text-sm font-semibold text-[#90cea1] uppercase tracking-wider truncate">
                  Saison {season}
                </span>
                <span className="text-xs text-[#8e90a6] tabular-nums whitespace-nowrap">
                  ({episodes.length} épisode{episodes.length > 1 ? 's' : ''})
                </span>
              </button>

              <div className="w-px h-5 bg-[#272732] shrink-0" aria-hidden="true" />

              <a
                href={tmdbSeasonUrl(showId, season)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Voir la saison ${season} sur TMDB`}
                title={`Ouvrir la saison ${season} sur TMDB`}
                className="inline-flex items-center gap-1 px-3 py-2.5 text-[11px] font-medium text-[#6d7088] hover:text-[#01b4e4] hover:bg-[#191920] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#01b4e4]/70 transition-colors whitespace-nowrap shrink-0"
              >
                <span>TMDB</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>

            {isExpanded && (
              <div className="space-y-2 pl-0 sm:pl-2">
                {episodes.map(ep => (
                  <EpisodeRow
                    key={ep.code}
                    showId={showId}
                    ep={ep}
                    query={query}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
