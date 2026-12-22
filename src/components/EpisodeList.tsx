import { useEffect, useState } from 'react';
import { Award, ChevronDown, ChevronRight, ExternalLink, Flag, Tv } from 'lucide-react';
import {
  STILL_IMG,
  imdbSeasonUrl,
  tmdbEpisodeUrl,
  tmdbSeasonUrl,
  tvdbSeriesUrl,
} from '../services/tmdbApi';
import type {
  ClassifiedEpisode,
  EpisodeSource,
  FinaleKind,
  TitleLanguage,
} from '../types/tmdb';
import {
  episodeMatchesDate,
  formatDisplaySecondaryTitle,
  formatFrenchDate,
  splitHighlightSegments,
  textMatchesSearch,
} from '../utils/episodeSearch';
import { getFinaleLabel } from '../utils/finaleDetector';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  getBaseLanguageCode,
  getLanguageMeta,
} from '../utils/localeLanguages';

interface EpisodeListProps {
  showId: number;
  activeSource: EpisodeSource;
  tvdbId?: number | null;
  imdbId?: string | null;
  providerPrimaryLanguage?: TitleLanguage;
  groupedBySeason: Array<{ season: number; episodes: ClassifiedEpisode[] }>;
  query: string;
  forceExpandAll: boolean;
  seasonsCollapsedPreference: boolean;
  collapseEpoch: number;
  overviewsExpandedPreference?: boolean;
  overviewsEpoch?: number;
  isLoadingSource?: boolean;
  sourceError?: string;
  onOpenSourceSettings?: () => void;
  onFallbackToTmdb?: () => void;
  onResetFilters?: () => void;
}

function getSourceLabel(source: EpisodeSource): string {
  if (source === 'tvdb') return 'TVDB';
  if (source === 'imdb') return 'IMDb';
  return 'TMDB';
}

function getSeasonLink(
  source: EpisodeSource,
  showId: number,
  season: number,
  tvdbId?: number | null,
  imdbId?: string | null
): { url: string; label: string } {
  if (source === 'tvdb' && tvdbId) {
    return { url: tvdbSeriesUrl(tvdbId), label: 'TVDB' };
  }
  if (source === 'imdb' && imdbId) {
    return { url: imdbSeasonUrl(imdbId, season), label: 'IMDb' };
  }
  return { url: tmdbSeasonUrl(showId, season), label: 'TMDB' };
}

