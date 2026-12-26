import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Flag,
  Link2,
  RefreshCw,
  RotateCcw,
  Unlink,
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
  computeDateDeltaDays,
  computeTitleDiffSegments,
  formatDateDeltaLabel,
  resolveBestReferenceTitle,
} from '../utils/episodeDiffDisplay';
import {
  episodeMatchesDate,
  formatDisplaySecondaryTitle,
  formatFrenchDate,
  splitHighlightSegments,
  textMatchesSearch,
} from '../utils/episodeSearch';
import { DUPLICATE_REASON_LABELS } from '../utils/duplicateEpisodes';
import type {
  AlignedEpisodeRow,
  AlignedSeasonGroup,
  AttachedDuplicateEpisode,
  EpisodeMatchInfo,
} from '../utils/episodeSync';
import { getFinaleLabel } from '../utils/finaleDetector';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  formatProviderLanguageBadge,
  getBaseLanguageCode,
  getLanguageMeta,
} from '../utils/localeLanguages';
import { episodeStableKey } from '../utils/manualPairings';

export interface PendingManualLink {
  source: EpisodeSource;
  epKey: string;
  label: string;
}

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
  forceExpandSpecials: boolean;
  seasonsCollapsedPreference: boolean;
  manualExpanded: Record<number, boolean>;
  onToggleSeason: (season: number) => void;
  onExpandSeason: (season: number) => void;
  overviewsExpandedPreference?: boolean;
  overviewsEpoch?: number;
  activeDiffRowKey?: string | null;
  activeDiffIndex?: number;
  diffNavCount?: number;
  diffNavEpoch?: number;
  onNavigateDiff?: (direction: 'prev' | 'next') => void;
  pendingLink: PendingManualLink | null;
  hasManualPairings: boolean;
  onStartLink: (link: PendingManualLink) => void;
  onCompleteLink: (target: { source: EpisodeSource; epKey: string }) => void;
  onCancelLink: () => void;
  onDetachCell: (row: AlignedEpisodeRow, source: EpisodeSource, ep: ClassifiedEpisode) => void;
  onRestoreDetached: (source: EpisodeSource, ep: ClassifiedEpisode) => void;
  onResetManualPairings: () => void;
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
  if (source === 'imdb') return 'OMDb (IMDb)';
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
  if (info.method === 'manual') {
    return {
      label: 'Manuel',
      tooltip: 'Appairage forcé manuellement (mémorisé localement)',
      toneClass: 'border-[#01b4e4]/50 bg-[#01b4e4]/15 text-[#66d9f7]',
    };
  }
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

