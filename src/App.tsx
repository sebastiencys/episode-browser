import { useCallback, useMemo, useState } from 'react';
import { EpisodeControls } from './components/EpisodeControls';
import { EpisodeList } from './components/EpisodeList';
import { Header } from './components/Header';
import { HistoryPanels } from './components/HistoryPanels';
import { ShowHeaderCard } from './components/ShowHeaderCard';
import { ShowSearchView } from './components/ShowSearchView';
import { findDemoShowById, type DemoShowBundle } from './data/demoShows';
import { useLocalStorageState } from './hooks/useLocalStorageState';
import { fetchTmdbShowWithEpisodes, searchTmdbShows } from './services/tmdbApi';
import type {
  ClassifiedEpisode,
  RecentShowEntry,
  TmdbShowDetails,
  TmdbShowSummary,
} from './types/tmdb';
import { filterEpisodes, normalizeGenres } from './utils/episodeSearch';
import { classifyEpisodesWithFinales } from './utils/finaleDetector';

const STORAGE_KEY = 'tmdb_api_key';
const COLLAPSED_STORAGE_KEY = 'tmdb_seasons_collapsed';
const RECENT_SEARCHES_KEY = 'tmdb_recent_searches';
const RECENT_SHOWS_KEY = 'tmdb_recent_shows';
const PINNED_GENRES_KEY = 'tmdb_pinned_genres';
const PINNED_SHOWS_KEY = 'tmdb_pinned_shows';

const MAX_RECENT_SEARCHES = 8;
const MAX_DETAILED_SHOWS = 24;

export default function App() {
  const [apiKey, setApiKey] = useLocalStorageState<string>(
    STORAGE_KEY,
    '',
    raw => raw,
    val => val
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

  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchResults, setSearchResults] = useState<TmdbShowSummary[]>([]);

  const [activeShow, setActiveShow] = useState<TmdbShowDetails | null>(null);
  const [allEpisodes, setAllEpisodes] = useState<ClassifiedEpisode[]>([]);
  const [isLoadingShow, setIsLoadingShow] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const [epQuery, setEpQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState('all');
  const [collapseEpoch, setCollapseEpoch] = useState(0);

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
      rawEpisodes: Parameters<typeof classifyEpisodesWithFinales>[0],
      demo: boolean
    ) => {
      const classified = classifyEpisodesWithFinales(rawEpisodes, show);
      addRecentShow(show);
      setActiveShow(show);
      setAllEpisodes(classified);
      setIsDemoMode(demo);
      setEpQuery('');
      setSelectedSeason('all');
      setSearchResults([]);
      setHasSearched(false);
      setErrorMsg('');
    },
    [addRecentShow]
  );

  const handleLoadDemoShow = useCallback(
    (bundle: DemoShowBundle) => {
      openLoadedBundle(bundle.show, bundle.episodes, true);
    },
    [openLoadedBundle]
  );

  const handleLoadShowById = useCallback(
    async (id: number, previewShow?: TmdbShowSummary) => {
      setErrorMsg('');
      const demoFallback = findDemoShowById(id);

      if (!apiKey && demoFallback) {
        handleLoadDemoShow(demoFallback);
        return;
      }

      if (!apiKey) {
        setErrorMsg("Entrez votre clé API TMDB d'abord.");
        return;
      }

      if (previewShow) {
        addRecentShow(previewShow);
      }

      setIsLoadingShow(true);
      try {
        const { show, episodes } = await fetchTmdbShowWithEpisodes(id, apiKey);
        openLoadedBundle(show, episodes, false);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur lors du chargement TMDB';
        setErrorMsg(message);
      } finally {
        setIsLoadingShow(false);
      }
    },
    [apiKey, addRecentShow, handleLoadDemoShow, openLoadedBundle]
  );

  const handleRunSearch = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      setSearchQuery(rawQuery);
      if (!q) {
        setSearchResults([]);
        setHasSearched(false);
        return;
      }

      if (!apiKey) {
        setErrorMsg("Entrez votre clé API TMDB d'abord.");
        return;
      }

      setErrorMsg('');
      addRecentSearch(q);
      setIsSearching(true);
      setHasSearched(true);

      try {
        const results = await searchTmdbShows(q, apiKey);
        if (results.length === 1) {
          setIsSearching(false);
          await handleLoadShowById(results[0].id, results[0]);
          return;
        }
        setSearchResults(results);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur lors de la recherche TMDB';
        setErrorMsg(message);
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    },
    [apiKey, addRecentSearch, handleLoadShowById]
  );

  const handleGoBack = useCallback(() => {
    setActiveShow(null);
    setAllEpisodes([]);
    setIsDemoMode(false);
    setSearchResults([]);
    setSearchQuery('');
    setHasSearched(false);
    setEpQuery('');
    setSelectedSeason('all');
    setErrorMsg('');
  }, []);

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

  const regularSeasons = useMemo(
    () => (activeShow?.seasons || []).filter(s => s.season_number > 0),
    [activeShow]
  );

  const { seasonScopedCount, filtered, groupedBySeason } = useMemo(
    () =>
      filterEpisodes(allEpisodes, {
        query: epQuery,
        season: selectedSeason,
        onlyFinales: false,
      }),
    [allEpisodes, epQuery, selectedSeason]
  );

  const countLabel = useMemo(() => {
    const scopeLabel =
      selectedSeason === 'all'
        ? `${allEpisodes.length} épisodes`
        : `${seasonScopedCount} épisodes (Saison ${selectedSeason})`;
    if (epQuery.trim()) {
      return `${filtered.length} résultat${filtered.length !== 1 ? 's' : ''} sur ${scopeLabel}`;
    }
    return scopeLabel;
  }, [allEpisodes.length, epQuery, filtered.length, seasonScopedCount, selectedSeason]);

  const isCleanHomeView =
    !activeShow && !isLoadingShow && !isSearching && !hasSearched && searchQuery.trim() === '';

  return (
    <div className="min-h-screen bg-[#0d0d10] text-[#e6e7ef]">
      <Header
        apiKey={apiKey}
        onSaveApiKey={key => {
          setApiKey(key);
          setErrorMsg('');
        }}
        onGoHome={handleGoBack}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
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
                }
              }}
              onSearch={handleRunSearch}
              isSearching={isSearching}
              hasSearched={hasSearched}
              results={searchResults}
              onSelectShow={show => handleLoadShowById(show.id, show)}
              onSelectDemoShow={handleLoadDemoShow}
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
              show={activeShow}
              totalEpisodes={allEpisodes.length}
              isDemoMode={isDemoMode}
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
            />

            <EpisodeList
              showId={activeShow.id}
              groupedBySeason={groupedBySeason}
              query={epQuery}
              forceExpandAll={epQuery.trim() !== '' || selectedSeason !== 'all'}
              seasonsCollapsedPreference={seasonsCollapsedPreference}
              collapseEpoch={collapseEpoch}
              onResetFilters={() => {
                setEpQuery('');
                setSelectedSeason('all');
              }}
            />
          </div>
        )}
      </main>
    </div>
  );
}
