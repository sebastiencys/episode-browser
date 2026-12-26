import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DuplicateEpisodesModal } from './components/DuplicateEpisodesModal';
import { EpisodeComparisonList, type PendingManualLink } from './components/EpisodeComparisonList';
import { EpisodeControls } from './components/EpisodeControls';
import { EpisodeList } from './components/EpisodeList';
import { Header } from './components/Header';
import { HistoryPanels } from './components/HistoryPanels';
import { SeasonNavigator, type SeasonNavItem } from './components/SeasonNavigator';
import { ShowHeaderCard } from './components/ShowHeaderCard';
import { ShowSearchBar } from './components/ShowSearchBar';
import { ShowSearchView } from './components/ShowSearchView';
import { useLocalStorageState } from './hooks/useLocalStorageState';
import {
  fetchImdbEpisodesViaProxy,
  fetchServerSourcesStatus,
  fetchTmdbShowWithEpisodes,
  fetchTvdbEpisodesViaProxy,
  searchTmdbMovies,
  searchTmdbShows,
} from './services/tmdbApi';
import type {
  ClassifiedEpisode,
  EpisodeSource,
  EpisodeSyncMode,
  NameSyncConfig,
  RawEpisode,
  RecentShowEntry,
  ServerSourcesStatus,
  TitleLanguage,
  TmdbMovieSummary,
  TmdbSeasonSummary,
  TmdbShowDetails,
  TmdbShowSummary,
  TvdbSeasonType,
} from './types/tmdb';
import {
  APP_DEFAULTS,
  sanitizeDefaultSources,
  sanitizeDefaultSyncMode,
} from './utils/appDefaults';
import {
  buildAppBackupPayload,
  buildComparisonCsv,
  buildComparisonMarkdown,
  parseAppBackupPayload,
  triggerTextDownload,
} from './utils/dataExport';
import { detectDuplicatesAcrossSources } from './utils/duplicateEpisodes';
import { filterEpisodes, normalizeGenres } from './utils/episodeSearch';
import {
  alignEpisodesAcrossSources,
  countDiffBreakdown,
  rowMatchesDiffFilter,
  sanitizeNameSyncConfig,
  sortSourcesCanonical,
  type DiffFilterKind,
} from './utils/episodeSync';
import { classifyEpisodesWithFinales } from './utils/finaleDetector';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  getBaseLanguageCode,
  normalizeLocaleCode,
} from './utils/localeLanguages';
import {
  type ManualExternalIdOverride,
  type ManualExternalIdsMap,
  mergeExternalIds,
  sanitizeManualExternalIdsMap,
} from './utils/externalIdOverrides';
import {
  detachEpisodeFromRow,
  episodeStableKey,
  restoreEpisodeAutoMatch,
  sanitizeManualPairingsMap,
  upsertManualPairing,
  type ManualPairingsMap,
} from './utils/manualPairings';
import { parseTmdbInput } from './utils/tmdbInputParser';
import {
  buildAppUrlSearch,
  parseAppUrlState,
  type ParsedAppUrlState,
} from './utils/urlState';

const STORAGE_KEY = 'tmdb_api_key';
const TVDB_KEY_STORAGE_KEY = 'tvdb_api_key';
const TVDB_PIN_STORAGE_KEY = 'tvdb_pin';
const OMDB_KEY_STORAGE_KEY = 'omdb_api_key';
const PRIMARY_LANG_STORAGE_KEY = 'tmdb_primary_language';
const SECONDARY_LANG_STORAGE_KEY = 'tmdb_secondary_language';
const LEGACY_INCLUDE_EN_STORAGE_KEY = 'tmdb_include_english_titles';
const COLLAPSED_STORAGE_KEY = 'tmdb_seasons_collapsed';
const RECENT_SEARCHES_KEY = 'tmdb_recent_searches';
const RECENT_SHOWS_KEY = 'tmdb_recent_shows';
const PINNED_GENRES_KEY = 'tmdb_pinned_genres';
const PINNED_SHOWS_KEY = 'tmdb_pinned_shows';
const NAME_SYNC_CONFIG_KEY = 'tmdb_name_sync_config';
const DEFAULT_SOURCES_KEY = 'tmdb_default_sources';
const DEFAULT_SYNC_MODE_KEY = 'tmdb_default_sync_mode';
const MANUAL_EXTERNAL_IDS_KEY = 'tmdb_manual_external_ids';
const MANUAL_PAIRINGS_KEY = 'tmdb_manual_pairings';

const MAX_RECENT_SEARCHES = 8;
const MAX_DETAILED_SHOWS = 24;

function getDefaultSecondaryLanguage(): string {
  if (APP_DEFAULTS.secondaryLanguage) {
    return APP_DEFAULTS.secondaryLanguage;
  }
  try {
    if (localStorage.getItem(LEGACY_INCLUDE_EN_STORAGE_KEY) === 'true') {
      return 'en-US';
    }
  } catch {
    // Ignore storage access errors
  }
  return '';
}

