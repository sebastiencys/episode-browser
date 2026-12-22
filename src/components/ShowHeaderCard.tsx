import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ExternalLink,
  Film,
  Globe,
  Link2,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  POSTER_THUMB,
  buildShowExternalLinks,
  searchImdbViaProxy,
  searchTvdbViaProxy,
  type ImdbSearchSuggestion,
  type TvdbSearchSuggestion,
} from '../services/tmdbApi';
import type {
  EpisodeSource,
  TitleLanguage,
  TmdbExternalIds,
  TmdbShowDetails,
  TvdbSeasonType,
} from '../types/tmdb';
import { normalizeGenres } from '../utils/episodeSearch';
import {
  type ManualExternalIdOverride,
  parseManualImdbId,
  parseManualTvdbId,
} from '../utils/externalIdOverrides';
import { translateShowStatus } from '../utils/finaleDetector';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  formatProviderLanguageBadge,
} from '../utils/localeLanguages';

interface ShowHeaderCardProps {
  show: TmdbShowDetails;
  tmdbExternalIds?: TmdbExternalIds | null;
  manualOverride?: ManualExternalIdOverride | null;
  onSaveManualExternalIds: (override: ManualExternalIdOverride | null) => void;
  hasTvdbAccess?: boolean;
  tvdbApiKey?: string;
  tvdbPin?: string;
  hasImdbAccess?: boolean;
  omdbApiKey?: string;
  shareUrl?: string;
  totalEpisodes: number;
  selectedSources: EpisodeSource[];
  sourceLanguages: Partial<Record<EpisodeSource, TitleLanguage>>;
  sourceSecondaryLanguages: Partial<Record<EpisodeSource, TitleLanguage>>;
  tvdbSeasonType: TvdbSeasonType;
  compact?: boolean;
}

const TVDB_ORDER_LABELS: Record<TvdbSeasonType, string> = {
  default: 'Ordre officiel',
  official: 'Diffusion',
  dvd: 'Ordre DVD',
  absolute: 'Ordre absolu',
};