function TitleWithDiffHighlight({
  title,
  query,
  referenceTitle,
  showDiff,
}: {
  title: string;
  query: string;
  referenceTitle?: string | null;
  showDiff: boolean;
}) {
  if (query.trim()) {
    return <HighlightedText text={title} query={query} />;
  }
  if (!showDiff || !referenceTitle) {
    return <>{title}</>;
  }
  const segments = computeTitleDiffSegments(title, referenceTitle);
  const hasAnySame = segments.some(s => !s.diff && /\S/.test(s.text));
  const hasAnyDiff = segments.some(s => s.diff);
  if (!hasAnyDiff || !hasAnySame) {
    // If titles are completely different (e.g. FR vs EN), avoid underlining every single word
    return <>{title}</>;
  }
  return (
    <>
      {segments.map((seg, idx) =>
        seg.diff ? (
          <span
            key={idx}
            className="text-amber-100 underline decoration-amber-400/70 decoration-dotted underline-offset-4"
            title="Terme différent de la source de référence"
          >
            {seg.text}
          </span>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </>
  );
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
  row,
  matchInfo,
  referenceAir,
  referenceTitle,
  isReferenceSource,
  presentSourcesCount,
  overviewsExpandedPreference,
  overviewsEpoch,
  pendingLink,
  onStartLink,
  onCompleteLink,
  onDetachCell,
  onRestoreDetached,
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
  row: AlignedEpisodeRow;
  matchInfo?: EpisodeMatchInfo;
  referenceAir?: string | null;
  referenceTitle?: string | null;
  isReferenceSource: boolean;
  presentSourcesCount: number;
  overviewsExpandedPreference: boolean;
  overviewsEpoch: number;
  pendingLink: PendingManualLink | null;
  onStartLink: (link: PendingManualLink) => void;
  onCompleteLink: (target: { source: EpisodeSource; epKey: string }) => void;
  onDetachCell: (row: AlignedEpisodeRow, source: EpisodeSource, ep: ClassifiedEpisode) => void;
  onRestoreDetached: (source: EpisodeSource, ep: ClassifiedEpisode) => void;
}) {
  const rowDiffs = row.diffs;
  const sourceLabel = getSourceShortLabel(source);
  const accent = getSourceAccentClasses(source);

  const overviewMatches = Boolean(ep && query && textMatchesSearch(ep.overview, query));
  const [showOverview, setShowOverview] = useState(overviewsExpandedPreference || overviewMatches);

  useEffect(() => {
    setShowOverview(overviewsExpandedPreference || overviewMatches);
  }, [overviewsEpoch, overviewsExpandedPreference]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const epKey = episodeStableKey(ep);
  const secondarySubtitle = formatDisplaySecondaryTitle(
    epTitle,
    ep.secondaryTitle,
    ep.language,
    ep.secondaryLanguage
  );
  const formattedAir = formatFrenchDate(ep.air);
  const epLink = getEpisodeLink(source, showId, ep, tvdbId, imdbId);
  const dateMatches = Boolean(query && episodeMatchesDate(ep.air, query));
  const dateDeltaLabel =
    !isReferenceSource && rowDiffs.hasDateMismatch
      ? formatDateDeltaLabel(computeDateDeltaDays(referenceAir, ep.air))
      : '';
  const hasFallbackLanguage = Boolean(
    ep.language &&
      getBaseLanguageCode(ep.language) !== getBaseLanguageCode(providerPrimaryLanguage)
  );
  const fallbackMeta = hasFallbackLanguage ? getLanguageMeta(ep.language) : null;

  const isSelectedForLink =
    Boolean(pendingLink && pendingLink.source === source && pendingLink.epKey === epKey);
  const canAcceptLink = Boolean(pendingLink && pendingLink.source !== source);
  const showManualBadge = matchInfo?.method === 'manual';

  const cardSurface = isSelectedForLink
    ? 'bg-[#0f222d] border-[#01b4e4] ring-1 ring-[#01b4e4]/60'
    : ep.finaleKind === 'series_finale'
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
      className={`group rounded-lg border px-3 py-2.5 flex flex-col gap-1.5 transition-colors ${cardSurface}`}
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

            {(showManualBadge || (syncMode === 'name' && matchInfo)) && matchInfo && (() => {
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
            {isSelectedForLink ? (
              <span className="inline-flex items-center gap-1 rounded border border-[#01b4e4]/60 bg-[#01b4e4]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#66d9f7]">
                Sélectionné
              </span>
            ) : canAcceptLink ? (
              <button
                type="button"
                onClick={() => onCompleteLink({ source, epKey })}
                className="inline-flex items-center gap-1 rounded border border-[#01b4e4]/70 bg-[#01b4e4]/20 hover:bg-[#01b4e4]/35 px-2 py-0.5 text-[10px] font-semibold text-[#66d9f7] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Link2 className="w-3 h-3" aria-hidden="true" />
                <span>Associer ici</span>
              </button>
            ) : (
              <>
                {row.isManualDetached && (
                  <button
                    type="button"
                    onClick={() => onRestoreDetached(source, ep)}
                    title="Réactiver l'appairage automatique pour cet épisode"
                    aria-label={`Réactiver l'appairage automatique pour ${ep.code}`}
                    className="inline-flex items-center p-1 rounded text-[#8e90a6] hover:text-[#90cea1] hover:bg-[#1f222d] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                {presentSourcesCount >= 2 && (
                  <button
                    type="button"
                    onClick={() => onDetachCell(row, source, ep)}
                    title="Détacher cet épisode sur sa propre ligne"
                    aria-label={`Détacher ${ep.code} (${sourceLabel})`}
                    className="inline-flex items-center p-1 rounded text-[#6d7088] hover:text-amber-300 hover:bg-[#1f222d] opacity-70 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
                  >
                    <Unlink className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onStartLink({
                      source,
                      epKey,
                      label: `${sourceLabel} ${ep.code} « ${epTitle} »`,
                    })
                  }
                  title="Associer manuellement avec un épisode d'une autre source"
                  aria-label={`Associer ${ep.code} (${sourceLabel})`}
                  className="inline-flex items-center p-1 rounded text-[#6d7088] hover:text-[#66d9f7] hover:bg-[#1f222d] opacity-70 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
                >
                  <Link2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </>
            )}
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
          <TitleWithDiffHighlight
            title={epTitle}
            query={query}
            referenceTitle={referenceTitle}
            showDiff={!isReferenceSource && rowDiffs.hasTitleMismatch && presentSourcesCount >= 2}
          />
          {secondarySubtitle && (
            <span className="text-[#9ca0b5] font-normal">
              {' '}
              (<HighlightedText text={secondarySubtitle} query={query} />)
            </span>
          )}
        </h4>
      </div>

      <div className="space-y-1">
        <div className="text-xs text-[#8e90a6] tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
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
          {dateDeltaLabel && (
            <span
              title="Écart de date par rapport à la première source présente"
              className="inline-flex items-center rounded border border-amber-400/35 bg-amber-500/10 px-1 py-0 text-[10px] font-semibold text-amber-300 leading-4"
            >
              {dateDeltaLabel}
            </span>
          )}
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

function AttachedDuplicateCard({
  source,
  showId,
  tvdbId,
  imdbId,
  dup,
  referenceAir,
  query,
  overviewsExpandedPreference,
  overviewsEpoch,
}: {
  source: EpisodeSource;
  showId: number;
  tvdbId?: number | null;
  imdbId?: string | null;
  dup: AttachedDuplicateEpisode;
  referenceAir: string | null;
  query: string;
  overviewsExpandedPreference: boolean;
  overviewsEpoch: number;
}) {
  const [showOverview, setShowOverview] = useState(overviewsExpandedPreference);

  useEffect(() => {
    setShowOverview(overviewsExpandedPreference);
  }, [overviewsEpoch, overviewsExpandedPreference]);

  const ep = dup.episode;
  const sourceLabel = source === 'tvdb' ? 'TVDB' : source === 'imdb' ? 'IMDb' : 'TMDB';
  const epUrl =
    ep.externalUrl ||
    (source === 'tmdb'
      ? tmdbEpisodeUrl(showId, ep.s, ep.e)
      : source === 'tvdb' && tvdbId
        ? tvdbSeriesUrl(tvdbId)
        : source === 'imdb' && imdbId
          ? imdbSeasonUrl(imdbId, ep.s)
          : null);
  const deltaDays = computeDateDeltaDays(ep.air || null, referenceAir);
  const deltaLabel = deltaDays !== null && deltaDays !== 0 ? formatDateDeltaLabel(deltaDays) : '';

  return (
    <div
      data-source={source}
      data-episode-code={ep.code}
      data-duplicate-attached="true"
      className="rounded-lg border border-rose-400/35 bg-rose-500/[0.05] px-3 py-2 flex flex-col gap-1 transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span
            title={DUPLICATE_REASON_LABELS[dup.reason]}
            className="inline-flex items-center gap-1 rounded border border-rose-400/45 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200 whitespace-nowrap"
          >
            <Copy className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
            <span>Doublon suspecté</span>
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums text-rose-200/90">
            {ep.code}
          </span>
        </div>

        {epUrl && (
          <a
            href={epUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Ouvrir ${ep.code} sur ${sourceLabel}`}
            title={`Ouvrir ${ep.code} sur ${sourceLabel}`}
            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#8e90a6] hover:text-[#66d9f7] transition-colors whitespace-nowrap shrink-0"
          >
            <span>{sourceLabel}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="text-xs font-semibold text-[#e6e7ef] leading-snug">
        <HighlightedText text={ep.title || 'Sans titre'} query={query} />
        {ep.secondaryTitle && (
          <span className="text-[#9ca0b5] font-normal"> ({ep.secondaryTitle})</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#9ca0b5] tabular-nums">
        <span>{ep.air ? formatFrenchDate(ep.air) : 'Date inconnue'}</span>
        {deltaLabel && <span className="text-amber-300/90">({deltaLabel})</span>}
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
  forceExpandSpecials,
  seasonsCollapsedPreference,
  manualExpanded,
  onToggleSeason,
  onExpandSeason,
  overviewsExpandedPreference = false,
  overviewsEpoch = 0,
  activeDiffRowKey = null,
  activeDiffIndex = -1,
  diffNavCount = 0,
  diffNavEpoch = 0,
  onNavigateDiff,
  pendingLink,
  hasManualPairings,
  onStartLink,
  onCompleteLink,
  onCancelLink,
  onDetachCell,
  onRestoreDetached,
  onResetManualPairings,
  onRemoveSource,
  onRetrySource,
  onOpenSourceSettings,
  onResetFilters,
}: EpisodeComparisonListProps) {
  // Expand season and scroll target diff row into view on navigation
  useEffect(() => {
    if (!activeDiffRowKey) return;
    const ownerGroup = groupedBySeason.find(g => g.rows.some(r => r.key === activeDiffRowKey));
    if (ownerGroup) {
      onExpandSeason(ownerGroup.season);
    }
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-row-key="${CSS.escape(activeDiffRowKey)}"]`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [activeDiffRowKey, diffNavEpoch]); // eslint-disable-line react-hooks/exhaustive-deps

  const gridColsClass =
    selectedSources.length >= 3 ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1 lg:grid-cols-2';

  return (
    <div className="space-y-4" data-testid="comparison-grid">
      {(pendingLink || hasManualPairings) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs bg-[#141418] border-[#2c2c38]">
          {pendingLink ? (
            <>
              <div className="inline-flex items-center gap-2 text-[#66d9f7] min-w-0">
                <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Association en cours : <strong className="font-semibold">{pendingLink.label}</strong> — cliquez « Associer ici » sur un épisode d&apos;une autre source.
                </span>
              </div>
              <button
                type="button"
                onClick={onCancelLink}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2c2c38] bg-[#18181f] hover:bg-[#23232e] text-[11px] font-semibold text-[#c7c9d8] hover:text-[#e6e7ef] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                <span>Annuler</span>
              </button>
            </>
          ) : (
            <>
              <span className="text-[#9ca0b5]">
                Des appairages ou détachements manuels sont actifs pour cette série.
              </span>
              <button
                type="button"
                onClick={onResetManualPairings}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2c2c38] bg-[#18181f] hover:bg-[#23232e] text-[11px] font-medium text-[#c7c9d8] hover:text-[#e6e7ef] transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Réinitialiser les appairages</span>
              </button>
            </>
          )}
        </div>
      )}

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
            const defaultExpanded =
              season === 0
                ? forceExpandSpecials
                : forceExpandAll || !seasonsCollapsedPreference;
            const isExpanded =
              season in manualExpanded ? manualExpanded[season] : defaultExpanded;
            const diffCount =
              season === 0 && !isExpanded ? 0 : rows.filter(r => r.diffs.hasAnyDiff).length;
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
                    onClick={() => onToggleSeason(season)}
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
                      const referenceSource =
                        selectedSources.find(s => Boolean(row.cells[s])) ?? selectedSources[0];
                      const referenceEp = referenceSource ? row.cells[referenceSource] : null;
                      const presentSourcesCount = selectedSources.filter(s =>
                        Boolean(row.cells[s])
                      ).length;
                      const isActiveDiffRow = activeDiffRowKey === row.key;

                      const attachedDupLabels = selectedSources.flatMap(source => {
                        const list = row.duplicateEpisodesBySource?.[source] || [];
                        if (list.length === 0) return [];
                        const sName =
                          source === 'tvdb' ? 'TVDB' : source === 'imdb' ? 'IMDb' : 'TMDB';
                        return [`${sName} : ${list.map(d => d.episode.code).join(', ')}`];
                      });

                      return (
                        <div
                          key={row.key}
                          data-row-key={row.key}
                          data-has-diff={row.diffs.hasAnyDiff ? 'true' : 'false'}
                          className={`space-y-1 scroll-mt-4 md:scroll-mt-[var(--sticky-header-offset,220px)] transition-all ${
                            isActiveDiffRow
                              ? 'rounded-lg ring-1 ring-amber-400/70 bg-amber-500/[0.04] p-1.5 -mx-1.5'
                              : ''
                          }`}
                        >
                          {(diffNotes.length > 0 ||
                            row.isManualDetached ||
                            attachedDupLabels.length > 0 ||
                            (isActiveDiffRow && diffNavCount > 1 && onNavigateDiff)) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-amber-300/85 font-medium">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                {diffNotes.length > 0 && (
                                  <>
                                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>{diffNotes.join(' · ')}</span>
                                  </>
                                )}
                                {attachedDupLabels.length > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded border border-rose-400/40 bg-rose-500/10 px-1.5 py-0 text-[10px] text-rose-200">
                                    <Copy className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                    <span>
                                      Doublon suspecté rattaché ({attachedDupLabels.join(' · ')})
                                    </span>
                                  </span>
                                )}
                                {row.isManualDetached && (
                                  <span className="inline-flex items-center rounded border border-[#2c2c38] bg-[#18181f] px-1.5 py-0 text-[10px] text-[#9ca0b5]">
                                    Détaché manuellement
                                  </span>
                                )}
                              </div>

                              {isActiveDiffRow && diffNavCount > 1 && onNavigateDiff && (
                                <div
                                  className="inline-flex items-center rounded-md border border-amber-400/45 bg-[#141418]/90 overflow-hidden shrink-0"
                                  role="group"
                                  aria-label="Naviguer entre les écarts"
                                >
                                  <button
                                    type="button"
                                    onClick={() => onNavigateDiff('prev')}
                                    aria-label="Écart précédent"
                                    title="Écart précédent (Alt+↑ ou K)"
                                    className="p-1 text-amber-200/85 hover:text-amber-100 hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400/70 transition-colors cursor-pointer"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                  {activeDiffIndex >= 0 && (
                                    <span className="px-1.5 text-[10px] text-amber-200/90 tabular-nums select-none">
                                      {activeDiffIndex + 1}/{diffNavCount}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onNavigateDiff('next')}
                                    aria-label="Écart suivant"
                                    title="Écart suivant (Alt+↓ ou J)"
                                    className="p-1 text-amber-200/85 hover:text-amber-100 hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400/70 transition-colors cursor-pointer"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          <div className={`grid ${gridColsClass} gap-2.5 items-stretch`}>
                            {selectedSources.map(source => {
                              const attachedDups = row.duplicateEpisodesBySource?.[source] || [];
                              const cell = (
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
                                  row={row}
                                  matchInfo={row.matchInfoBySource?.[source]}
                                  referenceAir={referenceEp?.air ?? null}
                                  referenceTitle={
                                    row.cells[source] && referenceEp
                                      ? resolveBestReferenceTitle(row.cells[source]!, referenceEp)
                                      : null
                                  }
                                  isReferenceSource={source === referenceSource}
                                  presentSourcesCount={presentSourcesCount}
                                  overviewsExpandedPreference={overviewsExpandedPreference}
                                  overviewsEpoch={overviewsEpoch}
                                  pendingLink={pendingLink}
                                  onStartLink={onStartLink}
                                  onCompleteLink={onCompleteLink}
                                  onDetachCell={onDetachCell}
                                  onRestoreDetached={onRestoreDetached}
                                />
                              );

                              if (attachedDups.length === 0) return cell;

                              return (
                                <div key={`${row.key}-${source}`} className="flex flex-col gap-1.5">
                                  {cell}
                                  {attachedDups.map(dup => (
                                    <AttachedDuplicateCard
                                      key={`${row.key}-${source}-dup-${dup.episode.code}-${dup.episode.episodeId ?? dup.episode.air}`}
                                      source={source}
                                      showId={showId}
                                      tvdbId={tvdbId}
                                      imdbId={imdbId}
                                      dup={dup}
                                      referenceAir={row.cells[source]?.air ?? referenceEp?.air ?? null}
                                      query={query}
                                      overviewsExpandedPreference={overviewsExpandedPreference}
                                      overviewsEpoch={overviewsEpoch}
                                    />
                                  ))}
                                </div>
                              );
                            })}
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
