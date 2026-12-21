import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Flag,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  imdbSeasonUrl,
  tmdbEpisodeUrl,
  tmdbSeasonUrl,
  tvdbSeriesUrl,
} from '../services/tmdbApi';
import type {
  ClassifiedEpisode,
  EpisodeSource,
  EpisodeSyncMode,
  FinaleKind,
  TitleLanguage,
  TvdbSeasonType,
} from '../types/tmdb';
import {
  episodeMatchesDate,
  formatDisplaySecondaryTitle,
  formatFrenchDate,
  splitHighlightSegments,
} from '../utils/episodeSearch';
import type {
  AlignedEpisodeRow,
  AlignedSeasonGroup,
  EpisodeMatchInfo,
} from '../utils/episodeSync';
import { getFinaleLabel } from '../utils/finaleDetector';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  formatProviderLanguageBadge,
  getBaseLanguageCode,
  getLanguageMeta,
} from '../utils/localeLanguages';

interface EpisodeComparisonListProps {
  showId: number;
  selectedSources: EpisodeSource[];
  tvdbId?: number | null;
  imdbId?: string | null;
  tvdbSeasonType: TvdbSeasonType;
  syncMode: EpisodeSyncMode;
  groupedBySeason: AlignedSeasonGroup[];
  episodesCountBySource: Partial<Record<EpisodeSource, number>>;
  sourceLanguages: Partial<Record<EpisodeSource, TitleLanguage>>;
  sourceSecondaryLanguages: Partial<Record<EpisodeSource, TitleLanguage>>;
  sourceLoading: Partial<Record<EpisodeSource, boolean>>;
  sourceErrors: Partial<Record<EpisodeSource, string>>;
  query: string;
  forceExpandAll: boolean;
  seasonsCollapsedPreference: boolean;
  collapseEpoch: number;
  onRemoveSource: (source: EpisodeSource) => void;
  onRetrySource: (source: EpisodeSource) => void;
  onOpenSourceSettings: () => void;
  onResetFilters: () => void;
}

const TVDB_SHORT_ORDER: Record<TvdbSeasonType, string> = {
  default: 'Officiel',
  official: 'Diffusion',
  dvd: 'DVD',
  absolute: 'Absolu',
};

function getSourceTitle(source: EpisodeSource, tvdbSeasonType: TvdbSeasonType): string {
  if (source === 'tvdb') return `TVDB (${TVDB_SHORT_ORDER[tvdbSeasonType]})`;
  if (source === 'imdb') return 'IMDb (OMDb)';
  return 'TMDB';
}

function getSourceShortLabel(source: EpisodeSource): string {
  if (source === 'tvdb') return 'TVDB';
  if (source === 'imdb') return 'IMDb';
  return 'TMDB';
}

