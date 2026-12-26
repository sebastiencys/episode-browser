import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  FileText,
  Search,
  X,
} from 'lucide-react';
import type {
  EpisodeSource,
  EpisodeSyncMode,
  TitleLanguage,
  TmdbSeasonSummary,
  TvdbSeasonType,
} from '../types/tmdb';
import type { DiffBreakdownCounts, DiffFilterKind } from '../utils/episodeSync';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  formatProviderLanguageBadge,
} from '../utils/localeLanguages';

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
  overviewsExpandedPreference: boolean;
  onToggleOverviews: () => void;
  countLabel: string;
  selectedSources: EpisodeSource[];
  onToggleSource: (source: EpisodeSource) => void;
  sourceLanguages: Partial<Record<EpisodeSource, TitleLanguage>>;
  sourceSecondaryLanguages: Partial<Record<EpisodeSource, TitleLanguage>>;
  syncMode: EpisodeSyncMode;
  onSyncModeChange: (mode: EpisodeSyncMode) => void;
  hasTvdbId: boolean;
  hasImdbId: boolean;
  tvdbSeasonType: TvdbSeasonType;
  onTvdbSeasonTypeChange: (seasonType: TvdbSeasonType) => void;
  onlyDiffs: boolean;
  onToggleOnlyDiffs: () => void;
  diffFilter: DiffFilterKind;
  onDiffFilterChange: (next: DiffFilterKind) => void;
  diffBreakdown: DiffBreakdownCounts;
  diffRowsCount: number;
  diffNavCount: number;
  activeDiffIndex: number;
  onNavigateDiff: (direction: 'prev' | 'next') => void;
  canExportCsv: boolean;
  onExportCsv: () => void;
  onCopyMarkdown: () => Promise<boolean>;
  duplicateGroupsCount?: number;
  onOpenDuplicatesModal?: () => void;
}

const SYNC_OPTIONS: Array<{ value: EpisodeSyncMode; label: string; title: string }> = [
  {
    value: 'numbering',
    label: 'Numérotation',
    title: 'Aligner les épisodes par saison et numéro (SxxEyy)',
  },
  {
    value: 'name',
    label: 'Nom',
    title: 'Aligner les épisodes par titre normalisé',
  },
  {
    value: 'date',
    label: 'Date',
    title: 'Aligner les épisodes par date de diffusion',
  },
];