export function ShowHeaderCard({
  show,
  tmdbExternalIds,
  manualOverride,
  onSaveManualExternalIds,
  hasTvdbAccess = false,
  tvdbApiKey,
  tvdbPin,
  hasImdbAccess = false,
  omdbApiKey,
  shareUrl,
  totalEpisodes,
  selectedSources,
  sourceLanguages,
  sourceSecondaryLanguages,
  tvdbSeasonType,
  compact = false,
}: ShowHeaderCardProps) {
  const [posterFailed, setPosterFailed] = useState(false);
  const [isEditingIds, setIsEditingIds] = useState(false);
  const [tvdbInput, setTvdbInput] = useState('');
  const [imdbInput, setImdbInput] = useState('');
  const [lookupQuery, setLookupQuery] = useState(show.name || show.original_name || '');
  const [idsError, setIdsError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [tvdbSuggestions, setTvdbSuggestions] = useState<TvdbSearchSuggestion[]>([]);
  const [isSearchingTvdb, setIsSearchingTvdb] = useState(false);
  const [tvdbSearchError, setTvdbSearchError] = useState('');
  const [hasSearchedTvdb, setHasSearchedTvdb] = useState(false);
  const [lastTvdbQuery, setLastTvdbQuery] = useState('');
  const [imdbSuggestions, setImdbSuggestions] = useState<ImdbSearchSuggestion[]>([]);
  const [isSearchingImdb, setIsSearchingImdb] = useState(false);
  const [imdbSearchError, setImdbSearchError] = useState('');
  const [hasSearchedImdb, setHasSearchedImdb] = useState(false);
  const [lastImdbQuery, setLastImdbQuery] = useState('');

  const hasManualOverride = Boolean(
    manualOverride?.tvdb_id !== undefined || manualOverride?.imdb_id !== undefined
  );

  useEffect(() => {
    setIsEditingIds(false);
    setIdsError('');
    setTvdbInput('');
    setImdbInput('');
    setLookupQuery(show.name || show.original_name || '');
    setCopiedLink(false);
    setTvdbSuggestions([]);
    setTvdbSearchError('');
    setHasSearchedTvdb(false);
    setLastTvdbQuery('');
    setImdbSuggestions([]);
    setImdbSearchError('');
    setHasSearchedImdb(false);
    setLastImdbQuery('');
  }, [show.id, show.name, show.original_name]);

  useEffect(() => {
    if (!isEditingIds) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsEditingIds(false);
        setIdsError('');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isEditingIds]);

  const handleCopyShareLink = async () => {
    const targetUrl = shareUrl || (typeof window !== 'undefined' ? window.location.href : '');
    if (!targetUrl) return;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Fallback ignored if clipboard is unavailable
    }
  };

  const handleLookupTvdb = async (explicitQuery?: string) => {
    const lookupTitle = (explicitQuery ?? lookupQuery ?? show.name ?? show.original_name ?? '').trim();
    if (!lookupTitle) return;
    setIsSearchingTvdb(true);
    setTvdbSearchError('');
    setHasSearchedTvdb(true);
    setLastTvdbQuery(lookupTitle);
    try {
      const results = await searchTvdbViaProxy({
        query: lookupTitle,
        apiKey: tvdbApiKey || undefined,
        pin: tvdbPin || undefined,
      });
      setTvdbSuggestions(results);
    } catch (err) {
      setTvdbSuggestions([]);
      setTvdbSearchError(
        err instanceof Error ? err.message : 'Recherche TVDB impossible.'
      );
    } finally {
      setIsSearchingTvdb(false);
    }
  };

  const handleLookupImdb = async (explicitQuery?: string) => {
    const primaryTitle = (show.name || '').trim();
    const originalTitle = (show.original_name || '').trim();
    const custom = (explicitQuery ?? lookupQuery).trim();
    const firstQuery = custom || primaryTitle || originalTitle;
    if (!firstQuery) return;
    const allowOriginalFallback =
      Boolean(originalTitle) &&
      originalTitle.toLowerCase() !== firstQuery.toLowerCase() &&
      firstQuery.toLowerCase() === primaryTitle.toLowerCase();

    setIsSearchingImdb(true);
    setImdbSearchError('');
    setHasSearchedImdb(true);
    setLastImdbQuery(firstQuery);
    try {
      let results = await searchImdbViaProxy({
        query: firstQuery,
        apiKey: omdbApiKey || undefined,
      });
      if (results.length === 0 && allowOriginalFallback) {
        results = await searchImdbViaProxy({
          query: originalTitle,
          apiKey: omdbApiKey || undefined,
        });
      }
      setImdbSuggestions(results);
    } catch (err) {
      setImdbSuggestions([]);
      setImdbSearchError(
        err instanceof Error ? err.message : 'Recherche IMDb/OMDb impossible.'
      );
    } finally {
      setIsSearchingImdb(false);
    }
  };

  const buildOverrideObject = (
    nextTvdbVal: number | undefined,
    nextImdbVal: string | undefined
  ): ManualExternalIdOverride | null => {
    const next: ManualExternalIdOverride = {};
    if (nextTvdbVal !== undefined && nextTvdbVal !== tmdbExternalIds?.tvdb_id) {
      next.tvdb_id = nextTvdbVal;
    }
    if (
      nextImdbVal !== undefined &&
      nextImdbVal.toLowerCase() !== (tmdbExternalIds?.imdb_id || '').toLowerCase()
    ) {
      next.imdb_id = nextImdbVal.toLowerCase();
    }
    return next.tvdb_id !== undefined || next.imdb_id !== undefined ? next : null;
  };

  const applyIdsAndClose = (nextTvdbRaw: string, nextImdbRaw: string) => {
    const parsedTvdb = parseManualTvdbId(nextTvdbRaw);
    if (parsedTvdb.error) {
      setIdsError(parsedTvdb.error);
      return;
    }
    const parsedImdb = parseManualImdbId(nextImdbRaw);
    if (parsedImdb.error) {
      setIdsError(parsedImdb.error);
      return;
    }
    setTvdbInput(nextTvdbRaw);
    setImdbInput(nextImdbRaw);
    setIdsError('');
    setIsEditingIds(false);
    onSaveManualExternalIds(buildOverrideObject(parsedTvdb.value, parsedImdb.value));
  };

  const openIdsEditor = () => {
    if (isEditingIds) {
      setIsEditingIds(false);
      setIdsError('');
      return;
    }
    const initialTvdb =
      manualOverride?.tvdb_id !== undefined
        ? String(manualOverride.tvdb_id)
        : tmdbExternalIds?.tvdb_id
          ? String(tmdbExternalIds.tvdb_id)
          : '';
    const initialImdb =
      manualOverride?.imdb_id !== undefined
        ? manualOverride.imdb_id
        : tmdbExternalIds?.imdb_id || '';
    const defaultLookup = (show.name || show.original_name || '').trim();
    setTvdbInput(initialTvdb);
    setImdbInput(initialImdb);
    setLookupQuery(defaultLookup);
    setIdsError('');
    setIsEditingIds(true);

    if (!initialTvdb && hasTvdbAccess && !hasSearchedTvdb && !isSearchingTvdb) {
      void handleLookupTvdb(defaultLookup);
    }
    if (!initialImdb && hasImdbAccess && !hasSearchedImdb && !isSearchingImdb) {
      void handleLookupImdb(defaultLookup);
    }
  };

  const handleSubmitIds = (e: FormEvent) => {
    e.preventDefault();
    applyIdsAndClose(tvdbInput, imdbInput);
  };

  const title = show.name || 'Série';
  const genres = normalizeGenres(show);
  const year = show.first_air_date ? show.first_air_date.slice(0, 4) : '';
  const statusLabel = translateShowStatus(show.status);
  const seasonCount =
    typeof show.number_of_seasons === 'number' && show.number_of_seasons > 0
      ? show.number_of_seasons
      : (show.seasons || []).filter(s => s.season_number > 0).length;
  const voteCount =
    typeof show.vote_count === 'number' && show.vote_count > 0 ? show.vote_count : null;
  const formattedVoteCount = voteCount ? voteCount.toLocaleString('fr-FR') : null;
  const externalLinks = buildShowExternalLinks(show);

  const formatSourceName = (source: EpisodeSource) => {
    const primary =
      sourceLanguages[source] || (source === 'imdb' ? 'en-US' : show.language || DEFAULT_PRIMARY_LANGUAGE);
    const secondary = source === 'imdb' ? undefined : sourceSecondaryLanguages[source];
    const langTag = formatProviderLanguageBadge(primary, secondary).fullText;
    if (source === 'tvdb') return `TVDB`;
    if (source === 'imdb') return `OMDb (IMDb)`;
    return `TMDB`;
  };

  const activeSourceLabel = selectedSources.map(formatSourceName).join(' + ');
  const isCompact = compact && !isEditingIds;

  if (isCompact) {
    return (
      <section
        aria-label={`Informations sur ${title}`}
        className="bg-[#141418]/95 border border-[#272732] rounded-lg px-3.5 py-2 flex items-center justify-between gap-3"
      >
        <h2 className="font-display text-base sm:text-lg font-bold text-[#f3f4f8] tracking-tight truncate min-w-0">
          {title}
          {show.secondaryName && (
            <span className="text-[#9ca0b5] font-medium text-sm sm:text-base">
              {' '}
              ({show.secondaryName})
            </span>
          )}
        </h2>

        <button
          type="button"
          onClick={() => void handleCopyShareLink()}
          title="Copier le lien direct vers cette série et sa vue actuelle"
          className="inline-flex items-center gap-1.5 bg-[#18181f] hover:bg-[#23232e] border border-[#2c2c38] text-[#c7c9d8] hover:text-[#66d9f7] text-xs font-semibold px-2.5 py-1 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copiedLink ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#90cea1]" aria-hidden="true" />
              <span className="text-[#90cea1]">Copié</span>
            </>
          ) : (
            <>
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Lien</span>
            </>
          )}
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label={`Informations sur ${title}`}
      className="bg-[#141418] border border-[#272732] rounded-xl p-4 sm:p-5"
    >
      <div className="flex items-start gap-3.5 sm:gap-4">
        {show.poster_path && !posterFailed ? (
          <img
            src={POSTER_THUMB + show.poster_path}
            alt={`Affiche de ${title}`}
            referrerPolicy="no-referrer"
            onError={() => setPosterFailed(true)}
            className="w-14 h-21 sm:w-16 sm:h-24 object-cover rounded-lg bg-[#1c1c24] border border-[#2c2c38] shrink-0"
          />
        ) : (
          <div
            className="w-14 h-21 sm:w-16 sm:h-24 rounded-lg bg-[#1a1a22] border border-[#2c2c38] flex items-center justify-center text-[#01b4e4]/70 shrink-0"
            aria-hidden="true"
          >
            <Film className="w-6 h-6" />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#f3f4f8] tracking-tight min-w-0">
              {title}
              {show.secondaryName && (
                <span className="text-[#9ca0b5] font-medium text-base sm:text-lg">
                  {' '}
                  ({show.secondaryName})
                </span>
              )}
            </h2>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                title="Copier le lien direct vers cette série et sa vue actuelle"
                className="inline-flex items-center gap-1.5 bg-[#18181f] hover:bg-[#23232e] border border-[#2c2c38] text-[#c7c9d8] hover:text-[#66d9f7] text-xs font-semibold px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#90cea1]" aria-hidden="true" />
                    <span className="text-[#90cea1]">Copié</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Lien</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="text-xs sm:text-sm text-[#9ca0b5] mt-1.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
            {year && <span>{year}</span>}
            {statusLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    show.status === 'Ended' || show.status === 'Canceled'
                      ? 'text-amber-300 font-medium'
                      : 'text-[#5cd4f4] font-medium'
                  }
                >
                  {statusLabel}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {totalEpisodes} épisode{totalEpisodes > 1 ? 's' : ''}
              {seasonCount > 0 ? ` sur ${seasonCount} saison${seasonCount > 1 ? 's' : ''}` : ''}
            </span>
            {show.vote_average ? (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  ★ {show.vote_average.toFixed(1)}
                  {voteCount && formattedVoteCount
                    ? ` (${formattedVoteCount} note${voteCount > 1 ? 's' : ''})`
                    : ''}
                </span>
              </>
            ) : null}
            {genres.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#90cea1]">{genres.join(' / ')}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="text-[#8e90a6]">
              {selectedSources.length > 1 ? 'Sources' : 'Source'} : {activeSourceLabel}
            </span>
          </div>

          {show.overview && (
            <p className="text-xs sm:text-sm text-[#8e90a6] mt-2.5 leading-relaxed max-w-3xl">
              {show.overview.length > 240
                ? `${show.overview.slice(0, 240)}…`
                : show.overview}
            </p>
          )}

          <nav
            aria-label={`Liens externes pour ${title}`}
            className="mt-3 flex flex-wrap items-center gap-1.5"
          >
            {externalLinks.map(link => {
              const isOverridden =
                (link.id === 'tvdb' && manualOverride?.tvdb_id !== undefined) ||
                (link.id === 'imdb' && manualOverride?.imdb_id !== undefined);
              return (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={link.ariaLabel}
                  title={isOverridden ? 'ID défini manuellement' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01b4e4]/70 transition-colors whitespace-nowrap ${
                    isOverridden
                      ? 'border-[#01b4e4]/45 bg-[#16202a] text-[#9be4f8] hover:border-[#01b4e4] hover:text-[#cceefa]'
                      : 'border-[#272732] bg-[#18181f] text-[#a9abc0] hover:border-[#01b4e4]/45 hover:bg-[#1b222c] hover:text-[#66d9f7]'
                  }`}
                >
                  {link.id === 'homepage' && (
                    <Globe className="w-3.5 h-3.5 text-[#90cea1]" aria-hidden="true" />
                  )}
                  <span>{link.label}</span>
                  {isOverridden && (
                    <span className="text-[10px] text-[#5cd4f4] opacity-90">(manuel)</span>
                  )}
                  <ExternalLink className="w-3 h-3 opacity-75" aria-hidden="true" />
                </a>
              );
            })}

            <button
              type="button"
              onClick={openIdsEditor}
              aria-expanded={isEditingIds}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isEditingIds || hasManualOverride
                  ? 'border-[#01b4e4]/50 bg-[#18222c] text-[#66d9f7]'
                  : 'border-[#272732] bg-[#18181f] text-[#8e90a6] hover:text-[#e6e7ef] hover:border-[#3a3a4a]'
              }`}
            >
              <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>IDs externes</span>
            </button>
          </nav>

          {isEditingIds && (
            <form
              onSubmit={handleSubmitIds}
              className="mt-3 p-3 rounded-lg bg-[#0d0d10] border border-[#2c2c38] space-y-2.5 max-w-2xl"
              aria-label="Modifier manuellement les IDs TVDB et IMDb"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#a9abc0]">
                    ID TVDB{' '}
                    <span className="text-[#6f7187] font-normal">
                      (TMDB : {tmdbExternalIds?.tvdb_id ?? 'absent'})
                    </span>
                  </span>
                  <input
                    type="text"
                    value={tvdbInput}
                    onChange={e => {
                      setTvdbInput(e.target.value);
                      if (idsError) setIdsError('');
                    }}
                    placeholder="ex : 449030"
                    className="w-full bg-[#141418] border border-[#2c2c38] rounded-md px-2.5 py-1.5 text-xs text-[#e6e7ef] placeholder:text-[#5c5e74] focus:border-[#90cea1] focus:outline-none tabular-nums"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#a9abc0]">
                    ID IMDb{' '}
                    <span className="text-[#6f7187] font-normal">
                      (TMDB : {tmdbExternalIds?.imdb_id ?? 'absent'})
                    </span>
                  </span>
                  <input
                    type="text"
                    value={imdbInput}
                    onChange={e => {
                      setImdbInput(e.target.value);
                      if (idsError) setIdsError('');
                    }}
                    placeholder="ex : tt1234567 ou lien IMDb"
                    className="w-full bg-[#141418] border border-[#2c2c38] rounded-md px-2.5 py-1.5 text-xs text-[#e6e7ef] placeholder:text-[#5c5e74] focus:border-amber-400 focus:outline-none"
                  />
                </label>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-[#21212b]">
                <label htmlFor="external-id-lookup-query" className="text-[11px] font-medium text-[#a9abc0] block">
                  Rechercher un titre alternatif sur TVDB / IMDb
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="external-id-lookup-query"
                    type="text"
                    value={lookupQuery}
                    onChange={e => setLookupQuery(e.target.value)}
                    placeholder={title}
                    className="flex-1 min-w-[180px] bg-[#141418] border border-[#2c2c38] rounded-md px-2.5 py-1 text-xs text-[#e6e7ef] placeholder:text-[#5c5e74] focus:border-[#01b4e4] focus:outline-none"
                  />
                  {hasTvdbAccess && (
                    <button
                      type="button"
                      disabled={isSearchingTvdb || !lookupQuery.trim()}
                      onClick={() => void handleLookupTvdb(lookupQuery)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#90cea1]/40 bg-[#1a221d] hover:bg-[#222f27] text-[11px] text-[#90cea1] font-medium transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isSearchingTvdb ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Search className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>Suggérer via API TVDB</span>
                    </button>
                  )}
                  {hasImdbAccess && (
                    <button
                      type="button"
                      disabled={isSearchingImdb || !lookupQuery.trim()}
                      onClick={() => void handleLookupImdb(lookupQuery)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-400/40 bg-[#231f16] hover:bg-[#2e281b] text-[11px] text-amber-300 font-medium transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isSearchingImdb ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Search className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>Suggérer via API IMDb</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <a
                    href={`https://thetvdb.com/search?query=${encodeURIComponent(lookupQuery.trim() || title)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#90cea1] hover:text-[#b4e3c1] underline underline-offset-2"
                  >
                    <Search className="w-3 h-3" aria-hidden="true" />
                    <span>Chercher sur TVDB</span>
                    <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                  </a>
                  <a
                    href={`https://www.imdb.com/find/?q=${encodeURIComponent(lookupQuery.trim() || title)}&s=tt&ttype=tv`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 underline underline-offset-2"
                  >
                    <Search className="w-3 h-3" aria-hidden="true" />
                    <span>Chercher sur IMDb</span>
                    <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {tvdbSearchError && (
                <p className="text-[11px] text-amber-300 break-words" role="alert">
                  {tvdbSearchError}
                </p>
              )}

              {hasSearchedTvdb && !isSearchingTvdb && !tvdbSearchError && tvdbSuggestions.length === 0 && (
                <p className="text-[11px] text-[#8e90a6]">
                  Aucune correspondance trouvée sur l&apos;API TVDB pour « {lastTvdbQuery || title} ».
                </p>
              )}

              {tvdbSuggestions.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-[#23232f]">
                  <div className="text-[11px] text-[#8e90a6]">
                    Suggestions TVDB (cliquez pour appliquer en 1 clic) :
                  </div>
                  <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
                    {tvdbSuggestions.map(s => (
                      <button
                        key={s.tvdbId}
                        type="button"
                        onClick={() => {
                          applyIdsAndClose(String(s.tvdbId), s.imdbId || imdbInput);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-md bg-[#141418] hover:bg-[#1e222e] border border-[#272732] hover:border-[#90cea1]/50 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="text-xs text-[#e6e7ef] truncate">
                          {s.name}
                          {s.year ? <span className="text-[#8e90a6]"> ({s.year})</span> : null}
                        </span>
                        <span className="text-[11px] text-[#90cea1] shrink-0 tabular-nums">
                          TVDB {s.tvdbId}
                          {s.imdbId ? ` · ${s.imdbId}` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {imdbSearchError && (
                <p className="text-[11px] text-amber-300 break-words" role="alert">
                  {imdbSearchError}
                </p>
              )}

              {hasSearchedImdb && !isSearchingImdb && !imdbSearchError && imdbSuggestions.length === 0 && (
                <p className="text-[11px] text-[#8e90a6]">
                  Aucune correspondance trouvée sur l&apos;API OMDb/IMDb pour « {lastImdbQuery || title} ».
                </p>
              )}

              {imdbSuggestions.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-[#23232f]">
                  <div className="text-[11px] text-[#8e90a6]">
                    Suggestions IMDb / OMDb (cliquez pour appliquer en 1 clic) :
                  </div>
                  <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
                    {imdbSuggestions.map(s => (
                      <button
                        key={s.imdbId}
                        type="button"
                        onClick={() => {
                          applyIdsAndClose(tvdbInput, s.imdbId);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-md bg-[#141418] hover:bg-[#1e222e] border border-[#272732] hover:border-amber-400/50 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="text-xs text-[#e6e7ef] truncate">
                          {s.name}
                          {s.year ? <span className="text-[#8e90a6]"> ({s.year})</span> : null}
                        </span>
                        <span className="text-[11px] text-amber-300 shrink-0 tabular-nums">
                          {s.imdbId}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {idsError && (
                <p className="text-xs text-amber-300" role="alert">
                  {idsError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#6f7187]">
                  Mémorisés localement dans votre navigateur pour cette série.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {hasManualOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setIdsError('');
                        setIsEditingIds(false);
                        onSaveManualExternalIds(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#2c2c38] bg-[#18181f] hover:bg-[#23232e] text-[11px] font-medium text-[#a9abc0] hover:text-[#e6e7ef] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Réinitialiser</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingIds(false);
                      setIdsError('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#2c2c38] bg-[#18181f] hover:bg-[#23232e] text-[11px] font-medium text-[#a9abc0] hover:text-[#e6e7ef] transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                    <span>Annuler</span>
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#01b4e4] hover:bg-[#19c2f0] text-[11px] font-semibold text-[#05080b] transition-colors cursor-pointer"
                  >
                    <Check className="w-3 h-3" aria-hidden="true" />
                    <span>Enregistrer</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