function getSourceAccentClasses(source: EpisodeSource): {
  headerBorder: string;
  titleText: string;
  badgeBorder: string;
} {
  if (source === 'tvdb') {
    return {
      headerBorder: 'border-t-[#90cea1]',
      titleText: 'text-[#90cea1]',
      badgeBorder: 'border-[#90cea1]/35',
    };
  }
  if (source === 'imdb') {
    return {
      headerBorder: 'border-t-amber-400',
      titleText: 'text-amber-300',
      badgeBorder: 'border-amber-400/35',
    };
  }
  return {
    headerBorder: 'border-t-[#01b4e4]',
    titleText: 'text-[#66d9f7]',
    badgeBorder: 'border-[#01b4e4]/35',
  };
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

function CompactFinaleTag({ kind }: { kind: FinaleKind }) {
  const label = getFinaleLabel(kind);

  if (kind === 'series_finale') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 whitespace-nowrap shrink-0">
        <Award className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (kind === 'season_finale') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#01b4e4]/45 bg-[#01b4e4]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#66d9f7] whitespace-nowrap shrink-0">
        <Flag className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded border border-[#90cea1]/40 bg-[#90cea1]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#90cea1] whitespace-nowrap shrink-0">
      <Flag className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function formatMatchBadge(info: EpisodeMatchInfo): { label: string; tooltip: string; toneClass: string } {
  const scorePct = Math.round(info.score * 100);
  if (info.method === 'exact') {
    return {
      label: 'Exact',
      tooltip: 'Correspondance exacte du titre normalisé',
      toneClass: 'border-[#90cea1]/35 bg-[#19221c] text-[#90cea1]',
    };
  }
  const parts = [`titre ${Math.round(info.titleSim * 100)} %`];
  if (info.dateBonus > 0) parts.push(`date +${Math.round(info.dateBonus * 100)} %`);
  if (info.numberBonus > 0) parts.push(`num +${Math.round(info.numberBonus * 100)} %`);
  if (info.method === 'fallback') {
    return {
      label: `2× · ${scorePct} %`,
      tooltip: `Rattrapage 2× · Score ${scorePct} % (${parts.join(' + ')})`,
      toneClass: 'border-amber-400/35 bg-amber-500/10 text-amber-300',
    };
  }
  return {
    label: `${scorePct} %`,
    tooltip: `Score ${scorePct} % (${parts.join(' + ')})`,
    toneClass: 'border-[#01b4e4]/35 bg-[#142029] text-[#66d9f7]',
  };
}

function ComparisonCell({
  source,
  showId,
  tvdbId,
  imdbId,
  providerPrimaryLanguage,
  ep,
  query,
  syncMode,
  isSourceLoading,
  sourceError,
  rowDiffs,
  matchInfo,
}: {
  source: EpisodeSource;
  showId: number;
  tvdbId?: number | null;
  imdbId?: string | null;
  providerPrimaryLanguage: TitleLanguage;
  ep: ClassifiedEpisode | null;
  query: string;
  syncMode: EpisodeSyncMode;
  isSourceLoading: boolean;
  sourceError: string;
  rowDiffs: AlignedEpisodeRow['diffs'];
  matchInfo?: EpisodeMatchInfo;
}) {
  const sourceLabel = getSourceShortLabel(source);
  const accent = getSourceAccentClasses(source);

  const overviewMatches = Boolean(
    ep && query && ep.overview && ep.overview.toLowerCase().includes(query.toLowerCase())
  );
  const [showOverview, setShowOverview] = useState(overviewMatches);

  useEffect(() => {
    if (overviewMatches) {
      setShowOverview(true);
    }
  }, [overviewMatches]);

  if (!ep) {
    return (
      <div
        className="rounded-lg border border-dashed border-[#272732] bg-[#111115] px-3 py-3 flex flex-col justify-center min-h-[76px]"
        data-source={source}
        data-empty="true"
      >
        <span className={`lg:hidden text-[11px] font-semibold mb-1 ${accent.titleText}`}>
          {sourceLabel}
        </span>
        <span className="text-xs text-[#6c6e84]">
          {isSourceLoading
            ? `Chargement ${sourceLabel}...`
            : sourceError
              ? `${sourceLabel} indisponible`
              : syncMode === 'name'
                ? `Aucun titre équivalent sur ${sourceLabel}`
                : syncMode === 'date'
                  ? `Aucune diffusion correspondante sur ${sourceLabel}`
                  : `Absent sur ${sourceLabel}`}
        </span>
      </div>
    );
  }

  const epTitle = ep.title || `Épisode ${ep.e}`;
  const secondarySubtitle = formatDisplaySecondaryTitle(
    epTitle,
    ep.secondaryTitle,
    ep.language,
    ep.secondaryLanguage
  );
  const formattedAir = formatFrenchDate(ep.air);
  const epLink = getEpisodeLink(source, showId, ep, tvdbId, imdbId);
  const dateMatches = Boolean(query && episodeMatchesDate(ep.air, query));
  const hasFallbackLanguage = Boolean(
    ep.language &&
      getBaseLanguageCode(ep.language) !== getBaseLanguageCode(providerPrimaryLanguage)
  );
  const fallbackMeta = hasFallbackLanguage ? getLanguageMeta(ep.language) : null;

  const cardSurface =
    ep.finaleKind === 'series_finale'
      ? 'bg-amber-500/[0.06] border-amber-400/45'
      : ep.finaleKind === 'season_finale'
        ? 'bg-[#01b4e4]/[0.05] border-[#01b4e4]/35'
        : ep.finaleKind === 'mid_season_finale'
          ? 'bg-[#90cea1]/[0.04] border-[#90cea1]/30'
          : rowDiffs.hasAnyDiff
            ? 'bg-[#171821] border-[#313347]'
            : 'bg-[#141418] border-[#272732]';

  return (
    <div
      className={`rounded-lg border px-3 py-2.5 flex flex-col gap-1.5 transition-colors ${cardSurface}`}
      data-source={source}
      data-episode-code={ep.code}
    >
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className={`lg:hidden text-[11px] font-semibold mr-0.5 ${accent.titleText}`}>
              {sourceLabel}
            </span>
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                rowDiffs.hasNumberMismatch
                  ? 'text-amber-300'
                  : ep.finaleKind === 'series_finale'
                    ? 'text-amber-300'
                    : ep.finaleKind === 'season_finale'
                      ? 'text-[#5cd4f4]'
                      : 'text-[#9ca0b5]'
              }`}
            >
              {ep.code}
            </span>

            {ep.finaleKind === 'series_finale' ? (
              <>
                <CompactFinaleTag kind="season_finale" />
                <CompactFinaleTag kind="series_finale" />
              </>
            ) : (
              ep.finaleKind && <CompactFinaleTag kind={ep.finaleKind} />
            )}

            {syncMode === 'name' && matchInfo && (() => {
              const badge = formatMatchBadge(matchInfo);
              return (
                <span
                  title={badge.tooltip}
                  className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap shrink-0 tabular-nums ${badge.toneClass}`}
                >
                  {badge.label}
                </span>
              );
            })()}
          </div>

          <div className="inline-flex items-center gap-1 shrink-0">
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
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-[#6d7088] hover:text-[#01b4e4] hover:bg-[#1f222d] transition-colors whitespace-nowrap shrink-0"
            >
              <span>{epLink.label}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        <h4 className="text-sm font-semibold text-[#f1f2f7] leading-snug break-words">
          <HighlightedText text={epTitle} query={query} />
          {secondarySubtitle && (
            <span className="text-[#9ca0b5] font-normal">
              {' '}
              (<HighlightedText text={secondarySubtitle} query={query} />)
            </span>
          )}
        </h4>
      </div>

      <div className="space-y-1">
        <div className="text-xs text-[#8e90a6] tabular-nums flex flex-wrap items-center gap-x-1.5">
          <span className={rowDiffs.hasDateMismatch ? 'text-amber-200/90' : undefined}>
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
          <div>
            <button
              type="button"
              onClick={() => setShowOverview(prev => !prev)}
              aria-expanded={showOverview}
              className="text-[11px] font-medium text-[#7e819a] hover:text-[#e6e7ef] transition-colors cursor-pointer"
            >
              {showOverview ? 'Masquer le résumé ▴' : 'Résumé ▾'}
            </button>
            {showOverview && (
              <p className="text-xs text-[#a9abc0] mt-1 leading-relaxed">
                <HighlightedText text={ep.overview} query={query} />
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function buildDiffSummary(diffs: AlignedEpisodeRow['diffs']): string[] {
  const notes: string[] = [];
  if (diffs.hasMissing) notes.push('Absent sur une source');
  if (diffs.hasNumberMismatch) notes.push('Numérotation différente');
  if (diffs.hasDateMismatch) notes.push('Date différente');
  if (diffs.hasFinaleMismatch) notes.push('Statut final différent');
  return notes;
}

export function EpisodeComparisonList({
  showId,
  selectedSources,
  tvdbId,
  imdbId,
  tvdbSeasonType,
  syncMode,
  groupedBySeason,
  episodesCountBySource,
  sourceLanguages,
  sourceSecondaryLanguages,
  sourceLoading,
  sourceErrors,
  query,
  forceExpandAll,
  seasonsCollapsedPreference,
  collapseEpoch,
  onRemoveSource,
  onRetrySource,
  onOpenSourceSettings,
  onResetFilters,
}: EpisodeComparisonListProps) {
  const [manualExpanded, setManualExpanded] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setManualExpanded({});
  }, [collapseEpoch, seasonsCollapsedPreference]);

  const gridColsClass =
    selectedSources.length >= 3 ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1 lg:grid-cols-2';

  return (
    <div className="space-y-4" data-testid="comparison-grid">
      {/* Column headers & per-provider status */}
      <div className={`grid ${gridColsClass} gap-2.5`}>
        {selectedSources.map(source => {
          const accent = getSourceAccentClasses(source);
          const isLoading = Boolean(sourceLoading[source]);
          const err = sourceErrors[source] || '';
          const count = episodesCountBySource[source] ?? 0;
          const primaryLang =
            sourceLanguages[source] || (source === 'imdb' ? 'en-US' : DEFAULT_PRIMARY_LANGUAGE);
          const secondaryLang = source === 'imdb' ? undefined : sourceSecondaryLanguages[source];
          const langTag = formatProviderLanguageBadge(primaryLang, secondaryLang).fullText;
          const title = getSourceTitle(source, tvdbSeasonType);
          const directUrl =
            source === 'tvdb' && tvdbId
              ? tvdbSeriesUrl(tvdbId)
              : source === 'imdb' && imdbId
                ? `https://www.imdb.com/title/${encodeURIComponent(imdbId)}/episodes/`
                : '';

          return (
            <div
              key={source}
              className={`bg-[#141418] border border-[#272732] border-t-2 ${accent.headerBorder} rounded-lg p-3 space-y-2.5`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2 min-w-0">
                  <h3 className={`text-sm font-bold whitespace-nowrap ${accent.titleText}`}>
                    {title}
                  </h3>
                  <span className="text-xs text-[#8e90a6] tabular-nums truncate">
                    {isLoading
                      ? 'Chargement...'
                      : err
                        ? 'Indisponible'
                        : `${count} épisode${count > 1 ? 's' : ''} · ${langTag}`}
                  </span>
                </div>

                {selectedSources.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveSource(source)}
                    aria-label={`Retirer ${getSourceShortLabel(source)} de la comparaison`}
                    title={`Retirer ${getSourceShortLabel(source)}`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-[#8e90a6] hover:text-[#e6e7ef] hover:bg-[#22222c] transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Retirer</span>
                  </button>
                )}
              </div>

              {isLoading && (
                <div className="flex items-center gap-2 text-xs text-[#8e90a6] py-1" role="status">
                  <div className="w-3.5 h-3.5 border-2 border-[#2c2c38] border-t-[#01b4e4] rounded-full animate-spin shrink-0" />
                  <span>Récupération des épisodes...</span>
                </div>
              )}

              {err && !isLoading && (
                <div
                  role="alert"
                  className="rounded-md bg-amber-500/[0.07] border border-amber-400/30 p-2.5 space-y-2"
                >
                  <p className="text-xs text-amber-200 leading-relaxed break-words">{err}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onOpenSourceSettings}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[#01b4e4]/20 hover:bg-[#01b4e4]/30 border border-[#01b4e4]/50 text-[#66d9f7] transition-colors cursor-pointer"
                    >
                      Paramètres
                    </button>
                    <button
                      type="button"
                      onClick={() => onRetrySource(source)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-[#1d1d26] hover:bg-[#272734] border border-[#323242] text-[#e6e7ef] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      <span>Réessayer</span>
                    </button>
                    {directUrl && (
                      <a
                        href={directUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-[#18181f] hover:bg-[#22222c] border border-[#2c2c38] text-[#a9abc0] hover:text-[#e6e7ef] transition-colors"
                      >
                        <span>Voir en ligne</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!groupedBySeason.length ? (
        <div className="py-12 px-4 text-center bg-[#141418] border border-[#272732] rounded-xl space-y-3">
          <p className="text-sm text-[#8e90a6]">
            Aucun épisode ne correspond aux filtres actifs.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="text-xs font-semibold text-[#01b4e4] hover:text-[#4dd0f5] transition-colors cursor-pointer"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedBySeason.map(({ season, rows }) => {
            const defaultExpanded = forceExpandAll || !seasonsCollapsedPreference;
            const isExpanded =
              season in manualExpanded ? manualExpanded[season] : defaultExpanded;
            const diffCount = rows.filter(r => r.diffs.hasAnyDiff).length;
            const seasonLabel = season === 0 ? 'Saison 0 (Spéciaux)' : `Saison ${season}`;

            return (
              <section key={season} className="space-y-2" aria-label={seasonLabel}>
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
                      ({rows.length} ligne{rows.length > 1 ? 's' : ''}
                      {diffCount > 0 ? ` · ${diffCount} écart${diffCount > 1 ? 's' : ''}` : ''})
                    </span>
                  </button>

                  <div className="hidden sm:flex items-center shrink-0">
                    {selectedSources.map(source => {
                      const sLink = getSeasonLink(source, showId, season, tvdbId, imdbId);
                      return (
                        <div key={source} className="flex items-center">
                          <div className="w-px h-5 bg-[#272732] shrink-0" aria-hidden="true" />
                          <a
                            href={sLink.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Voir ${seasonLabel} sur ${sLink.label}`}
                            title={`Ouvrir ${seasonLabel} sur ${sLink.label}`}
                            className="inline-flex items-center gap-1 px-2.5 py-2.5 text-[11px] font-medium text-[#6d7088] hover:text-[#01b4e4] hover:bg-[#191920] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#01b4e4]/70 transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>{sLink.label}</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {isExpanded && (
                  <div className="space-y-3">
                    {rows.map(row => {
                      const diffNotes = buildDiffSummary(row.diffs);
                      return (
                        <div key={row.key} className="space-y-1">
                          {diffNotes.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-amber-300/85 font-medium">
                              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{diffNotes.join(' · ')}</span>
                            </div>
                          )}

                          <div className={`grid ${gridColsClass} gap-2.5 items-stretch`}>
                            {selectedSources.map(source => (
                              <ComparisonCell
                                key={`${row.key}-${source}`}
                                source={source}
                                showId={showId}
                                tvdbId={tvdbId}
                                imdbId={imdbId}
                                providerPrimaryLanguage={
                                  sourceLanguages[source] ||
                                  (source === 'imdb' ? 'en-US' : DEFAULT_PRIMARY_LANGUAGE)
                                }
                                ep={row.cells[source] ?? null}
                                query={query}
                                syncMode={syncMode}
                                isSourceLoading={Boolean(sourceLoading[source])}
                                sourceError={sourceErrors[source] || ''}
                                rowDiffs={row.diffs}
                                matchInfo={row.matchInfoBySource?.[source]}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