const DIFF_FILTER_CHIPS: Array<{
  key: DiffFilterKind;
  label: string;
  title: string;
}> = [
  { key: 'all', label: 'Tous', title: 'Tous les écarts structurels (absent, numéro, date, final)' },
  { key: 'missing', label: 'Absent', title: 'Épisodes absents sur au moins une source' },
  { key: 'number', label: 'Numéro', title: 'Épisodes avec une numérotation SxxEyy différente' },
  { key: 'date', label: 'Date', title: 'Épisodes avec une date de diffusion différente' },
  { key: 'finale', label: 'Final', title: 'Épisodes avec un statut final différent' },
  { key: 'title', label: 'Titre', title: 'Épisodes avec un titre différent (filtre optionnel)' },
];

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
  overviewsExpandedPreference,
  onToggleOverviews,
  countLabel,
  selectedSources,
  onToggleSource,
  sourceLanguages,
  sourceSecondaryLanguages,
  syncMode,
  onSyncModeChange,
  hasTvdbId,
  hasImdbId,
  tvdbSeasonType,
  onTvdbSeasonTypeChange,
  onlyDiffs,
  onToggleOnlyDiffs,
  diffFilter,
  onDiffFilterChange,
  diffBreakdown,
  diffRowsCount,
  diffNavCount,
  activeDiffIndex,
  onNavigateDiff,
  canExportCsv,
  onExportCsv,
  onCopyMarkdown,
  duplicateGroupsCount = 0,
  onOpenDuplicatesModal,
}: EpisodeControlsProps) {
  const [copiedMd, setCopiedMd] = useState(false);
  const tmdbSelected = selectedSources.includes('tmdb');
  const tvdbSelected = selectedSources.includes('tvdb');
  const imdbSelected = selectedSources.includes('imdb');
  const isComparisonMode = selectedSources.length >= 2;

  const tmdbLangBadge = formatProviderLanguageBadge(
    sourceLanguages.tmdb || DEFAULT_PRIMARY_LANGUAGE,
    sourceSecondaryLanguages.tmdb
  );
  const tvdbLangBadge = formatProviderLanguageBadge(
    sourceLanguages.tvdb || sourceLanguages.tmdb || DEFAULT_PRIMARY_LANGUAGE,
    sourceSecondaryLanguages.tvdb
  );
  const imdbLangBadge = formatProviderLanguageBadge(sourceLanguages.imdb || 'en-US');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#141418] border border-[#272732] rounded-lg px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8e90a6] mr-1 whitespace-nowrap">
            <Database className="w-3.5 h-3.5 text-[#01b4e4]" aria-hidden="true" />
            <span>Providers :</span>
          </span>

          <div
            className="inline-flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Providers à afficher côte à côte"
          >
            <button
              type="button"
              onClick={() => onToggleSource('tmdb')}
              aria-pressed={tmdbSelected}
              title={
                tmdbSelected && selectedSources.length === 1
                  ? `TMDB (${tmdbLangBadge.fullText}) — Au moins 1 provider doit rester actif`
                  : tmdbSelected
                    ? `Masquer TMDB (${tmdbLangBadge.fullText})`
                    : `Ajouter TMDB (${tmdbLangBadge.fullText}) à la vue`
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tmdbSelected
                  ? 'bg-[#1a1c26] border-[#01b4e4] text-[#66d9f7]'
                  : 'bg-[#18181f] border-[#2c2c38] text-[#a9abc0] hover:text-[#e6e7ef] hover:bg-[#1f1f29]'
              }`}
            >
              {tmdbSelected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>TMDB</span>
              <span aria-hidden="true" className="text-[12px] leading-none">
                {tmdbLangBadge.flagText}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSource('tvdb')}
              disabled={!hasTvdbId}
              aria-pressed={tvdbSelected}
              title={
                !hasTvdbId
                  ? 'Identifiant TVDB indisponible pour cette série'
                  : tvdbSelected && selectedSources.length === 1
                    ? `TVDB (${tvdbLangBadge.fullText}) — Au moins 1 provider doit rester actif`
                    : tvdbSelected
                      ? `Masquer TVDB (${tvdbLangBadge.fullText})`
                      : `Ajouter TVDB (${tvdbLangBadge.fullText}) côte à côte`
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                !hasTvdbId
                  ? 'bg-[#141418] border-[#23232c] text-[#55576b] cursor-not-allowed'
                  : tvdbSelected
                    ? 'bg-[#1a221d] border-[#90cea1] text-[#90cea1] cursor-pointer'
                    : 'bg-[#18181f] border-[#2c2c38] text-[#a9abc0] hover:text-[#e6e7ef] hover:bg-[#1f1f29] cursor-pointer'
              }`}
            >
              {tvdbSelected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>TVDB</span>
              {hasTvdbId && (
                <span aria-hidden="true" className="text-[12px] leading-none">
                  {tvdbLangBadge.flagText}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleSource('imdb')}
              disabled={!hasImdbId}
              aria-pressed={imdbSelected}
              title={
                !hasImdbId
                  ? 'Identifiant IMDb indisponible pour cette série'
                  : imdbSelected && selectedSources.length === 1
                    ? `IMDb (${imdbLangBadge.fullText}) — Au moins 1 provider doit rester actif`
                    : imdbSelected
                      ? `Masquer IMDb (${imdbLangBadge.fullText})`
                      : `Ajouter IMDb (${imdbLangBadge.fullText}) côte à côte`
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                !hasImdbId
                  ? 'bg-[#141418] border-[#23232c] text-[#55576b] cursor-not-allowed'
                  : imdbSelected
                    ? 'bg-amber-500/15 border-amber-400/70 text-amber-300 cursor-pointer'
                    : 'bg-[#18181f] border-[#2c2c38] text-[#a9abc0] hover:text-[#e6e7ef] hover:bg-[#1f1f29] cursor-pointer'
              }`}
            >
              {imdbSelected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>OMDb (IMDb)</span>
              {hasImdbId && (
                <span aria-hidden="true" className="text-[12px] leading-none">
                  {imdbLangBadge.flagText}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {tvdbSelected && hasTvdbId && (
            <div className="flex items-center gap-2">
              <label htmlFor="tvdb-order-select" className="text-xs text-[#8e90a6] whitespace-nowrap">
                Ordre TVDB :
              </label>
              <select
                id="tvdb-order-select"
                value={tvdbSeasonType}
                onChange={e => onTvdbSeasonTypeChange(e.target.value as TvdbSeasonType)}
                aria-label="Ordre des saisons TVDB"
                className="bg-[#0d0d10] border border-[#2c2c38] rounded-md px-2.5 py-1 text-xs font-medium text-[#e6e7ef] focus:border-[#90cea1] focus-visible:outline-2 focus-visible:outline-[#90cea1] transition-colors"
              >
                <option value="default">Officiel (par défaut)</option>
                <option value="official">Diffusion originale</option>
                <option value="dvd">Ordre DVD</option>
                <option value="absolute">Ordre absolu</option>
              </select>
            </div>
          )}

          {isComparisonMode && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8e90a6] whitespace-nowrap">
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#01b4e4]" aria-hidden="true" />
                <span>Synchroniser :</span>
              </span>

              <div
                className="inline-flex items-center gap-1 p-0.5 bg-[#0d0d10] border border-[#272732] rounded-md"
                role="group"
                aria-label="Mode de synchronisation entre providers"
              >
                {SYNC_OPTIONS.map(opt => {
                  const active = syncMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onSyncModeChange(opt.value)}
                      aria-pressed={active}
                      title={opt.title}
                      className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#1c222e] text-[#66d9f7]'
                          : 'text-[#8e90a6] hover:text-[#e6e7ef]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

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
            title="Filtrer les épisodes (raccourci : F)"
            placeholder="Filtrer les épisodes (titre, S05E16, date, résumé...)"
            className="w-full bg-[#141418] border border-[#2c2c38] rounded-lg pl-9 pr-9 py-2 text-sm text-[#e6e7ef] placeholder:text-[#6c6e84] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
          />
          {query.length > 0 ? (
            <button
              type="button"
              onClick={onClearQuery}
              aria-label="Effacer la recherche"
              title="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-[#8e90a6] hover:text-[#e6e7ef] hover:bg-[#23232e] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border border-[#2c2c38] bg-[#1a1a22] text-[10px] font-mono font-semibold text-[#7e819a] pointer-events-none select-none"
            >
              F
            </kbd>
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
              {s.season_number === 0 ? 'Saison 0 (Spéciaux)' : `Saison ${s.season_number}`}
            </option>
          ))}
        </select>

        {isComparisonMode && (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleOnlyDiffs}
              aria-pressed={onlyDiffs}
              title="Afficher uniquement les lignes présentant une différence entre providers"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                onlyDiffs
                  ? 'bg-amber-500/15 border-amber-400/70 text-amber-300'
                  : 'bg-[#141418] border-[#2c2c38] text-[#c7c9d8] hover:bg-[#1e1e26]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Écarts ({diffRowsCount})</span>
            </button>

            {diffNavCount > 0 && (
              <div
                className="inline-flex items-center rounded-lg border border-[#2c2c38] bg-[#141418] overflow-hidden"
                role="group"
                aria-label="Naviguer entre les écarts"
              >
                <button
                  type="button"
                  onClick={() => onNavigateDiff('prev')}
                  aria-label="Écart précédent"
                  title="Écart précédent (Alt+↑ ou K)"
                  className="p-2 text-[#a9abc0] hover:text-[#f1f2f7] hover:bg-[#1f1f2a] transition-colors cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="px-1.5 text-[11px] text-[#9ca0b5] tabular-nums select-none">
                  {activeDiffIndex >= 0 ? `${activeDiffIndex + 1}/${diffNavCount}` : `—/${diffNavCount}`}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateDiff('next')}
                  aria-label="Écart suivant"
                  title="Écart suivant (Alt+↓ ou J)"
                  className="p-2 text-[#a9abc0] hover:text-[#f1f2f7] hover:bg-[#1f1f2a] transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {duplicateGroupsCount > 0 && onOpenDuplicatesModal && (
          <button
            type="button"
            onClick={onOpenDuplicatesModal}
            title="Afficher les épisodes possiblement en double"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-rose-400/60 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Doublons ({duplicateGroupsCount})</span>
          </button>
        )}

        {canExportCsv && (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExportCsv}
              title="Exporter la vue actuelle en fichier CSV"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#2c2c38] bg-[#141418] hover:bg-[#1e1e26] text-[#c7c9d8] hover:text-[#e6e7ef] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void onCopyMarkdown().then(ok => {
                  if (ok) {
                    setCopiedMd(true);
                    window.setTimeout(() => setCopiedMd(false), 1800);
                  }
                });
              }}
              title="Copier le tableau Markdown de la vue actuelle dans le presse-papiers"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#2c2c38] bg-[#141418] hover:bg-[#1e1e26] text-[#c7c9d8] hover:text-[#e6e7ef] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedMd ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0 text-[#90cea1]" aria-hidden="true" />
                  <span className="text-[#90cea1]">Copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>MD</span>
                </>
              )}
            </button>
          </div>
        )}

        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleOverviews}
            aria-pressed={overviewsExpandedPreference}
            title={
              overviewsExpandedPreference
                ? 'Masquer tous les résumés'
                : 'Afficher tous les résumés'
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              overviewsExpandedPreference
                ? 'bg-[#1a1a22] border-[#01b4e4] text-[#5cd4f4]'
                : 'bg-[#141418] border-[#2c2c38] text-[#c7c9d8] hover:bg-[#1e1e26]'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Résumés</span>
          </button>
          <button
            type="button"
            onClick={onExpandAll}
            aria-pressed={!seasonsCollapsedPreference}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              seasonsCollapsedPreference
                ? 'bg-[#1a1a22] border-[#01b4e4] text-[#5cd4f4]'
                : 'bg-[#141418] border-[#2c2c38] text-[#c7c9d8] hover:bg-[#1e1e26]'
            }`}
          >
            Tout replier
          </button>
        </div>
      </div>

      <div className="flex justify-end w-full mt-1.5">
        <span
          id="ep-count"
          className="text-xs text-[#8e90a6] whitespace-nowrap tabular-nums"
        >
          {countLabel}
        </span>
      </div>

      {isComparisonMode && onlyDiffs && (
        <div
          className="flex flex-wrap items-center gap-1.5 bg-[#141418] border border-[#272732] rounded-lg px-3 py-2"
          role="group"
          aria-label="Filtrer les écarts par catégorie"
        >
          <span className="text-[11px] font-medium text-[#8e90a6] mr-1 whitespace-nowrap">
            Type d&apos;écart :
          </span>
          {DIFF_FILTER_CHIPS.map(chip => {
            const count = chip.key === 'all' ? diffBreakdown.any : diffBreakdown[chip.key];
            const active = diffFilter === chip.key;
            const muted = count === 0 && !active;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => onDiffFilterChange(chip.key)}
                aria-pressed={active}
                title={chip.title}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  active
                    ? 'bg-amber-500/15 border-amber-400/70 text-amber-300'
                    : muted
                      ? 'bg-[#111115] border-[#22222c] text-[#5e6076] hover:text-[#9ca0b5]'
                      : 'bg-[#18181f] border-[#2c2c38] text-[#c7c9d8] hover:text-[#e6e7ef] hover:bg-[#22222e]'
                }`}
              >
                {chip.label} ({count})
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
