import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EpisodeComparisonList } from './components/EpisodeComparisonList';
import { EpisodeControls } from './components/EpisodeControls';
import { EpisodeList } from './components/EpisodeList';
import { Header } from './components/Header';
import { HistoryPanels } from './components/HistoryPanels';
import { ShowHeaderCard } from './components/ShowHeaderCard';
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
import { filterEpisodes, normalizeGenres } from './utils/episodeSearch';
import {
  alignEpisodesAcrossSources,
  DEFAULT_NAME_SYNC_CONFIG,
  sanitizeNameSyncConfig,
  sortSourcesCanonical,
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
import { parseTmdbInput } from './utils/tmdbInputParser';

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

const VALID_SOURCES: EpisodeSource[] = ['tmdb', 'tvdb', 'imdb'];
const VALID_SYNC_MODES: EpisodeSyncMode[] = ['numbering', 'name', 'date'];

function sanitizeDefaultSources(raw: unknown): EpisodeSource[] {
  if (!Array.isArray(raw)) return ['tmdb'];
  const filtered = raw.filter(
    (s): s is EpisodeSource =>
      typeof s === 'string' && VALID_SOURCES.includes(s as EpisodeSource)
  );
  const sorted = sortSourcesCanonical(filtered);
  return sorted.length > 0 ? sorted : ['tmdb'];
}

function sanitizeDefaultSyncMode(raw: unknown): EpisodeSyncMode {
  return typeof raw === 'string' && VALID_SYNC_MODES.includes(raw as EpisodeSyncMode)
    ? (raw as EpisodeSyncMode)
    : 'numbering';
}

const MAX_RECENT_SEARCHES = 8;
const MAX_DETAILED_SHOWS = 24;

function getDefaultSecondaryLanguage(): string {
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
    DEFAULT_PRIMARY_LANGUAGE,
    raw => normalizeLocaleCode(raw, DEFAULT_PRIMARY_LANGUAGE),
    val => normalizeLocaleCode(val, DEFAULT_PRIMARY_LANGUAGE)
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
      false,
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
    DEFAULT_NAME_SYNC_CONFIG,
    raw => sanitizeNameSyncConfig(JSON.parse(raw)),
    val => JSON.stringify(sanitizeNameSyncConfig(val))
  );

  const [defaultSources, setDefaultSources] = useLocalStorageState<EpisodeSource[]>(
    DEFAULT_SOURCES_KEY,
    ['tmdb'],
    raw => sanitizeDefaultSources(JSON.parse(raw)),
    val => JSON.stringify(sanitizeDefaultSources(val))
  );

  const [defaultSyncMode, setDefaultSyncMode] = useLocalStorageState<EpisodeSyncMode>(
    DEFAULT_SYNC_MODE_KEY,
    'numbering',
    raw => sanitizeDefaultSyncMode(raw),
    val => sanitizeDefaultSyncMode(val)
  );

  const [manualExternalIds, setManualExternalIds] = useLocalStorageState<ManualExternalIdsMap>(
    MANUAL_EXTERNAL_IDS_KEY,
    {},
    raw => sanitizeManualExternalIdsMap(JSON.parse(raw)),
    val => JSON.stringify(sanitizeManualExternalIdsMap(val))
  );

  const [serverSourcesStatus, setServerSourcesStatus] = useState<ServerSourcesStatus>({
    tvdbConfiguredOnServer: false,
    omdbConfiguredOnServer: false,
  });
  const [showSourceSettings, setShowSourceSettings] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchResults, setSearchResults] = useState<TmdbShowSummary[]>([]);
  const [movieFallbackResults, setMovieFallbackResults] = useState<TmdbMovieSummary[]>([]);

  const [activeShow, setActiveShow] = useState<TmdbShowDetails | null>(null);
  const activeShowIdRef = useRef<number | null>(null);
  const pendingAutoLoadRef = useRef<TmdbShowDetails | null>(null);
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
  const [collapseEpoch, setCollapseEpoch] = useState(0);

  useEffect(() => {
    fetchServerSourcesStatus()
      .then(status => setServerSourcesStatus(status))
      .catch(() => {});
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
    (show: TmdbShowDetails, rawEpisodes: RawEpisode[]) => {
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
      addRecentShow(showWithLang);
      activeShowIdRef.current = showWithLang.id;
      pendingAutoLoadRef.current = { ...showWithLang, external_ids: mergedExternalIds };
      setActiveShow(showWithLang);
      setTmdbEpisodes(classified);
      setSourceCache({});
      setSourceLanguageCache({});
      setSourceSecondaryLanguageCache({});
      setSelectedSources(defaultSources);
      setSyncMode(defaultSyncMode);
      setTvdbSeasonType('default');
      setSourceErrors({});
      setSourceLoading({});
      setEpQuery('');
      setSelectedSeason('all');
      setSearchResults([]);
      setMovieFallbackResults([]);
      setHasSearched(false);
      setErrorMsg('');
    },
    [addRecentShow, defaultSources, defaultSyncMode, manualExternalIds, primaryLanguage]
  );

  const handleLoadShowById = useCallback(
    async (id: number, previewShow?: TmdbShowSummary) => {
      setErrorMsg('');

      if (!apiKey) {
        setErrorMsg("Entrez votre clé API TMDB dans Paramètres d'abord.");
        setShowSourceSettings(true);
        return;
      }

      if (previewShow) {
        addRecentShow(previewShow);
      }

      setIsLoadingShow(true);
      try {
        const { show, episodes } = await fetchTmdbShowWithEpisodes(
          id,
          apiKey,
          primaryLanguage,
          secondaryLanguage
        );
        openLoadedBundle(show, episodes);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur lors du chargement TMDB';
        setErrorMsg(message);
      } finally {
        setIsLoadingShow(false);
      }
    },
    [
      apiKey,
      addRecentShow,
      openLoadedBundle,
      primaryLanguage,
      secondaryLanguage,
    ]
  );

  const handleRunSearch = useCallback(
    async (rawQuery: string) => {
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

      if (!apiKey) {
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
          await handleLoadShowById(results[0].id, results[0]);
          return;
        }
        setSearchResults(results);
        if (results.length === 0) {
          const movies = await searchTmdbMovies(q, apiKey, primaryLanguage).catch(() => []);
          setMovieFallbackResults(movies);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur lors de la recherche TMDB';
        setErrorMsg(message);
        setSearchResults([]);
        setMovieFallbackResults([]);
      } finally {
        setIsSearching(false);
      }
    },
    [apiKey, addRecentSearch, handleLoadShowById, primaryLanguage]
  );

  const handleGoBack = useCallback(() => {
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
    setErrorMsg('');
  }, [defaultSources, defaultSyncMode]);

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
    const show = pendingAutoLoadRef.current;
    if (!show || !activeShow || activeShow.id !== show.id) return;
    pendingAutoLoadRef.current = null;
    for (const src of defaultSources) {
      if (src !== 'tmdb') {
        void loadExternalSource(src, 'default', { force: true, showOverride: show });
      }
    }
  }, [activeShow, defaultSources, loadExternalSource]);

  const reloadTmdbInPlace = useCallback(
    async (showId: number, key: string, nextPrimaryLang: string, nextSecondaryLang: string) => {
      setSourceLoading(prev => ({ ...prev, tmdb: true }));
      setSourceErrors(prev => ({ ...prev, tmdb: '' }));
      try {
        const { show, episodes } = await fetchTmdbShowWithEpisodes(
          showId,
          key,
          nextPrimaryLang,
          nextSecondaryLang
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

      if (apiKey) {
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
        if (keys.apiKey) {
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
        if (ep.s > 0) seasonSet.add(ep.s);
      }
    }
    if (seasonSet.size > 0) {
      return Array.from(seasonSet)
        .sort((a, b) => a - b)
        .map(n => ({ season_number: n }));
    }
    return (activeShow?.seasons || []).filter(s => s.season_number > 0);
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
      }),
    [
      epQuery,
      episodesBySource,
      loadedSources,
      nameSyncConfig,
      selectedSeason,
      selectedSources,
      syncMode,
    ]
  );

  const headerEpisodeCount = useMemo(() => {
    if (isSingleMode) return singleSourceEpisodes.length;
    if (selectedSources.includes('tmdb')) return episodesBySource.tmdb?.length ?? 0;
    const firstLoaded = loadedSources[0];
    return firstLoaded ? episodesBySource[firstLoaded]?.length ?? 0 : 0;
  }, [episodesBySource, isSingleMode, loadedSources, selectedSources, singleSourceEpisodes.length]);

  const countLabel = useMemo(() => {
    if (isSingleMode) {
      if (sourceLoading[primarySource]) return 'Chargement...';
      if (sourceErrors[primarySource]) return 'Source indisponible';
      const scopeLabel =
        selectedSeason === 'all'
          ? `${singleSourceEpisodes.length} épisodes`
          : `${singleFilterResult.seasonScopedCount} épisodes (Saison ${selectedSeason})`;
      if (epQuery.trim()) {
        return `${singleFilterResult.filtered.length} résultat${singleFilterResult.filtered.length !== 1 ? 's' : ''} sur ${scopeLabel}`;
      }
      return scopeLabel;
    }

    const totalRows = comparisonResult.allRowsCount;
    const shownRows = comparisonResult.filteredRows.length;
    const diffCount = comparisonResult.diffRowsCount;
    const baseLabel = epQuery.trim()
      ? `${shownRows} ligne${shownRows !== 1 ? 's' : ''} sur ${comparisonResult.seasonScopedCount}`
      : selectedSeason === 'all'
        ? `${totalRows} ligne${totalRows !== 1 ? 's' : ''} alignée${totalRows !== 1 ? 's' : ''}`
        : `${shownRows} ligne${shownRows !== 1 ? 's' : ''} (Saison ${selectedSeason})`;

    if (loadedSources.length >= 2 && diffCount > 0) {
      return `${baseLabel} · ${diffCount} écart${diffCount > 1 ? 's' : ''}`;
    }
    return baseLabel;
  }, [
    comparisonResult.allRowsCount,
    comparisonResult.diffRowsCount,
    comparisonResult.filteredRows.length,
    comparisonResult.seasonScopedCount,
    epQuery,
    isSingleMode,
    loadedSources.length,
    primarySource,
    selectedSeason,
    singleFilterResult.filtered.length,
    singleFilterResult.seasonScopedCount,
    singleSourceEpisodes.length,
    sourceErrors,
    sourceLoading,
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
        serverSourcesStatus={serverSourcesStatus}
        showSourceSettings={showSourceSettings}
        onToggleSourceSettings={setShowSourceSettings}
        onGoHome={handleGoBack}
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
          <div className="space-y-4">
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
              totalEpisodes={headerEpisodeCount}
              selectedSources={selectedSources}
              sourceLanguages={sourceLanguages}
              sourceSecondaryLanguages={sourceSecondaryLanguages}
              tvdbSeasonType={tvdbSeasonType}
              onBack={handleGoBack}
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
            />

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
                groupedBySeason={comparisonResult.groupedBySeason}
                episodesCountBySource={episodesCountBySource}
                sourceLanguages={sourceLanguages}
                sourceSecondaryLanguages={sourceSecondaryLanguages}
                sourceLoading={sourceLoading}
                sourceErrors={sourceErrors}
                query={epQuery}
                forceExpandAll={epQuery.trim() !== '' || selectedSeason !== 'all'}
                seasonsCollapsedPreference={seasonsCollapsedPreference}
                collapseEpoch={collapseEpoch}
                onRemoveSource={handleRemoveSource}
                onRetrySource={src => {
                  if (src === 'tmdb' && apiKey) {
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
                }}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