export default function App() {
  const [apiKey, setApiKey] = useLocalStorageState<string>(
    STORAGE_KEY,
    '',
    raw => raw,
    val => val
  );

  const [tvdbApiKey, setTvdbApiKey] = useLocalStorageState<string>(
    TVDB_KEY_STORAGE_KEY,
    '',
    raw => raw,
    val => val
  );

  const [tvdbPin, setTvdbPin] = useLocalStorageState<string>(
    TVDB_PIN_STORAGE_KEY,
    '',
    raw => raw,
    val => val
  );

  const [omdbApiKey, setOmdbApiKey] = useLocalStorageState<string>(
    OMDB_KEY_STORAGE_KEY,
    '',
    raw => raw,
    val => val
  );

  const [primaryLanguage, setPrimaryLanguage] = useLocalStorageState<string>(
    PRIMARY_LANG_STORAGE_KEY,
    APP_DEFAULTS.primaryLanguage,
    raw => normalizeLocaleCode(raw, APP_DEFAULTS.primaryLanguage),
    val => normalizeLocaleCode(val, APP_DEFAULTS.primaryLanguage)
  );

  const [secondaryLanguage, setSecondaryLanguage] = useLocalStorageState<string>(
    SECONDARY_LANG_STORAGE_KEY,
    getDefaultSecondaryLanguage(),
    raw => (raw.trim() ? normalizeLocaleCode(raw, '') : ''),
    val => (val.trim() ? normalizeLocaleCode(val, '') : '')
  );

  const [seasonsCollapsedPreference, setSeasonsCollapsedPreference] =
    useLocalStorageState<boolean>(
      COLLAPSED_STORAGE_KEY,
      APP_DEFAULTS.seasonsCollapsed,
      raw => raw === 'true',
      val => String(val)
    );

  const [recentSearches, setRecentSearches] = useLocalStorageState<string[]>(
    RECENT_SEARCHES_KEY,
    [],
    raw => {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];
    }
  );

  const [recentShows, setRecentShows] = useLocalStorageState<RecentShowEntry[]>(
    RECENT_SHOWS_KEY,
    [],
    raw => {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          item =>
            item &&
            typeof item.id === 'number' &&
            typeof item.name === 'string' &&
            item.name.trim().length > 0
        )
        .map(item => ({
          id: item.id,
          name: item.name.trim(),
          year: item.year || '',
          rating: typeof item.rating === 'number' ? item.rating : 0,
          posterPath: typeof item.posterPath === 'string' ? item.posterPath : '',
          genres: Array.isArray(item.genres) ? item.genres.filter(Boolean) : [],
        }))
        .slice(0, MAX_DETAILED_SHOWS);
    }
  );

  const [pinnedGenres, setPinnedGenres] = useLocalStorageState<string[]>(
    PINNED_GENRES_KEY,
    [],
    raw => {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
        : [];
    }
  );

  const [pinnedShows, setPinnedShows] = useLocalStorageState<number[]>(
    PINNED_SHOWS_KEY,
    [],
    raw => {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map(Number).filter(id => Number.isInteger(id) && id > 0)
        : [];
    }
  );

  const [nameSyncConfig, setNameSyncConfig] = useLocalStorageState<NameSyncConfig>(
    NAME_SYNC_CONFIG_KEY,
    APP_DEFAULTS.nameSyncConfig,
    raw => sanitizeNameSyncConfig(JSON.parse(raw)),
    val => JSON.stringify(sanitizeNameSyncConfig(val))
  );

  const [defaultSources, setDefaultSources] = useLocalStorageState<EpisodeSource[]>(
    DEFAULT_SOURCES_KEY,
    APP_DEFAULTS.defaultSources,
    raw => sanitizeDefaultSources(JSON.parse(raw)),
    val => JSON.stringify(sanitizeDefaultSources(val))
  );

  const [defaultSyncMode, setDefaultSyncMode] = useLocalStorageState<EpisodeSyncMode>(
    DEFAULT_SYNC_MODE_KEY,
    APP_DEFAULTS.defaultSyncMode,
    raw => sanitizeDefaultSyncMode(raw),
    val => sanitizeDefaultSyncMode(val)
  );

  const [manualExternalIds, setManualExternalIds] = useLocalStorageState<ManualExternalIdsMap>(
    MANUAL_EXTERNAL_IDS_KEY,
    {},
    raw => sanitizeManualExternalIdsMap(JSON.parse(raw)),
    val => JSON.stringify(sanitizeManualExternalIdsMap(val))
  );

  const [manualPairings, setManualPairings] = useLocalStorageState<ManualPairingsMap>(
    MANUAL_PAIRINGS_KEY,
    {},
    raw => sanitizeManualPairingsMap(JSON.parse(raw)),
    val => JSON.stringify(sanitizeManualPairingsMap(val))
  );

  const [serverSourcesStatus, setServerSourcesStatus] = useState<ServerSourcesStatus>({
    tmdbConfiguredOnServer: false,
    tvdbConfiguredOnServer: false,
    omdbConfiguredOnServer: false,
  });
  const [serverStatusChecked, setServerStatusChecked] = useState(false);
  const hasTmdbAccess = Boolean(apiKey.trim() || serverSourcesStatus.tmdbConfiguredOnServer);
  const hasTvdbAccess = Boolean(tvdbApiKey.trim() || serverSourcesStatus.tvdbConfiguredOnServer);
  const hasImdbAccess = Boolean(omdbApiKey.trim() || serverSourcesStatus.omdbConfiguredOnServer);
  const [showSourceSettings, setShowSourceSettings] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchResults, setSearchResults] = useState<TmdbShowSummary[]>([]);
  const [movieFallbackResults, setMovieFallbackResults] = useState<TmdbMovieSummary[]>([]);

  const [activeShow, setActiveShow] = useState<TmdbShowDetails | null>(null);
  const activeShowIdRef = useRef<number | null>(null);
  const pendingAutoLoadRef = useRef<{
    show: TmdbShowDetails;
    sources: EpisodeSource[];
    tvdbSeasonType: TvdbSeasonType;
  } | null>(null);
  const initialUrlHandledRef = useRef(false);
  const skipNextHistoryPushRef = useRef(false);
  const [tmdbEpisodes, setTmdbEpisodes] = useState<ClassifiedEpisode[]>([]);
  const [sourceCache, setSourceCache] = useState<Record<string, ClassifiedEpisode[]>>({});
  const [sourceLanguageCache, setSourceLanguageCache] = useState<Record<string, TitleLanguage>>({});
  const [sourceSecondaryLanguageCache, setSourceSecondaryLanguageCache] = useState<
    Record<string, TitleLanguage | undefined>
  >({});
  const [selectedSources, setSelectedSources] = useState<EpisodeSource[]>(defaultSources);
  const [syncMode, setSyncMode] = useState<EpisodeSyncMode>(defaultSyncMode);
  const [tvdbSeasonType, setTvdbSeasonType] = useState<TvdbSeasonType>('default');
  const [sourceLoading, setSourceLoading] = useState<Partial<Record<EpisodeSource, boolean>>>({});
  const [sourceErrors, setSourceErrors] = useState<Partial<Record<EpisodeSource, string>>>({});

  const [isLoadingShow, setIsLoadingShow] = useState(false);

  const [epQuery, setEpQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState('all');
  const [onlyDiffs, setOnlyDiffs] = useState(false);
  const [diffFilter, setDiffFilter] = useState<DiffFilterKind>('all');
  const [collapseEpoch, setCollapseEpoch] = useState(0);
  const [manualExpandedSeasons, setManualExpandedSeasons] = useState<Record<number, boolean>>({});
  const [overviewsExpandedPreference, setOverviewsExpandedPreference] = useState(false);
  const [overviewsEpoch, setOverviewsEpoch] = useState(0);
  const [pendingLink, setPendingLink] = useState<PendingManualLink | null>(null);
  const [activeDiffRowKey, setActiveDiffRowKey] = useState<string | null>(null);
  const [diffNavEpoch, setDiffNavEpoch] = useState(0);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [isDuplicatesModalOpen, setIsDuplicatesModalOpen] = useState(false);
  const stickyTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setManualExpandedSeasons({});
    setIsDuplicatesModalOpen(false);
  }, [collapseEpoch, seasonsCollapsedPreference, activeShow?.id]);

  useEffect(() => {
    setIsHeaderScrolled(false);
    if (!activeShow || isLoadingShow) {
      document.documentElement.style.removeProperty('--sticky-header-offset');
      return;
    }

    let rafId: number | null = null;
    const updateScrolled = () => {
      if (window.innerWidth < 768) {
        setIsHeaderScrolled(prev => (prev ? false : prev));
        return;
      }
      const y = window.scrollY;
      setIsHeaderScrolled(prev => {
        if (!prev && y > 180) return true;
        if (prev && y < 48) return false;
        return prev;
      });
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateScrolled();
      });
    };

    scheduleUpdate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [activeShow, isLoadingShow]);

  useEffect(() => {
    const el = stickyTopRef.current;
    if (!el || !activeShow || isLoadingShow) {
      document.documentElement.style.removeProperty('--sticky-header-offset');
      return;
    }

    const applyHeight = () => {
      const height = el.getBoundingClientRect().height;
      document.documentElement.style.setProperty(
        '--sticky-header-offset',
        `${Math.ceil(height) + 12}px`
      );
    };

    applyHeight();
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        document.documentElement.style.removeProperty('--sticky-header-offset');
      };
    }

    const observer = new ResizeObserver(applyHeight);
    observer.observe(el);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--sticky-header-offset');
    };
  }, [activeShow, isLoadingShow, isHeaderScrolled, onlyDiffs]);

  // Escape handler kept separate so it stays lightweight even when diff navigation updates
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingLink) {
          setPendingLink(null);
          return;
        }
        setShowSourceSettings(prev => (prev ? false : prev));
        return;
      }

      const isModK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      const isSlash =
        e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !isEditable;

      if (isModK || isSlash) {
        const searchEl =
          (document.getElementById('header-show-search-input') as HTMLInputElement | null) ||
          (document.getElementById('show-search-input') as HTMLInputElement | null);
        if (searchEl) {
          e.preventDefault();
          searchEl.focus();
          searchEl.select();
        }
        return;
      }

      const isBareF =
        e.key.toLowerCase() === 'f' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !isEditable &&
        !isDuplicatesModalOpen &&
        !showSourceSettings;
      if (isBareF) {
        const filterEl = document.getElementById('ep-search-input') as HTMLInputElement | null;
        if (filterEl) {
          e.preventDefault();
          filterEl.focus();
          filterEl.select();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDuplicatesModalOpen, pendingLink, showSourceSettings]);

  useEffect(() => {
    fetchServerSourcesStatus()
      .then(status => setServerSourcesStatus(status))
      .catch(() => {})
      .finally(() => setServerStatusChecked(true));
  }, []);

  const addRecentSearch = useCallback(
    (term: string) => {
      const clean = term.trim();
      if (!clean) return;
      setRecentSearches(prev =>
        [clean, ...prev.filter(item => item.toLowerCase() !== clean.toLowerCase())].slice(
          0,
          MAX_RECENT_SEARCHES
        )
      );
    },
    [setRecentSearches]
  );

  const addRecentShow = useCallback(
    (show: TmdbShowSummary) => {
      if (!show || typeof show.id !== 'number') return;
      setRecentShows(prev => {
        const existing = prev.find(item => item.id === show.id);
        const freshGenres = normalizeGenres(show);
        const mergedGenres = freshGenres.length ? freshGenres : existing?.genres || [];
        const year = show.first_air_date
          ? show.first_air_date.slice(0, 4)
          : show.year || existing?.year || '';
        const rating =
          typeof show.vote_average === 'number' && show.vote_average > 0
            ? show.vote_average
            : typeof show.rating === 'number'
              ? show.rating
              : existing?.rating || 0;
        const posterPath = show.poster_path || show.posterPath || existing?.posterPath || '';

        const entry: RecentShowEntry = {
          id: show.id,
          name: (show.name || existing?.name || 'Série sans titre').trim(),
          year,
          rating,
          posterPath,
          genres: mergedGenres,
        };

        return [entry, ...prev.filter(item => item.id !== entry.id)].slice(
          0,
          MAX_DETAILED_SHOWS
        );
      });
    },
    [setRecentShows]
  );

  const openLoadedBundle = useCallback(
    (
      show: TmdbShowDetails,
      rawEpisodes: RawEpisode[],
      urlOverrides?: Partial<ParsedAppUrlState>
    ) => {
      const resolvedLang: TitleLanguage = show.language || primaryLanguage;
      const showWithLang: TmdbShowDetails = { ...show, language: resolvedLang };
      const episodesWithLang = rawEpisodes.map(ep => ({
        ...ep,
        language: ep.language || resolvedLang,
      }));
      const classified = classifyEpisodesWithFinales(episodesWithLang, showWithLang);
      const mergedExternalIds = mergeExternalIds(
        showWithLang.external_ids,
        manualExternalIds[String(showWithLang.id)]
      );
      const nextSources = urlOverrides?.sources?.length ? urlOverrides.sources : defaultSources;
      const nextSyncMode = urlOverrides?.syncMode ?? defaultSyncMode;
      const nextOrder = urlOverrides?.tvdbSeasonType ?? 'default';
      const nextSeason = urlOverrides?.season ?? 'all';
      const nextOnlyDiffs = urlOverrides?.onlyDiffs ?? false;
      const nextDiffFilter: DiffFilterKind = nextOnlyDiffs
        ? (urlOverrides?.diffFilter ?? 'all')
        : 'all';
      const nextQuery = urlOverrides?.query ?? '';

      addRecentShow(showWithLang);
      activeShowIdRef.current = showWithLang.id;
      pendingAutoLoadRef.current = {
        show: { ...showWithLang, external_ids: mergedExternalIds },
        sources: nextSources,
        tvdbSeasonType: nextOrder,
      };
      setActiveShow(showWithLang);
      setTmdbEpisodes(classified);
      setSourceCache({});
      setSourceLanguageCache({});
      setSourceSecondaryLanguageCache({});
      setSelectedSources(nextSources);
      setSyncMode(nextSyncMode);
      setTvdbSeasonType(nextOrder);
      setSourceErrors({});
      setSourceLoading({});
      setEpQuery(nextQuery);
      setSelectedSeason(nextSeason);
      setOnlyDiffs(nextOnlyDiffs);
      setDiffFilter(nextDiffFilter);
      setPendingLink(null);
      setActiveDiffRowKey(null);
      setSearchResults([]);
      setMovieFallbackResults([]);
      setHasSearched(false);
      setErrorMsg('');

      if (typeof window !== 'undefined') {
        const nextSearch = buildAppUrlSearch({
          tvId: showWithLang.id,
          sources: nextSources,
          syncMode: nextSyncMode,
          tvdbSeasonType: nextOrder,
          season: nextSeason,
          onlyDiffs: nextOnlyDiffs,
          diffFilter: nextDiffFilter,
          query: nextQuery,
        });
        const targetUrl = `${window.location.pathname}${nextSearch}`;
        if (skipNextHistoryPushRef.current) {
          skipNextHistoryPushRef.current = false;
          window.history.replaceState({ tvId: showWithLang.id }, '', targetUrl);
        } else if (window.location.search !== nextSearch) {
          window.history.pushState({ tvId: showWithLang.id }, '', targetUrl);
        }
      }
    },
    [addRecentShow, defaultSources, defaultSyncMode, manualExternalIds, primaryLanguage]
  );

  const handleLoadShowById = useCallback(
    async (
      id: number,
      previewShow?: TmdbShowSummary,
      options?: { urlOverrides?: Partial<ParsedAppUrlState>; fromHistory?: boolean }
    ) => {
      setErrorMsg('');

      if (!hasTmdbAccess) {
        setErrorMsg("Entrez votre clé API TMDB dans Paramètres d'abord.");
        setShowSourceSettings(true);
        return;
      }

      if (previewShow) {
        addRecentShow(previewShow);
      }

      if (options?.fromHistory) {
        skipNextHistoryPushRef.current = true;
      }

      setIsLoadingShow(true);
      try {
        const { show, episodes } = await fetchTmdbShowWithEpisodes(
          id,
          apiKey,
          primaryLanguage,
          secondaryLanguage,
          true
        );
        openLoadedBundle(show, episodes, options?.urlOverrides);
      } catch (err) {
        skipNextHistoryPushRef.current = false;
        const message = err instanceof Error ? err.message : 'Erreur lors du chargement TMDB';
        setErrorMsg(message);
      } finally {
        setIsLoadingShow(false);
      }
    },
    [
      apiKey,
      hasTmdbAccess,
      addRecentShow,
      openLoadedBundle,
      primaryLanguage,
      secondaryLanguage,
    ]
  );

  const handleRunSearch = useCallback(
    async (rawQuery: string, options?: { fromHistory?: boolean }) => {
      const q = rawQuery.trim();
      setSearchQuery(rawQuery);
      if (!q) {
        setSearchResults([]);
        setMovieFallbackResults([]);
        setHasSearched(false);
        return;
      }

      const parsed = parseTmdbInput(q);
      if (parsed?.mediaType === 'tv') {
        await handleLoadShowById(parsed.id);
        return;
      }
      if (parsed?.mediaType === 'movie') {
        setErrorMsg(
          `Film TMDB #${parsed.id} détecté — ce navigateur affiche uniquement les épisodes de séries.`
        );
        return;
      }

      if (!hasTmdbAccess) {
        setErrorMsg("Entrez votre clé API TMDB dans Paramètres d'abord.");
        setShowSourceSettings(true);
        return;
      }

      setErrorMsg('');
      addRecentSearch(q);
      setIsSearching(true);
      setHasSearched(true);
      setMovieFallbackResults([]);

      try {
        const results = await searchTmdbShows(q, apiKey, primaryLanguage);
        if (results.length === 1) {
          setIsSearching(false);
          await handleLoadShowById(results[0].id, results[0], {
            fromHistory: options?.fromHistory,
          });
          return;
        }
        activeShowIdRef.current = null;
        pendingAutoLoadRef.current = null;
        setActiveShow(null);
        setSearchResults(results);
        if (!options?.fromHistory && typeof window !== 'undefined') {
          const nextSearch = buildAppUrlSearch({ tvId: null, searchQuery: q });
          const targetUrl = `${window.location.pathname}${nextSearch}`;
          if (window.location.search !== nextSearch) {
            const currentParsed = parseAppUrlState(window.location.search);
            if (!currentParsed.tvId && currentParsed.searchQuery) {
              window.history.replaceState({ searchQuery: q }, '', targetUrl);
            } else {
              window.history.pushState({ searchQuery: q }, '', targetUrl);
            }
          }
        }
        if (results.length === 0) {
          const movies = await searchTmdbMovies(q, apiKey, primaryLanguage).catch(() => []);
          setMovieFallbackResults(movies);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur lors de la recherche TMDB';
        activeShowIdRef.current = null;
        pendingAutoLoadRef.current = null;
        setActiveShow(null);
        setErrorMsg(message);
        setSearchResults([]);
        setMovieFallbackResults([]);
      } finally {
        setIsSearching(false);
      }
    },
    [apiKey, hasTmdbAccess, addRecentSearch, handleLoadShowById, primaryLanguage]
  );

  const handleGoBack = useCallback(
    (fromHistory = false) => {
      activeShowIdRef.current = null;
      pendingAutoLoadRef.current = null;
      setActiveShow(null);
      setTmdbEpisodes([]);
      setSourceCache({});
      setSourceLanguageCache({});
      setSourceSecondaryLanguageCache({});
      setSelectedSources(defaultSources);
      setSyncMode(defaultSyncMode);
      setSourceErrors({});
      setSourceLoading({});
      setSearchResults([]);
      setMovieFallbackResults([]);
      setSearchQuery('');
      setHasSearched(false);
      setEpQuery('');
      setSelectedSeason('all');
      setOnlyDiffs(false);
      setDiffFilter('all');
      setPendingLink(null);
      setActiveDiffRowKey(null);
      setErrorMsg('');
      if (!fromHistory && typeof window !== 'undefined' && window.location.search) {
        window.history.pushState({}, '', window.location.pathname);
      }
    },
    [defaultSources, defaultSyncMode]
  );

  const activeManualOverride = useMemo(
    () => (activeShow ? manualExternalIds[String(activeShow.id)] || null : null),
    [activeShow, manualExternalIds]
  );

  const effectiveExternalIds = useMemo(
    () => (activeShow ? mergeExternalIds(activeShow.external_ids, activeManualOverride) : null),
    [activeManualOverride, activeShow]
  );

  const effectiveActiveShow = useMemo(
    () => (activeShow ? { ...activeShow, external_ids: effectiveExternalIds } : null),
    [activeShow, effectiveExternalIds]
  );

  const loadExternalSource = useCallback(
    async (
      source: EpisodeSource,
      seasonType: TvdbSeasonType,
      options?: {
        force?: boolean;
        showOverride?: TmdbShowDetails;
        primaryLang?: string;
        secondaryLang?: string;
        overrideKeys?: { tvdbApiKey?: string; tvdbPin?: string; omdbApiKey?: string };
      }
    ) => {
      const targetShow = options?.showOverride ?? effectiveActiveShow;
      if (!targetShow || source === 'tmdb') return;
      const showId = targetShow.id;
      const effectivePrimaryLang = options?.primaryLang ?? primaryLanguage;
      const effectiveSecondaryLang = options?.secondaryLang ?? secondaryLanguage;
      const cacheKey =
        source === 'tvdb'
          ? `${showId}:tvdb:${seasonType}:${effectivePrimaryLang}:${effectiveSecondaryLang || 'none'}`
          : `${showId}:imdb`;

      if (!options?.force && !options?.overrideKeys && sourceCache[cacheKey]) {
        setSourceErrors(prev => ({ ...prev, [source]: '' }));
        setSourceLoading(prev => ({ ...prev, [source]: false }));
        return;
      }

      setSourceErrors(prev => ({ ...prev, [source]: '' }));
      setSourceLoading(prev => ({ ...prev, [source]: true }));

      try {
        if (source === 'tvdb') {
          const tvdbId = targetShow.external_ids?.tvdb_id;
          if (!tvdbId) {
            throw new Error('Identifiant TVDB indisponible pour cette série.');
          }
          const result = await fetchTvdbEpisodesViaProxy({
            tvdbId,
            seasonType,
            primaryLang: effectivePrimaryLang,
            secondaryLang: effectiveSecondaryLang || undefined,
            includeSpecials: true,
            apiKey: (options?.overrideKeys?.tvdbApiKey ?? tvdbApiKey) || undefined,
            pin: (options?.overrideKeys?.tvdbPin ?? tvdbPin) || undefined,
          });
          if (activeShowIdRef.current !== showId) return;
          const episodesWithLang = result.episodes.map(ep => ({
            ...ep,
            language: ep.language || result.language,
          }));
          const classified = classifyEpisodesWithFinales(episodesWithLang, {
            status: targetShow.status,
            next_episode_to_air: targetShow.next_episode_to_air,
          });
          setSourceCache(prev => ({ ...prev, [cacheKey]: classified }));
          setSourceLanguageCache(prev => ({ ...prev, [cacheKey]: result.language }));
          setSourceSecondaryLanguageCache(prev => ({
            ...prev,
            [cacheKey]: result.secondaryLanguage,
          }));
        } else {
          const imdbId = targetShow.external_ids?.imdb_id;
          if (!imdbId) {
            throw new Error('Identifiant IMDb indisponible pour cette série.');
          }
          const tmdbSeasons = (targetShow.seasons || [])
            .map(s => s.season_number)
            .filter(n => n > 0);
          const result = await fetchImdbEpisodesViaProxy({
            imdbId,
            seasons: tmdbSeasons,
            apiKey: (options?.overrideKeys?.omdbApiKey ?? omdbApiKey) || undefined,
          });
          if (activeShowIdRef.current !== showId) return;
          const episodesWithLang = result.episodes.map(ep => ({
            ...ep,
            language: ep.language || result.language,
          }));
          const classified = classifyEpisodesWithFinales(episodesWithLang, {
            status: targetShow.status,
            next_episode_to_air: targetShow.next_episode_to_air,
          });
          setSourceCache(prev => ({ ...prev, [cacheKey]: classified }));
          setSourceLanguageCache(prev => ({ ...prev, [cacheKey]: result.language }));
        }
      } catch (err) {
        if (activeShowIdRef.current !== showId) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Impossible de charger les épisodes depuis cette source.';
        setSourceErrors(prev => ({ ...prev, [source]: message }));
      } finally {
        if (activeShowIdRef.current === showId) {
          setSourceLoading(prev => ({ ...prev, [source]: false }));
        }
      }
    },
    [
      effectiveActiveShow,
      omdbApiKey,
      primaryLanguage,
      secondaryLanguage,
      sourceCache,
      tvdbApiKey,
      tvdbPin,
    ]
  );

  const handleSaveManualExternalIds = useCallback(
    (override: ManualExternalIdOverride | null) => {
      if (!activeShow) return;
      const showKey = String(activeShow.id);
      const prevIds = mergeExternalIds(activeShow.external_ids, manualExternalIds[showKey]);
      const nextIds = mergeExternalIds(activeShow.external_ids, override);
      const nextShow: TmdbShowDetails = { ...activeShow, external_ids: nextIds };

      setManualExternalIds(prev => {
        const updated = { ...prev };
        if (override && (override.tvdb_id !== undefined || override.imdb_id !== undefined)) {
          updated[showKey] = override;
        } else {
          delete updated[showKey];
        }
        return updated;
      });

      const tvdbChanged = (prevIds?.tvdb_id ?? null) !== (nextIds?.tvdb_id ?? null);
      const imdbChanged =
        (prevIds?.imdb_id || '').toLowerCase() !== (nextIds?.imdb_id || '').toLowerCase();

      if (tvdbChanged || imdbChanged) {
        const stripMatching = <T,>(rec: Record<string, T>) => {
          const nextRec = { ...rec };
          for (const key of Object.keys(nextRec)) {
            if (tvdbChanged && key.startsWith(`${activeShow.id}:tvdb:`)) {
              delete nextRec[key];
            }
            if (imdbChanged && key === `${activeShow.id}:imdb`) {
              delete nextRec[key];
            }
          }
          return nextRec;
        };
        setSourceCache(stripMatching);
        setSourceLanguageCache(stripMatching);
        setSourceSecondaryLanguageCache(stripMatching);
        setSourceErrors(prev => ({
          ...prev,
          ...(tvdbChanged ? { tvdb: '' } : {}),
          ...(imdbChanged ? { imdb: '' } : {}),
        }));
      }

      if (tvdbChanged && selectedSources.includes('tvdb')) {
        if (nextIds?.tvdb_id) {
          void loadExternalSource('tvdb', tvdbSeasonType, { force: true, showOverride: nextShow });
        } else if (selectedSources.length > 1) {
          setSelectedSources(prev => prev.filter(s => s !== 'tvdb'));
        }
      }

      if (imdbChanged && selectedSources.includes('imdb')) {
        if (nextIds?.imdb_id) {
          void loadExternalSource('imdb', tvdbSeasonType, { force: true, showOverride: nextShow });
        } else if (selectedSources.length > 1) {
          setSelectedSources(prev => prev.filter(s => s !== 'imdb'));
        }
      }
    },
    [
      activeShow,
      loadExternalSource,
      manualExternalIds,
      selectedSources,
      setManualExternalIds,
      tvdbSeasonType,
    ]
  );

  useEffect(() => {
    const pending = pendingAutoLoadRef.current;
    if (!pending || !activeShow || activeShow.id !== pending.show.id) return;
    pendingAutoLoadRef.current = null;
    for (const src of pending.sources) {
      if (src !== 'tmdb') {
        void loadExternalSource(src, pending.tvdbSeasonType, {
          force: true,
          showOverride: pending.show,
        });
      }
    }
  }, [activeShow, loadExternalSource]);

  // Open show (?tv=...) or run search (/?q=... or /?search=...) from initial URL once server status is checked
  useEffect(() => {
    if (!serverStatusChecked || initialUrlHandledRef.current || typeof window === 'undefined') {
      return;
    }
    initialUrlHandledRef.current = true;
    const parsed = parseAppUrlState(window.location.search);
    if (parsed.tvId) {
      void handleLoadShowById(parsed.tvId, undefined, { urlOverrides: parsed, fromHistory: true });
      return;
    }
    if (parsed.searchQuery) {
      void handleRunSearch(parsed.searchQuery, { fromHistory: true });
    }
  }, [handleLoadShowById, handleRunSearch, serverStatusChecked]);

  // Keep URL query params synced with active comparison view
  useEffect(() => {
    if (!activeShow || typeof window === 'undefined') return;
    const nextSearch = buildAppUrlSearch({
      tvId: activeShow.id,
      sources: selectedSources,
      syncMode,
      tvdbSeasonType,
      season: selectedSeason,
      onlyDiffs,
      diffFilter,
      query: epQuery,
    });
    if (window.location.search !== nextSearch) {
      window.history.replaceState(
        { tvId: activeShow.id },
        '',
        `${window.location.pathname}${nextSearch}`
      );
    }
  }, [
    activeShow,
    diffFilter,
    epQuery,
    onlyDiffs,
    selectedSeason,
    selectedSources,
    syncMode,
    tvdbSeasonType,
  ]);

  // Handle browser Back/Forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const parsed = parseAppUrlState(window.location.search);
      if (!parsed.tvId) {
        if (parsed.searchQuery) {
          void handleRunSearch(parsed.searchQuery, { fromHistory: true });
          return;
        }
        handleGoBack(true);
        return;
      }
      if (parsed.tvId !== activeShowIdRef.current) {
        void handleLoadShowById(parsed.tvId, undefined, { urlOverrides: parsed, fromHistory: true });
        return;
      }
      if (parsed.sources) setSelectedSources(parsed.sources);
      if (parsed.syncMode) setSyncMode(parsed.syncMode);
      if (parsed.tvdbSeasonType) setTvdbSeasonType(parsed.tvdbSeasonType);
      const nextSeason = parsed.season ?? 'all';
      setSelectedSeason(nextSeason);
      const nextOnlyDiffs = parsed.onlyDiffs ?? false;
      setOnlyDiffs(nextOnlyDiffs);
      setDiffFilter(nextOnlyDiffs ? (parsed.diffFilter ?? 'all') : 'all');
      setEpQuery(parsed.query ?? '');
      setPendingLink(null);
      setActiveDiffRowKey(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleGoBack, handleLoadShowById, handleRunSearch]);

  const reloadTmdbInPlace = useCallback(
    async (
      showId: number,
      key: string,
      nextPrimaryLang: string,
      nextSecondaryLang: string
    ) => {
      setSourceLoading(prev => ({ ...prev, tmdb: true }));
      setSourceErrors(prev => ({ ...prev, tmdb: '' }));
      try {
        const { show, episodes } = await fetchTmdbShowWithEpisodes(
          showId,
          key,
          nextPrimaryLang,
          nextSecondaryLang,
          true
        );
        if (activeShowIdRef.current !== showId) return;
        const classified = classifyEpisodesWithFinales(episodes, show);
        setActiveShow(show);
        setTmdbEpisodes(classified);
        addRecentShow(show);
      } catch (err) {
        if (activeShowIdRef.current !== showId) return;
        const message = err instanceof Error ? err.message : 'Erreur lors du chargement TMDB';
        setSourceErrors(prev => ({ ...prev, tmdb: message }));
      } finally {
        if (activeShowIdRef.current === showId) {
          setSourceLoading(prev => ({ ...prev, tmdb: false }));
        }
      }
    },
    [addRecentShow]
  );

  const handleToggleSource = useCallback(
    (source: EpisodeSource) => {
      setSelectedSources(prev => {
        const exists = prev.includes(source);
        if (exists) {
          if (prev.length <= 1) return prev;
          setPendingLink(cur => (cur?.source === source ? null : cur));
          return prev.filter(item => item !== source);
        }
        return sortSourcesCanonical([...prev, source]);
      });
      if (!selectedSources.includes(source) && source !== 'tmdb') {
        void loadExternalSource(source, tvdbSeasonType);
      }
    },
    [loadExternalSource, selectedSources, tvdbSeasonType]
  );

  const handleRemoveSource = useCallback((source: EpisodeSource) => {
    setSelectedSources(prev => {
      if (prev.length <= 1) return prev;
      setPendingLink(cur => (cur?.source === source ? null : cur));
      return prev.filter(item => item !== source);
    });
  }, []);

  const handleChangeLanguages = useCallback(
    (next: { primaryLanguage: string; secondaryLanguage: string }) => {
      const cleanPrimary = normalizeLocaleCode(next.primaryLanguage, DEFAULT_PRIMARY_LANGUAGE);
      const rawSecondary = next.secondaryLanguage.trim()
        ? normalizeLocaleCode(next.secondaryLanguage, '')
        : '';
      const cleanSecondary =
        rawSecondary && getBaseLanguageCode(rawSecondary) !== getBaseLanguageCode(cleanPrimary)
          ? rawSecondary
          : '';

      if (cleanPrimary === primaryLanguage && cleanSecondary === secondaryLanguage) return;

      setPrimaryLanguage(cleanPrimary);
      setSecondaryLanguage(cleanSecondary);

      if (!activeShow) return;

      if (hasTmdbAccess) {
        void reloadTmdbInPlace(activeShow.id, apiKey, cleanPrimary, cleanSecondary);
      }
      if (selectedSources.includes('tvdb')) {
        void loadExternalSource('tvdb', tvdbSeasonType, {
          primaryLang: cleanPrimary,
          secondaryLang: cleanSecondary,
        });
      }
    },
    [
      activeShow,
      apiKey,
      hasTmdbAccess,
      loadExternalSource,
      primaryLanguage,
      reloadTmdbInPlace,
      secondaryLanguage,
      selectedSources,
      setPrimaryLanguage,
      setSecondaryLanguage,
      tvdbSeasonType,
    ]
  );

  const handleSaveAllKeys = useCallback(
    (keys: {
      apiKey: string;
      tvdbApiKey: string;
      tvdbPin: string;
      omdbApiKey: string;
    }) => {
      setApiKey(keys.apiKey);
      setTvdbApiKey(keys.tvdbApiKey);
      setTvdbPin(keys.tvdbPin);
      setOmdbApiKey(keys.omdbApiKey);
      setErrorMsg('');
      setSourceCache({});
      setSourceLanguageCache({});
      setSourceSecondaryLanguageCache({});
      setSourceErrors({});
      if (activeShow) {
        if (keys.apiKey.trim() || serverSourcesStatus.tmdbConfiguredOnServer) {
          void reloadTmdbInPlace(activeShow.id, keys.apiKey, primaryLanguage, secondaryLanguage);
        }
        for (const src of selectedSources) {
          if (src !== 'tmdb') {
            void loadExternalSource(src, tvdbSeasonType, {
              force: true,
              overrideKeys: keys,
            });
          }
        }
      }
    },
    [
      activeShow,
      loadExternalSource,
      primaryLanguage,
      reloadTmdbInPlace,
      secondaryLanguage,
      selectedSources,
      serverSourcesStatus.tmdbConfiguredOnServer,
      setApiKey,
      setOmdbApiKey,
      setTvdbApiKey,
      setTvdbPin,
      tvdbSeasonType,
    ]
  );

  const handleTogglePinShow = useCallback(
    (id: number) => {
      setPinnedShows(prev =>
        prev.includes(id) ? prev.filter(item => item !== id) : [id, ...prev]
      );
    },
    [setPinnedShows]
  );

  const handleTogglePinGenre = useCallback(
    (genre: string) => {
      if (!genre || genre === 'Autres') return;
      setPinnedGenres(prev =>
        prev.includes(genre) ? prev.filter(item => item !== genre) : [...prev, genre]
      );
    },
    [setPinnedGenres]
  );

  const handleRemoveShow = useCallback(
    (id: number) => {
      setRecentShows(prev => prev.filter(item => item.id !== id));
      setPinnedShows(prev => prev.filter(item => item !== id));
    },
    [setRecentShows, setPinnedShows]
  );

  const handleClearShows = useCallback(() => {
    setRecentShows([]);
    setPinnedShows([]);
  }, [setRecentShows, setPinnedShows]);

  const hasSecondaryLanguage = Boolean(
    secondaryLanguage &&
      getBaseLanguageCode(secondaryLanguage) !== getBaseLanguageCode(primaryLanguage)
  );

  const effectiveTmdbLanguage = useMemo<TitleLanguage>(
    () => activeShow?.language || primaryLanguage,
    [activeShow?.language, primaryLanguage]
  );

  const effectiveTmdbSecondaryLanguage = useMemo<TitleLanguage | undefined>(
    () => (hasSecondaryLanguage ? secondaryLanguage : undefined),
    [hasSecondaryLanguage, secondaryLanguage]
  );

  const effectiveTmdbEpisodes = useMemo<ClassifiedEpisode[]>(() => {
    if (hasSecondaryLanguage) return tmdbEpisodes;
    return tmdbEpisodes.map(ep =>
      ep.secondaryTitle || ep.secondaryLanguage
        ? { ...ep, secondaryTitle: undefined, secondaryLanguage: undefined }
        : ep
    );
  }, [hasSecondaryLanguage, tmdbEpisodes]);

  const tvdbCacheKey = activeShow
    ? `${activeShow.id}:tvdb:${tvdbSeasonType}:${primaryLanguage}:${hasSecondaryLanguage ? secondaryLanguage : 'none'}`
    : '';

  const episodesBySource = useMemo<Partial<Record<EpisodeSource, ClassifiedEpisode[]>>>(() => {
    if (!activeShow) return {};
    const imdbKey = `${activeShow.id}:imdb`;
    return {
      tmdb: effectiveTmdbEpisodes,
      tvdb: sourceCache[tvdbCacheKey],
      imdb: sourceCache[imdbKey],
    };
  }, [activeShow, effectiveTmdbEpisodes, sourceCache, tvdbCacheKey]);

  const sourceLanguages = useMemo<Partial<Record<EpisodeSource, TitleLanguage>>>(() => {
    if (!activeShow) return {};
    const imdbKey = `${activeShow.id}:imdb`;
    return {
      tmdb: effectiveTmdbLanguage,
      tvdb: sourceLanguageCache[tvdbCacheKey] || primaryLanguage,
      imdb: sourceLanguageCache[imdbKey] || 'en-US',
    };
  }, [
    activeShow,
    effectiveTmdbLanguage,
    primaryLanguage,
    sourceLanguageCache,
    tvdbCacheKey,
  ]);

  const sourceSecondaryLanguages = useMemo<Partial<Record<EpisodeSource, TitleLanguage>>>(() => {
    if (!activeShow) return {};
    const tvdbLoaded = Boolean(sourceLanguageCache[tvdbCacheKey]);
    return {
      tmdb: effectiveTmdbSecondaryLanguage,
      tvdb: tvdbLoaded
        ? sourceSecondaryLanguageCache[tvdbCacheKey]
        : hasSecondaryLanguage
          ? secondaryLanguage
          : undefined,
      imdb: undefined,
    };
  }, [
    activeShow,
    effectiveTmdbSecondaryLanguage,
    hasSecondaryLanguage,
    secondaryLanguage,
    sourceLanguageCache,
    sourceSecondaryLanguageCache,
    tvdbCacheKey,
  ]);

  const loadedSources = useMemo<EpisodeSource[]>(() => {
    return selectedSources.filter(src => {
      if (src === 'tmdb') return Boolean(activeShow && !sourceLoading.tmdb && !sourceErrors.tmdb);
      return Boolean(episodesBySource[src] && !sourceLoading[src] && !sourceErrors[src]);
    });
  }, [activeShow, episodesBySource, selectedSources, sourceErrors, sourceLoading]);

  const episodesCountBySource = useMemo<Partial<Record<EpisodeSource, number>>>(
    () => ({
      tmdb: episodesBySource.tmdb?.length ?? 0,
      tvdb: episodesBySource.tvdb?.length ?? 0,
      imdb: episodesBySource.imdb?.length ?? 0,
    }),
    [episodesBySource]
  );

  const primarySource = selectedSources[0] || 'tmdb';
  const isSingleMode = selectedSources.length === 1;
  const singleSourceEpisodes = episodesBySource[primarySource] || [];

  const regularSeasons = useMemo<TmdbSeasonSummary[]>(() => {
    const seasonSet = new Set<number>();
    for (const src of selectedSources) {
      const eps = episodesBySource[src] || [];
      for (const ep of eps) {
        if (ep.s >= 0) seasonSet.add(ep.s);
      }
    }
    if (seasonSet.size > 0) {
      return Array.from(seasonSet)
        .sort((a, b) => a - b)
        .map(n => ({ season_number: n }));
    }
    return (activeShow?.seasons || []).filter(s => s.season_number >= 0);
  }, [activeShow, episodesBySource, selectedSources]);

  // Keep selectedSeason valid when switching sources/orders
  useEffect(() => {
    if (selectedSeason === 'all') return;
    const stillExists = regularSeasons.some(s => String(s.season_number) === selectedSeason);
    if (!stillExists) {
      setSelectedSeason('all');
    }
  }, [regularSeasons, selectedSeason]);

  const singleFilterResult = useMemo(
    () =>
      filterEpisodes(singleSourceEpisodes, {
        query: epQuery,
        season: selectedSeason,
        onlyFinales: false,
      }),
    [epQuery, selectedSeason, singleSourceEpisodes]
  );

  const activeManualPairings = useMemo(
    () => (activeShow ? manualPairings[String(activeShow.id)] || null : null),
    [activeShow, manualPairings]
  );

  const hasManualPairings = Boolean(
    activeManualPairings &&
      (activeManualPairings.pairings.length > 0 || activeManualPairings.detached.length > 0)
  );

  const updateActiveShowManualPairings = useCallback(
    (updater: (current: typeof activeManualPairings) => NonNullable<typeof activeManualPairings>) => {
      if (!activeShow) return;
      const showKey = String(activeShow.id);
      setManualPairings(prev => {
        const nextShow = updater(prev[showKey] || null);
        const updated = { ...prev };
        if (nextShow.pairings.length > 0 || nextShow.detached.length > 0) {
          updated[showKey] = nextShow;
        } else {
          delete updated[showKey];
        }
        return updated;
      });
    },
    [activeShow, setManualPairings]
  );

  const handleCompleteLink = useCallback(
    (target: { source: EpisodeSource; epKey: string }) => {
      if (!pendingLink || pendingLink.source === target.source) {
        setPendingLink(null);
        return;
      }
      updateActiveShowManualPairings(current =>
        upsertManualPairing(current ?? undefined, { source: pendingLink.source, epKey: pendingLink.epKey }, target)
      );
      setPendingLink(null);
    },
    [pendingLink, updateActiveShowManualPairings]
  );

  const handleDetachCell = useCallback(
    (row: { cells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>> }, source: EpisodeSource, ep: ClassifiedEpisode) => {
      const epKey = episodeStableKey(ep);
      updateActiveShowManualPairings(current =>
        detachEpisodeFromRow(current ?? undefined, row.cells, source, epKey)
      );
      setPendingLink(cur => (cur && cur.source === source && cur.epKey === epKey ? null : cur));
    },
    [updateActiveShowManualPairings]
  );

  const handleRestoreDetached = useCallback(
    (source: EpisodeSource, ep: ClassifiedEpisode) => {
      updateActiveShowManualPairings(current =>
        restoreEpisodeAutoMatch(current ?? undefined, source, episodeStableKey(ep))
      );
    },
    [updateActiveShowManualPairings]
  );

  const handleResetManualPairings = useCallback(() => {
    if (!activeShow) return;
    const showKey = String(activeShow.id);
    setPendingLink(null);
    setManualPairings(prev => {
      if (!prev[showKey]) return prev;
      const next = { ...prev };
      delete next[showKey];
      return next;
    });
  }, [activeShow, setManualPairings]);

  const comparisonResult = useMemo(
    () =>
      alignEpisodesAcrossSources({
        sources: selectedSources,
        episodesBySource,
        loadedSources,
        syncMode,
        query: epQuery,
        season: selectedSeason,
        nameSyncConfig,
        manualPairings: activeManualPairings,
      }),
    [
      activeManualPairings,
      epQuery,
      episodesBySource,
      loadedSources,
      nameSyncConfig,
      selectedSeason,
      selectedSources,
      syncMode,
    ]
  );

  const forceExpandRegular = epQuery.trim() !== '' || selectedSeason !== 'all' || onlyDiffs;
  const forceExpandSpecials = epQuery.trim() !== '' || selectedSeason === '0';
  const isSeason0Expanded =
    0 in manualExpandedSeasons ? manualExpandedSeasons[0] : forceExpandSpecials;

  const handleToggleSeason = useCallback(
    (season: number) => {
      setManualExpandedSeasons(prev => {
        const defaultExpanded =
          season === 0
            ? forceExpandSpecials
            : forceExpandRegular || !seasonsCollapsedPreference;
        const current = season in prev ? prev[season] : defaultExpanded;
        return { ...prev, [season]: !current };
      });
    },
    [forceExpandRegular, forceExpandSpecials, seasonsCollapsedPreference]
  );

  const handleExpandSeason = useCallback((season: number) => {
    setManualExpandedSeasons(prev =>
      prev[season] === true ? prev : { ...prev, [season]: true }
    );
  }, []);

  const effectiveDiffRows = useMemo(
    () =>
      comparisonResult.groupedBySeason
        .filter(group => isSeason0Expanded || group.season !== 0)
        .flatMap(group => group.rows),
    [comparisonResult.groupedBySeason, isSeason0Expanded]
  );

  const effectiveDiffRowsCount = useMemo(
    () => effectiveDiffRows.filter(row => row.diffs.hasAnyDiff).length,
    [effectiveDiffRows]
  );

  const diffBreakdown = useMemo(
    () => countDiffBreakdown(effectiveDiffRows),
    [effectiveDiffRows]
  );

  const displayedComparisonGroups = useMemo(() => {
    if (!onlyDiffs) return comparisonResult.groupedBySeason;
    return comparisonResult.groupedBySeason
      .filter(group => isSeason0Expanded || group.season !== 0)
      .map(group => ({
        ...group,
        rows: group.rows.filter(row => rowMatchesDiffFilter(row, diffFilter)),
      }))
      .filter(group => group.rows.length > 0);
  }, [comparisonResult.groupedBySeason, diffFilter, isSeason0Expanded, onlyDiffs]);

  const displayedComparisonRowCount = useMemo(
    () => displayedComparisonGroups.reduce((sum, g) => sum + g.rows.length, 0),
    [displayedComparisonGroups]
  );

  const diffNavRowKeys = useMemo(() => {
    if (isSingleMode || loadedSources.length < 2) return [];
    const keys: string[] = [];
    for (const group of displayedComparisonGroups) {
      if (!isSeason0Expanded && group.season === 0) continue;
      for (const row of group.rows) {
        if (onlyDiffs || row.diffs.hasAnyDiff) {
          keys.push(row.key);
        }
      }
    }
    return keys;
  }, [displayedComparisonGroups, isSeason0Expanded, isSingleMode, loadedSources.length, onlyDiffs]);

  const activeDiffIndex = useMemo(() => {
    if (!activeDiffRowKey) return -1;
    return diffNavRowKeys.indexOf(activeDiffRowKey);
  }, [activeDiffRowKey, diffNavRowKeys]);

  const handleNavigateDiff = useCallback(
    (direction: 'prev' | 'next') => {
      if (diffNavRowKeys.length === 0) return;
      let nextIndex: number;
      if (activeDiffIndex === -1) {
        nextIndex = direction === 'next' ? 0 : diffNavRowKeys.length - 1;
      } else if (direction === 'next') {
        nextIndex = (activeDiffIndex + 1) % diffNavRowKeys.length;
      } else {
        nextIndex = (activeDiffIndex - 1 + diffNavRowKeys.length) % diffNavRowKeys.length;
      }
      setActiveDiffRowKey(diffNavRowKeys[nextIndex]);
      setDiffNavEpoch(e => e + 1);
    },
    [activeDiffIndex, diffNavRowKeys]
  );

  // Keyboard shortcuts for navigating between diffs: Alt+ArrowDown/Up or bare J/K
  useEffect(() => {
    if (!activeShow || isSingleMode || diffNavRowKeys.length === 0 || showSourceSettings) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleNavigateDiff('next');
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleNavigateDiff('prev');
          return;
        }
      }
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (isEditable || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const lower = e.key.toLowerCase();
      if (lower === 'j') {
        e.preventDefault();
        handleNavigateDiff('next');
      } else if (lower === 'k') {
        e.preventDefault();
        handleNavigateDiff('prev');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeShow, diffNavRowKeys.length, handleNavigateDiff, isSingleMode, showSourceSettings]);

  const shareUrl = useMemo(() => {
    if (!activeShow || typeof window === 'undefined') return '';
    const search = buildAppUrlSearch({
      tvId: activeShow.id,
      sources: selectedSources,
      syncMode,
      tvdbSeasonType,
      season: selectedSeason,
      onlyDiffs,
      diffFilter,
      query: epQuery,
    });
    return `${window.location.origin}${window.location.pathname}${search}`;
  }, [
    activeShow,
    diffFilter,
    epQuery,
    onlyDiffs,
    selectedSeason,
    selectedSources,
    syncMode,
    tvdbSeasonType,
  ]);

  const handleExportBackup = useCallback(() => {
    const payload = buildAppBackupPayload({
      primaryLanguage,
      secondaryLanguage,
      seasonsCollapsedPreference,
      defaultSources,
      defaultSyncMode,
      nameSyncConfig,
      pinnedShows,
      pinnedGenres,
      recentSearches,
      recentShows,
      manualExternalIds,
      manualPairings,
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerTextDownload(
      `episode-browser-backup-${dateStamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  }, [
    defaultSources,
    defaultSyncMode,
    manualExternalIds,
    manualPairings,
    nameSyncConfig,
    pinnedGenres,
    pinnedShows,
    primaryLanguage,
    recentSearches,
    recentShows,
    seasonsCollapsedPreference,
    secondaryLanguage,
  ]);

  const handleImportBackup = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      const { payload, error } = parseAppBackupPayload(rawJson);
      if (error || !payload) {
        return { ok: false, message: error || 'Import impossible.' };
      }
      if (payload.primaryLanguage !== undefined) setPrimaryLanguage(payload.primaryLanguage);
      if (payload.secondaryLanguage !== undefined) setSecondaryLanguage(payload.secondaryLanguage);
      if (payload.seasonsCollapsedPreference !== undefined) {
        setSeasonsCollapsedPreference(payload.seasonsCollapsedPreference);
      }
      if (payload.defaultSources !== undefined) setDefaultSources(payload.defaultSources);
      if (payload.defaultSyncMode !== undefined) setDefaultSyncMode(payload.defaultSyncMode);
      if (payload.nameSyncConfig !== undefined) setNameSyncConfig(payload.nameSyncConfig);
      if (payload.pinnedShows !== undefined) setPinnedShows(payload.pinnedShows);
      if (payload.pinnedGenres !== undefined) setPinnedGenres(payload.pinnedGenres);
      if (payload.recentSearches !== undefined) setRecentSearches(payload.recentSearches);
      if (payload.recentShows !== undefined) setRecentShows(payload.recentShows);
      if (payload.manualExternalIds !== undefined) {
        setManualExternalIds(payload.manualExternalIds);
      }
      if (payload.manualPairings !== undefined) {
        setManualPairings(payload.manualPairings);
      }
      return { ok: true, message: 'Sauvegarde importée avec succès.' };
    },
    [
      setDefaultSources,
      setDefaultSyncMode,
      setManualExternalIds,
      setManualPairings,
      setNameSyncConfig,
      setPinnedGenres,
      setPinnedShows,
      setPrimaryLanguage,
      setRecentSearches,
      setRecentShows,
      setSeasonsCollapsedPreference,
      setSecondaryLanguage,
    ]
  );

  const getGroupsForExport = useCallback(() => {
    return isSingleMode
      ? singleFilterResult.groupedBySeason.map(group => ({
          season: group.season,
          rows: group.episodes.map(ep => ({
            key: `${group.season}:${ep.e}`,
            sortSeason: ep.s,
            sortEpisode: ep.e,
            cells: { [primarySource]: ep },
            diffs: {
              hasMissing: false,
              hasNumberMismatch: false,
              hasTitleMismatch: false,
              hasDateMismatch: false,
              hasFinaleMismatch: false,
              hasAnyDiff: false,
            },
          })),
        }))
      : displayedComparisonGroups;
  }, [displayedComparisonGroups, isSingleMode, primarySource, singleFilterResult.groupedBySeason]);

  const handleExportCsv = useCallback(() => {
    if (!activeShow) return;
    const safeName = (activeShow.name || `show-${activeShow.id}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const csv = `\uFEFF${buildComparisonCsv(selectedSources, getGroupsForExport())}`;
    triggerTextDownload(
      `${safeName || `show-${activeShow.id}`}-episodes.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  }, [activeShow, getGroupsForExport, selectedSources]);

  const handleCopyMarkdown = useCallback(async (): Promise<boolean> => {
    if (!activeShow) return false;
    const md = buildComparisonMarkdown(
      activeShow.name || `Série #${activeShow.id}`,
      selectedSources,
      getGroupsForExport(),
      { onlyDiffs }
    );
    try {
      await navigator.clipboard.writeText(md);
      return true;
    } catch {
      return false;
    }
  }, [activeShow, getGroupsForExport, onlyDiffs, selectedSources]);

  const headerEpisodeCount = useMemo(() => {
    const sourceEpisodes = isSingleMode
      ? singleSourceEpisodes
      : selectedSources.includes('tmdb')
        ? episodesBySource.tmdb ?? []
        : loadedSources[0]
          ? episodesBySource[loadedSources[0]] ?? []
          : [];
    const regularCount = sourceEpisodes.filter(ep => ep.s > 0).length;
    return regularCount > 0 ? regularCount : sourceEpisodes.length;
  }, [episodesBySource, isSingleMode, loadedSources, selectedSources, singleSourceEpisodes]);

  const countLabel = useMemo(() => {
    const seasonText = selectedSeason === '0' ? 'Saison 0 (Spéciaux)' : `Saison ${selectedSeason}`;
    if (isSingleMode) {
      if (sourceLoading[primarySource]) return 'Chargement...';
      if (sourceErrors[primarySource]) return 'Source indisponible';
      const scopeLabel =
        selectedSeason === 'all'
          ? `${singleSourceEpisodes.length} épisodes`
          : `${singleFilterResult.seasonScopedCount} épisodes (${seasonText})`;
      if (epQuery.trim()) {
        return `${singleFilterResult.filtered.length} résultat${singleFilterResult.filtered.length !== 1 ? 's' : ''} sur ${scopeLabel}`;
      }
      return scopeLabel;
    }

    const totalRows = comparisonResult.allRowsCount;
    const shownRows = displayedComparisonRowCount;
    const diffCount = effectiveDiffRowsCount;
    const baseLabel = onlyDiffs
      ? `${shownRows} écart${shownRows !== 1 ? 's' : ''} affiché${shownRows !== 1 ? 's' : ''}`
      : epQuery.trim()
        ? `${shownRows} ligne${shownRows !== 1 ? 's' : ''} sur ${comparisonResult.seasonScopedCount}`
        : selectedSeason === 'all'
          ? `${totalRows} ligne${totalRows !== 1 ? 's' : ''} alignée${totalRows !== 1 ? 's' : ''}`
          : `${shownRows} ligne${shownRows !== 1 ? 's' : ''} (${seasonText})`;

    if (!onlyDiffs && loadedSources.length >= 2 && diffCount > 0) {
      return `${baseLabel} · ${diffCount} écart${diffCount > 1 ? 's' : ''}`;
    }
    return baseLabel;
  }, [
    comparisonResult.allRowsCount,
    comparisonResult.seasonScopedCount,
    effectiveDiffRowsCount,
    displayedComparisonRowCount,
    epQuery,
    isSingleMode,
    loadedSources.length,
    onlyDiffs,
    primarySource,
    selectedSeason,
    singleFilterResult.filtered.length,
    singleFilterResult.seasonScopedCount,
    singleSourceEpisodes.length,
    sourceErrors,
    sourceLoading,
  ]);

  const duplicatesBySource = useMemo(
    () =>
      detectDuplicatesAcrossSources(selectedSources, episodesBySource, {
        includeSpecials: isSingleMode ? selectedSeason === '0' : isSeason0Expanded,
      }),
    [episodesBySource, isSeason0Expanded, isSingleMode, selectedSeason, selectedSources]
  );

  const duplicateGroupsCount = useMemo(
    () =>
      selectedSources.reduce((sum, src) => sum + (duplicatesBySource[src]?.length ?? 0), 0),
    [duplicatesBySource, selectedSources]
  );

  const handleJumpToDuplicateEpisode = useCallback(
    (source: EpisodeSource, ep: ClassifiedEpisode) => {
      setIsDuplicatesModalOpen(false);
      if (epQuery.trim() !== '') setEpQuery('');
      if (isSingleMode) {
        if (ep.s === 0 || seasonsCollapsedPreference) {
          setSelectedSeason(String(ep.s));
        } else if (selectedSeason !== 'all' && selectedSeason !== String(ep.s)) {
          setSelectedSeason('all');
        }
      } else {
        if (selectedSeason !== 'all' && selectedSeason !== String(ep.s)) {
          setSelectedSeason('all');
        }
        if (onlyDiffs) {
          setOnlyDiffs(false);
          setDiffFilter('all');
        }
        handleExpandSeason(ep.s);
      }

      window.setTimeout(() => {
        const selector = isSingleMode
          ? `#ep-${CSS.escape(ep.code)}`
          : `[data-source="${CSS.escape(source)}"][data-episode-code="${CSS.escape(ep.code)}"]`;
        const el =
          document.querySelector(selector) ||
          document.querySelector(`[data-season-section="${ep.s}"]`);
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('ring-2', 'ring-[#01b4e4]', 'ring-offset-2', 'ring-offset-[#0d0d10]');
          window.setTimeout(() => {
            el.classList.remove(
              'ring-2',
              'ring-[#01b4e4]',
              'ring-offset-2',
              'ring-offset-[#0d0d10]'
            );
          }, 1600);
        }
      }, 90);
    },
    [
      epQuery,
      handleExpandSeason,
      isSingleMode,
      onlyDiffs,
      seasonsCollapsedPreference,
      selectedSeason,
    ]
  );

  const seasonNavItems = useMemo<SeasonNavItem[]>(() => {
    if (!activeShow || isLoadingShow) return [];
    if (isSingleMode) {
      return singleFilterResult.groupedBySeason.map(({ season, episodes }) => ({
        season,
        label: `S${season}`,
        fullLabel: season === 0 ? 'Saison 0 (Spéciaux)' : `Saison ${season}`,
        count: episodes.length,
        unitLabel: 'épisode',
        diffCount: 0,
      }));
    }
    return displayedComparisonGroups.map(({ season, rows }) => {
      const defaultExpanded =
        season === 0 ? forceExpandSpecials : forceExpandRegular || !seasonsCollapsedPreference;
      const isExpanded =
        season in manualExpandedSeasons ? manualExpandedSeasons[season] : defaultExpanded;
      const diffCount =
        season === 0 && !isExpanded ? 0 : rows.filter(r => r.diffs.hasAnyDiff).length;
      return {
        season,
        label: `S${season}`,
        fullLabel: season === 0 ? 'Saison 0 (Spéciaux)' : `Saison ${season}`,
        count: rows.length,
        unitLabel: 'ligne',
        diffCount,
        isCollapsed: !isExpanded,
      };
    });
  }, [
    activeShow,
    displayedComparisonGroups,
    forceExpandRegular,
    forceExpandSpecials,
    isLoadingShow,
    isSingleMode,
    manualExpandedSeasons,
    seasonsCollapsedPreference,
    singleFilterResult.groupedBySeason,
  ]);

  const isCleanHomeView =
    !activeShow && !isLoadingShow && !isSearching && !hasSearched && searchQuery.trim() === '';

  const mainContainerWidthClass =
    activeShow && selectedSources.length >= 3
      ? 'max-w-[1440px]'
      : activeShow && selectedSources.length === 2
        ? 'max-w-7xl'
        : 'max-w-6xl';

  return (
    <div className="min-h-screen bg-[#0d0d10] text-[#e6e7ef]">
      <Header
        apiKey={apiKey}
        tvdbApiKey={tvdbApiKey}
        tvdbPin={tvdbPin}
        omdbApiKey={omdbApiKey}
        primaryLanguage={primaryLanguage}
        secondaryLanguage={secondaryLanguage}
        onChangeLanguages={handleChangeLanguages}
        defaultSources={defaultSources}
        onChangeDefaultSources={next => setDefaultSources(sanitizeDefaultSources(next))}
        defaultSyncMode={defaultSyncMode}
        onChangeDefaultSyncMode={next => setDefaultSyncMode(sanitizeDefaultSyncMode(next))}
        nameSyncConfig={nameSyncConfig}
        onChangeNameSyncConfig={next => setNameSyncConfig(sanitizeNameSyncConfig(next))}
        onSaveAllKeys={handleSaveAllKeys}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        serverSourcesStatus={serverSourcesStatus}
        showSourceSettings={showSourceSettings}
        onToggleSourceSettings={setShowSourceSettings}
        onGoHome={() => handleGoBack()}
        containerWidthClass={mainContainerWidthClass}
        headerSearch={
          activeShow ? (
            <ShowSearchBar
              compact
              query={searchQuery}
              onQueryChange={val => {
                setSearchQuery(val);
                if (!val.trim()) {
                  setHasSearched(false);
                  setSearchResults([]);
                  setMovieFallbackResults([]);
                }
              }}
              onSearch={rawQuery => {
                void handleRunSearch(rawQuery);
              }}
              isSearching={isSearching}
              onSelectShow={show => {
                setSearchQuery('');
                void handleLoadShowById(show.id, show);
              }}
              onSelectShowById={id => {
                setSearchQuery('');
                void handleLoadShowById(id);
              }}
              apiKey={apiKey}
              tmdbConfiguredOnServer={serverSourcesStatus.tmdbConfiguredOnServer}
              primaryLanguage={primaryLanguage}
              recentShows={recentShows}
              recentSearches={recentSearches}
            />
          ) : undefined
        }
      />

      <main className={`${mainContainerWidthClass} mx-auto px-4 sm:px-6 py-6 space-y-5 transition-[max-width]`}>
        {errorMsg && (
          <div
            role="alert"
            className="bg-red-500/10 border border-red-500/35 rounded-xl px-4 py-3 text-sm text-red-300"
          >
            {errorMsg}
          </div>
        )}

        {isLoadingShow && (
          <div className="py-16 text-center text-sm text-[#8e90a6]" role="status">
            <div className="inline-block w-6 h-6 border-2 border-[#2c2c38] border-t-[#01b4e4] rounded-full animate-spin mb-2" />
            <div>Chargement des épisodes...</div>
          </div>
        )}

        {!activeShow && !isLoadingShow && (
          <>
            <ShowSearchView
              query={searchQuery}
              onQueryChange={val => {
                setSearchQuery(val);
                if (!val.trim()) {
                  setHasSearched(false);
                  setSearchResults([]);
                  setMovieFallbackResults([]);
                }
              }}
              onSearch={handleRunSearch}
              isSearching={isSearching}
              hasSearched={hasSearched}
              results={searchResults}
              movieFallbackResults={movieFallbackResults}
              onSelectShow={show => handleLoadShowById(show.id, show)}
              onSelectShowById={id => handleLoadShowById(id)}
              apiKey={apiKey}
              tmdbConfiguredOnServer={serverSourcesStatus.tmdbConfiguredOnServer}
              primaryLanguage={primaryLanguage}
              recentShows={recentShows}
              recentSearches={recentSearches}
            />

            <HistoryPanels
              mode={isCleanHomeView ? 'detailed' : 'compact'}
              recentSearches={recentSearches}
              recentShows={recentShows}
              pinnedShows={pinnedShows}
              pinnedGenres={pinnedGenres}
              onRunSearch={term => {
                setSearchQuery(term);
                handleRunSearch(term);
              }}
              onRemoveSearch={term =>
                setRecentSearches(prev => prev.filter(item => item !== term))
              }
              onClearSearches={() => setRecentSearches([])}
              onSelectShowById={id => handleLoadShowById(id)}
              onRemoveShow={handleRemoveShow}
              onClearShows={handleClearShows}
              onTogglePinShow={handleTogglePinShow}
              onTogglePinGenre={handleTogglePinGenre}
            />
          </>
        )}

        {activeShow && !isLoadingShow && (
          <div className={`space-y-4 ${seasonNavItems.length >= 2 ? 'lg:pr-14 2xl:pr-0' : ''}`}>
            <HistoryPanels
              mode="compact"
              recentSearches={recentSearches}
              recentShows={recentShows}
              pinnedShows={pinnedShows}
              pinnedGenres={pinnedGenres}
              onRunSearch={term => {
                handleGoBack();
                setSearchQuery(term);
                handleRunSearch(term);
              }}
              onRemoveSearch={term =>
                setRecentSearches(prev => prev.filter(item => item !== term))
              }
              onClearSearches={() => setRecentSearches([])}
              onSelectShowById={id => handleLoadShowById(id)}
              onRemoveShow={handleRemoveShow}
              onClearShows={handleClearShows}
              onTogglePinShow={handleTogglePinShow}
              onTogglePinGenre={handleTogglePinGenre}
            />

            <div
              ref={stickyTopRef}
              className={`space-y-2.5 md:sticky md:top-0 md:z-20 transition-[background-color,border-color,padding] duration-150 ${
                isHeaderScrolled
                  ? 'md:bg-[#0d0d10]/95 md:backdrop-blur-md md:pt-2 md:pb-2.5 md:border-b md:border-[#272732]/90'
                  : ''
              }`}
            >
              <ShowHeaderCard
                show={
                  hasSecondaryLanguage
                    ? { ...(effectiveActiveShow || activeShow), language: effectiveTmdbLanguage }
                    : {
                        ...(effectiveActiveShow || activeShow),
                        language: effectiveTmdbLanguage,
                        secondaryName: undefined,
                      }
                }
                tmdbExternalIds={activeShow.external_ids}
                manualOverride={activeManualOverride}
                onSaveManualExternalIds={handleSaveManualExternalIds}
                hasTvdbAccess={hasTvdbAccess}
                tvdbApiKey={tvdbApiKey}
                tvdbPin={tvdbPin}
                hasImdbAccess={hasImdbAccess}
                omdbApiKey={omdbApiKey}
                shareUrl={shareUrl}
                totalEpisodes={headerEpisodeCount}
                selectedSources={selectedSources}
                sourceLanguages={sourceLanguages}
                sourceSecondaryLanguages={sourceSecondaryLanguages}
                tvdbSeasonType={tvdbSeasonType}
                compact={isHeaderScrolled}
              />

              <EpisodeControls
              query={epQuery}
              onQueryChange={val => setEpQuery(val)}
              onClearQuery={() => setEpQuery('')}
              selectedSeason={selectedSeason}
              onSeasonChange={val => setSelectedSeason(val)}
              seasons={regularSeasons}
              seasonsCollapsedPreference={seasonsCollapsedPreference}
              onExpandAll={() => {
                setSeasonsCollapsedPreference(false);
                setCollapseEpoch(e => e + 1);
              }}
              onCollapseAll={() => {
                setSeasonsCollapsedPreference(true);
                setCollapseEpoch(e => e + 1);
              }}
              overviewsExpandedPreference={overviewsExpandedPreference}
              onToggleOverviews={() => {
                setOverviewsExpandedPreference(prev => !prev);
                setOverviewsEpoch(e => e + 1);
              }}
              countLabel={countLabel}
              selectedSources={selectedSources}
              onToggleSource={handleToggleSource}
              sourceLanguages={sourceLanguages}
              sourceSecondaryLanguages={sourceSecondaryLanguages}
              syncMode={syncMode}
              onSyncModeChange={setSyncMode}
              hasTvdbId={Boolean(effectiveExternalIds?.tvdb_id)}
              hasImdbId={Boolean(effectiveExternalIds?.imdb_id)}
              tvdbSeasonType={tvdbSeasonType}
              onTvdbSeasonTypeChange={nextOrder => {
                setTvdbSeasonType(nextOrder);
                if (selectedSources.includes('tvdb')) {
                  void loadExternalSource('tvdb', nextOrder);
                }
              }}
              onlyDiffs={onlyDiffs}
              onToggleOnlyDiffs={() =>
                setOnlyDiffs(prev => {
                  const next = !prev;
                  if (!next) setDiffFilter('all');
                  return next;
                })
              }
              diffFilter={diffFilter}
              onDiffFilterChange={setDiffFilter}
              diffBreakdown={diffBreakdown}
              diffRowsCount={effectiveDiffRowsCount}
              diffNavCount={diffNavRowKeys.length}
              activeDiffIndex={activeDiffIndex}
              onNavigateDiff={handleNavigateDiff}
              canExportCsv={
                isSingleMode
                  ? singleFilterResult.filtered.length > 0
                  : displayedComparisonRowCount > 0
              }
              onExportCsv={handleExportCsv}
              onCopyMarkdown={handleCopyMarkdown}
              duplicateGroupsCount={duplicateGroupsCount}
              onOpenDuplicatesModal={() => setIsDuplicatesModalOpen(true)}
              />
            </div>

            {isSingleMode ? (
              <EpisodeList
                showId={activeShow.id}
                activeSource={primarySource}
                tvdbId={effectiveExternalIds?.tvdb_id}
                imdbId={effectiveExternalIds?.imdb_id}
                providerPrimaryLanguage={sourceLanguages[primarySource] || primaryLanguage}
                groupedBySeason={singleFilterResult.groupedBySeason}
                query={epQuery}
                forceExpandAll={epQuery.trim() !== '' || selectedSeason !== 'all'}
                seasonsCollapsedPreference={seasonsCollapsedPreference}
                collapseEpoch={collapseEpoch}
                overviewsExpandedPreference={overviewsExpandedPreference}
                overviewsEpoch={overviewsEpoch}
                isLoadingSource={Boolean(sourceLoading[primarySource])}
                sourceError={sourceErrors[primarySource] || ''}
                onOpenSourceSettings={() => setShowSourceSettings(true)}
                onFallbackToTmdb={() => {
                  setSelectedSources(['tmdb']);
                }}
                onResetFilters={() => {
                  setEpQuery('');
                  setSelectedSeason('all');
                }}
              />
            ) : (
              <EpisodeComparisonList
                showId={activeShow.id}
                selectedSources={selectedSources}
                tvdbId={effectiveExternalIds?.tvdb_id}
                imdbId={effectiveExternalIds?.imdb_id}
                tvdbSeasonType={tvdbSeasonType}
                syncMode={syncMode}
                groupedBySeason={displayedComparisonGroups}
                episodesCountBySource={episodesCountBySource}
                sourceLanguages={sourceLanguages}
                sourceSecondaryLanguages={sourceSecondaryLanguages}
                sourceLoading={sourceLoading}
                sourceErrors={sourceErrors}
                query={epQuery}
                forceExpandAll={forceExpandRegular}
                forceExpandSpecials={forceExpandSpecials}
                seasonsCollapsedPreference={seasonsCollapsedPreference}
                manualExpanded={manualExpandedSeasons}
                onToggleSeason={handleToggleSeason}
                onExpandSeason={handleExpandSeason}
                overviewsExpandedPreference={overviewsExpandedPreference}
                overviewsEpoch={overviewsEpoch}
                activeDiffRowKey={activeDiffRowKey}
                activeDiffIndex={activeDiffIndex}
                diffNavCount={diffNavRowKeys.length}
                diffNavEpoch={diffNavEpoch}
                onNavigateDiff={handleNavigateDiff}
                pendingLink={pendingLink}
                hasManualPairings={hasManualPairings}
                onStartLink={setPendingLink}
                onCompleteLink={handleCompleteLink}
                onCancelLink={() => setPendingLink(null)}
                onDetachCell={handleDetachCell}
                onRestoreDetached={handleRestoreDetached}
                onResetManualPairings={handleResetManualPairings}
                onRemoveSource={handleRemoveSource}
                onRetrySource={src => {
                  if (src === 'tmdb' && hasTmdbAccess) {
                    void reloadTmdbInPlace(
                      activeShow.id,
                      apiKey,
                      primaryLanguage,
                      secondaryLanguage
                    );
                  } else {
                    void loadExternalSource(src, tvdbSeasonType, { force: true });
                  }
                }}
                onOpenSourceSettings={() => setShowSourceSettings(true)}
                onResetFilters={() => {
                  setEpQuery('');
                  setSelectedSeason('all');
                  setOnlyDiffs(false);
                  setDiffFilter('all');
                  setActiveDiffRowKey(null);
                }}
              />
            )}

            <SeasonNavigator items={seasonNavItems} />

            <DuplicateEpisodesModal
              isOpen={isDuplicatesModalOpen}
              onClose={() => setIsDuplicatesModalOpen(false)}
              showId={activeShow.id}
              showTitle={activeShow.name || 'Série'}
              tvdbId={effectiveExternalIds?.tvdb_id}
              imdbId={effectiveExternalIds?.imdb_id}
              selectedSources={selectedSources}
              duplicatesBySource={duplicatesBySource}
              isSeason0Ignored={!(isSingleMode ? selectedSeason === '0' : isSeason0Expanded)}
              onJumpToEpisode={handleJumpToDuplicateEpisode}
            />
          </div>
        )}
      </main>
    </div>
  );
}