function getEpisodeLink(
  source: EpisodeSource,
  showId: number,
  ep: ClassifiedEpisode,
  tvdbId?: number | null,
  imdbId?: string | null
): { url: string; label: string } {
  if (source === 'tvdb') {
    return {
      url: ep.externalUrl || (tvdbId ? tvdbSeriesUrl(tvdbId) : tmdbEpisodeUrl(showId, ep.s, ep.e)),
      label: 'TVDB',
    };
  }
  if (source === 'imdb') {
    return {
      url:
        ep.externalUrl ||
        (imdbId ? imdbSeasonUrl(imdbId, ep.s) : tmdbEpisodeUrl(showId, ep.s, ep.e)),
      label: 'IMDb',
    };
  }
  return { url: tmdbEpisodeUrl(showId, ep.s, ep.e), label: 'TMDB' };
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

  const imgSrc =
    still && (still.startsWith('https://') || still.startsWith('http://'))
      ? still
      : still
        ? STILL_IMG + still
        : '';

  if (!imgSrc || failed) {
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
      src={imgSrc}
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
  activeSource,
  tvdbId,
  imdbId,
  providerPrimaryLanguage,
  ep,
  query,
  overviewsExpandedPreference = false,
  overviewsEpoch = 0,
}: {
  showId: number;
  activeSource: EpisodeSource;
  tvdbId?: number | null;
  imdbId?: string | null;
  providerPrimaryLanguage: TitleLanguage;
  ep: ClassifiedEpisode;
  query: string;
  overviewsExpandedPreference?: boolean;
  overviewsEpoch?: number;
}) {
  const epTitle = ep.title || `Épisode ${ep.e}`;
  const secondarySubtitle = formatDisplaySecondaryTitle(
    epTitle,
    ep.secondaryTitle,
    ep.language,
    ep.secondaryLanguage
  );
  const overviewMatches = Boolean(query && textMatchesSearch(ep.overview, query));
  const titleMatches = Boolean(
    query &&
      (textMatchesSearch(ep.title, query) || textMatchesSearch(secondarySubtitle, query))
  );
  const dateMatches = Boolean(query && episodeMatchesDate(ep.air, query));

  const [showOverview, setShowOverview] = useState(overviewsExpandedPreference || overviewMatches);

  useEffect(() => {
    setShowOverview(overviewsExpandedPreference || overviewMatches);
  }, [overviewsEpoch, overviewsExpandedPreference]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (overviewMatches) {
      setShowOverview(true);
    }
  }, [overviewMatches]);

  const formattedAir = formatFrenchDate(ep.air);
  const epLink = getEpisodeLink(activeSource, showId, ep, tvdbId, imdbId);
  const hasFallbackLanguage = Boolean(
    ep.language &&
      getBaseLanguageCode(ep.language) !== getBaseLanguageCode(providerPrimaryLanguage)
  );
  const fallbackMeta = hasFallbackLanguage ? getLanguageMeta(ep.language) : null;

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
              {secondarySubtitle && (
                <span className="text-[#9ca0b5] font-normal">
                  {' '}
                  (<HighlightedText text={secondarySubtitle} query={query} />)
                </span>
              )}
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

          <div className="inline-flex items-center gap-1.5 shrink-0">
            {fallbackMeta && (
              <span
                title={`Titre de repli (${fallbackMeta.label})`}
                className="inline-flex items-center gap-1 rounded border border-[#2c2c38] bg-[#18181f] px-1.5 py-0.5 text-[10px] font-medium text-[#9ca0b5] whitespace-nowrap"
              >
                <span aria-hidden="true">{fallbackMeta.flag}</span>
                <span>{fallbackMeta.shortCode}</span>
              </span>
            )}
            <a
              href={epLink.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Voir ${ep.code} sur ${epLink.label}`}
              title={`Ouvrir ${ep.code} sur ${epLink.label}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-[#6d7088] hover:text-[#01b4e4] hover:bg-[#1f222d] border border-transparent hover:border-[#2c3142] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01b4e4]/70 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{epLink.label}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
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
                ★ {ep.rating.toFixed(1)}
                {ep.votes > 0 ? ` (${ep.votes})` : ''}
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
  activeSource,
  tvdbId,
  imdbId,
  providerPrimaryLanguage = DEFAULT_PRIMARY_LANGUAGE,
  groupedBySeason,
  query,
  forceExpandAll,
  seasonsCollapsedPreference,
  collapseEpoch,
  overviewsExpandedPreference = false,
  overviewsEpoch = 0,
  isLoadingSource = false,
  sourceError = '',
  onOpenSourceSettings,
  onFallbackToTmdb,
  onResetFilters,
}: EpisodeListProps) {
  const [manualExpanded, setManualExpanded] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setManualExpanded({});
  }, [collapseEpoch, seasonsCollapsedPreference, activeSource]);

  if (isLoadingSource) {
    return (
      <div
        className="py-14 px-4 text-center bg-[#141418] border border-[#272732] rounded-xl space-y-2"
        role="status"
      >
        <div className="inline-block w-6 h-6 border-2 border-[#2c2c38] border-t-[#01b4e4] rounded-full animate-spin" />
        <p className="text-sm text-[#8e90a6]">
          Chargement des épisodes via {getSourceLabel(activeSource)}...
        </p>
      </div>
    );
  }

  if (sourceError) {
    const directExternalUrl =
      activeSource === 'tvdb' && tvdbId
        ? tvdbSeriesUrl(tvdbId)
        : activeSource === 'imdb' && imdbId
          ? `https://www.imdb.com/title/${encodeURIComponent(imdbId)}/episodes/`
          : '';

    return (
      <div
        role="alert"
        className="py-10 px-5 text-center bg-[#141418] border border-[#2f2b38] rounded-xl space-y-4"
      >
        <p className="text-sm text-amber-200 max-w-xl mx-auto leading-relaxed">
          {sourceError}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {onOpenSourceSettings && (
            <button
              type="button"
              onClick={onOpenSourceSettings}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#01b4e4]/20 hover:bg-[#01b4e4]/30 border border-[#01b4e4]/55 text-[#66d9f7] transition-colors cursor-pointer"
            >
              Ouvrir les paramètres
            </button>
          )}
          {directExternalUrl && (
            <a
              href={directExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1d1d26] hover:bg-[#272734] border border-[#323242] text-[#e6e7ef] transition-colors"
            >
              <span>Ouvrir sur {getSourceLabel(activeSource)}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
          {onFallbackToTmdb && (
            <button
              type="button"
              onClick={onFallbackToTmdb}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#18181f] hover:bg-[#22222c] border border-[#2c2c38] text-[#a9abc0] hover:text-[#e6e7ef] transition-colors cursor-pointer"
            >
              Revenir à TMDB
            </button>
          )}
        </div>
      </div>
    );
  }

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
        const defaultExpanded =
          season === 0 ? forceExpandAll : forceExpandAll || !seasonsCollapsedPreference;
        const isExpanded =
          season in manualExpanded ? manualExpanded[season] : defaultExpanded;
        const seasonLink = getSeasonLink(activeSource, showId, season, tvdbId, imdbId);
        const seasonLabel = season === 0 ? 'Saison 0 (Spéciaux)' : `Saison ${season}`;

        return (
          <section
            key={season}
            data-season-section={season}
            className="space-y-2 scroll-mt-4 md:scroll-mt-[var(--sticky-header-offset,220px)]"
            aria-label={seasonLabel}
          >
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
                  {seasonLabel}
                </span>
                <span className="text-xs text-[#8e90a6] tabular-nums whitespace-nowrap">
                  ({episodes.length} épisode{episodes.length > 1 ? 's' : ''})
                </span>
              </button>

              <div className="w-px h-5 bg-[#272732] shrink-0" aria-hidden="true" />

              <a
                href={seasonLink.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Voir ${seasonLabel} sur ${seasonLink.label}`}
                title={`Ouvrir ${seasonLabel} sur ${seasonLink.label}`}
                className="inline-flex items-center gap-1 px-3 py-2.5 text-[11px] font-medium text-[#6d7088] hover:text-[#01b4e4] hover:bg-[#191920] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#01b4e4]/70 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{seasonLink.label}</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>

            {isExpanded && (
              <div className="space-y-2 pl-0 sm:pl-2">
                {episodes.map(ep => (
                  <EpisodeRow
                    key={`${ep.code}-${ep.episodeId ?? ep.e}`}
                    showId={showId}
                    activeSource={activeSource}
                    tvdbId={tvdbId}
                    imdbId={imdbId}
                    providerPrimaryLanguage={providerPrimaryLanguage}
                    ep={ep}
                    query={query}
                    overviewsExpandedPreference={overviewsExpandedPreference}
                    overviewsEpoch={overviewsEpoch}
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
