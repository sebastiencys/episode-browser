import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  ExternalLink,
  Film,
  History,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { POSTER_THUMB, searchTmdbShows } from '../services/tmdbApi';
import type { RecentShowEntry, TmdbShowSummary } from '../types/tmdb';
import {
  filterAndRankTmdbSuggestions,
  filterHistorySuggestions,
  normalizeTmdbSearchQuery,
  parseTmdbInput,
} from '../utils/tmdbInputParser';

const AUTOCOMPLETE_INTERVAL_MS = 2000;
const AUTOCOMPLETE_INITIAL_DELAY_MS = 250;

function getCompletedWordPrefix(trimmedQuery: string): string {
  const lastSpaceIdx = trimmedQuery.lastIndexOf(' ');
  if (lastSpaceIdx <= 0) return '';
  return trimmedQuery.slice(0, lastSpaceIdx).trim();
}

type AutocompleteItem =
  | { kind: 'history_show'; key: string; show: RecentShowEntry }
  | { kind: 'history_search'; key: string; term: string }
  | { kind: 'tmdb_show'; key: string; show: TmdbShowSummary };

export function ResultPoster({
  posterPath,
  title,
  compact = false,
}: {
  posterPath?: string | null;
  title: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const sizeClass = compact ? 'w-7 h-[42px]' : 'w-10 h-[60px]';

  if (!posterPath || failed) {
    return (
      <div
        className={`${sizeClass} rounded bg-[#1e1e27] border border-[#2c2c38] flex items-center justify-center text-[#6f7187] shrink-0`}
        aria-hidden="true"
      >
        <Film className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      </div>
    );
  }

  return (
    <img
      src={POSTER_THUMB + posterPath}
      alt={`Affiche de ${title}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} object-cover rounded bg-[#1e1e27] border border-[#2c2c38] shrink-0`}
    />
  );
}

interface ShowSearchBarProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSearch: (rawQuery: string) => void;
  isSearching: boolean;
  onSelectShow: (show: TmdbShowSummary) => void;
  onSelectShowById: (id: number) => void;
  apiKey: string;
  tmdbConfiguredOnServer?: boolean;
  primaryLanguage: string;
  recentShows: RecentShowEntry[];
  recentSearches: string[];
  compact?: boolean;
}

export function ShowSearchBar({
  query,
  onQueryChange,
  onSearch,
  isSearching,
  onSelectShow,
  onSelectShowById,
  apiKey,
  tmdbConfiguredOnServer = false,
  primaryLanguage,
  recentShows,
  recentSearches,
  compact = false,
}: ShowSearchBarProps) {
  const hasTmdbAuth = Boolean(apiKey.trim() || tmdbConfiguredOnServer);
  const [isFocused, setIsFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [liveSuggestions, setLiveSuggestions] = useState<TmdbShowSummary[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [lastFetchedPrefix, setLastFetchedPrefix] = useState('');
  const [hasFetchedForQuery, setHasFetchedForQuery] = useState(false);
  const [suggestionError, setSuggestionError] = useState('');

  const suggestionCacheRef = useRef<Map<string, TmdbShowSummary[]>>(new Map());
  const requestSeqRef = useRef(0);
  const lastFetchAtRef = useRef(0);
  const lastFetchedPrefixRef = useRef('');
  const liveSuggestionsRef = useRef<TmdbShowSummary[]>([]);

  const inputId = compact ? 'header-show-search-input' : 'show-search-input';
  const listboxId = compact ? 'header-show-search-autocomplete' : 'show-search-autocomplete';

  const parsedTmdb = useMemo(() => parseTmdbInput(query), [query]);
  const trimmedQuery = useMemo(() => query.trim().replace(/\s+/g, ' '), [query]);

  const historyMatches = useMemo(() => {
    if (parsedTmdb) return { shows: [], searches: [] };
    return filterHistorySuggestions(query, recentShows, recentSearches);
  }, [parsedTmdb, query, recentSearches, recentShows]);

  const dedupedLiveSuggestions = useMemo(() => {
    if (parsedTmdb || !trimmedQuery) return [];
    const seenIds = new Set(historyMatches.shows.map(s => s.id));
    const withoutHistory = liveSuggestions.filter(show => !seenIds.has(show.id));
    const isExactFetch =
      normalizeTmdbSearchQuery(lastFetchedPrefix.trim()).toLowerCase() ===
      normalizeTmdbSearchQuery(trimmedQuery).toLowerCase();
    return filterAndRankTmdbSuggestions(withoutHistory, query, 6, isExactFetch);
  }, [historyMatches.shows, lastFetchedPrefix, liveSuggestions, parsedTmdb, query, trimmedQuery]);

  useEffect(() => {
    if (!trimmedQuery) {
      requestSeqRef.current += 1;
      liveSuggestionsRef.current = [];
      lastFetchedPrefixRef.current = '';
      setLiveSuggestions([]);
      setLastFetchedPrefix('');
      setHasFetchedForQuery(false);
      setSuggestionError('');
      setIsLoadingSuggestions(false);
      return;
    }

    if (!hasTmdbAuth || parsedTmdb || trimmedQuery.length < 2) {
      setHasFetchedForQuery(false);
      setSuggestionError('');
      setIsLoadingSuggestions(false);
      return;
    }

    const lowerQuery = normalizeTmdbSearchQuery(trimmedQuery).toLowerCase();
    if (lowerQuery === normalizeTmdbSearchQuery(lastFetchedPrefixRef.current).toLowerCase()) {
      setHasFetchedForQuery(true);
      setSuggestionError('');
      return;
    }

    const cacheKey = `${primaryLanguage}::${lowerQuery}`;
    const cached = suggestionCacheRef.current.get(cacheKey);
    if (cached) {
      if (cached.length > 0) {
        liveSuggestionsRef.current = cached;
        lastFetchedPrefixRef.current = trimmedQuery;
        setLiveSuggestions(cached);
        setLastFetchedPrefix(trimmedQuery);
        setHasFetchedForQuery(true);
        setSuggestionError('');
        setIsLoadingSuggestions(false);
        return;
      }

      const prevPrefix = lastFetchedPrefixRef.current;
      const keepPrev =
        Boolean(prevPrefix) &&
        lowerQuery.startsWith(normalizeTmdbSearchQuery(prevPrefix).toLowerCase()) &&
        filterAndRankTmdbSuggestions(liveSuggestionsRef.current, trimmedQuery, 6).length > 0;
      if (keepPrev) {
        setHasFetchedForQuery(true);
        setSuggestionError('');
        setIsLoadingSuggestions(false);
        return;
      }

      const wordPrefix = getCompletedWordPrefix(trimmedQuery);
      if (wordPrefix) {
        const prefixCached = suggestionCacheRef.current.get(
          `${primaryLanguage}::${normalizeTmdbSearchQuery(wordPrefix).toLowerCase()}`
        );
        if (
          prefixCached &&
          filterAndRankTmdbSuggestions(prefixCached, trimmedQuery, 6).length > 0
        ) {
          liveSuggestionsRef.current = prefixCached;
          lastFetchedPrefixRef.current = wordPrefix;
          setLiveSuggestions(prefixCached);
          setLastFetchedPrefix(wordPrefix);
          setHasFetchedForQuery(true);
          setSuggestionError('');
          setIsLoadingSuggestions(false);
          return;
        }
      }

      liveSuggestionsRef.current = [];
      lastFetchedPrefixRef.current = trimmedQuery;
      setLiveSuggestions([]);
      setLastFetchedPrefix(trimmedQuery);
      setHasFetchedForQuery(true);
      setSuggestionError('');
      setIsLoadingSuggestions(false);
      return;
    }

    setHasFetchedForQuery(false);
    setSuggestionError('');

    const elapsed = Date.now() - lastFetchAtRef.current;
    const delay =
      elapsed >= AUTOCOMPLETE_INTERVAL_MS
        ? AUTOCOMPLETE_INITIAL_DELAY_MS
        : AUTOCOMPLETE_INTERVAL_MS - elapsed;

    const timer = window.setTimeout(() => {
      const seq = ++requestSeqRef.current;
      lastFetchAtRef.current = Date.now();
      setIsLoadingSuggestions(true);

      const applyResults = (items: TmdbShowSummary[], sourceQuery: string) => {
        liveSuggestionsRef.current = items;
        lastFetchedPrefixRef.current = sourceQuery;
        setLiveSuggestions(items);
        setLastFetchedPrefix(sourceQuery);
        setHasFetchedForQuery(true);
        setSuggestionError('');
      };

      const run = async () => {
        const items = await searchTmdbShows(trimmedQuery, apiKey, primaryLanguage);
        if (requestSeqRef.current !== seq) return;
        suggestionCacheRef.current.set(cacheKey, items);

        if (items.length > 0) {
          applyResults(items, trimmedQuery);
          return;
        }

        const prevPrefix = lastFetchedPrefixRef.current;
        const canKeepPrev =
          Boolean(prevPrefix) &&
          lowerQuery.startsWith(normalizeTmdbSearchQuery(prevPrefix).toLowerCase()) &&
          filterAndRankTmdbSuggestions(liveSuggestionsRef.current, trimmedQuery, 6).length > 0;
        if (canKeepPrev) {
          setHasFetchedForQuery(true);
          setSuggestionError('');
          return;
        }

        const wordPrefix = getCompletedWordPrefix(trimmedQuery);
        if (wordPrefix && wordPrefix.length >= 2) {
          const prefixCacheKey = `${primaryLanguage}::${normalizeTmdbSearchQuery(wordPrefix).toLowerCase()}`;
          let prefixItems = suggestionCacheRef.current.get(prefixCacheKey);
          if (!prefixItems) {
            prefixItems = await searchTmdbShows(wordPrefix, apiKey, primaryLanguage);
            if (requestSeqRef.current !== seq) return;
            suggestionCacheRef.current.set(prefixCacheKey, prefixItems);
          }
          if (filterAndRankTmdbSuggestions(prefixItems, trimmedQuery, 6).length > 0) {
            applyResults(prefixItems, wordPrefix);
            return;
          }
        }

        applyResults([], trimmedQuery);
      };

      run()
        .catch(err => {
          if (requestSeqRef.current !== seq) return;
          const message =
            err instanceof Error && err.message.trim()
              ? err.message
              : 'Impossible de joindre TMDB pour les suggestions.';
          setSuggestionError(message);
          setHasFetchedForQuery(true);
        })
        .finally(() => {
          if (requestSeqRef.current === seq) {
            setIsLoadingSuggestions(false);
          }
        });
    }, delay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [apiKey, hasTmdbAuth, parsedTmdb, primaryLanguage, trimmedQuery]);

  const flatItems = useMemo<AutocompleteItem[]>(() => {
    const items: AutocompleteItem[] = [];
    for (const show of historyMatches.shows) {
      items.push({ kind: 'history_show', key: `hs-${show.id}`, show });
    }
    for (const term of historyMatches.searches) {
      items.push({ kind: 'history_search', key: `hq-${term}`, term });
    }
    for (const show of dedupedLiveSuggestions) {
      items.push({ kind: 'tmdb_show', key: `ts-${show.id}`, show });
    }
    return items;
  }, [dedupedLiveSuggestions, historyMatches.searches, historyMatches.shows]);

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [flatItems.length, query]);

  const showEmptyOrErrorState =
    hasTmdbAuth &&
    !isLoadingSuggestions &&
    hasFetchedForQuery &&
    trimmedQuery.length >= 2 &&
    flatItems.length === 0;

  const showDropdown =
    isFocused &&
    !parsedTmdb &&
    (flatItems.length > 0 ||
      (isLoadingSuggestions && trimmedQuery.length > 0) ||
      showEmptyOrErrorState);

  const activateItem = (item: AutocompleteItem) => {
    setIsFocused(false);
    setHighlightedIndex(-1);
    if (item.kind === 'history_show') {
      onSelectShowById(item.show.id);
    } else if (item.kind === 'history_search') {
      onQueryChange(item.term);
      onSearch(item.term);
    } else {
      onSelectShow(item.show);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown || flatItems.length === 0) {
      if (e.key === 'Escape') {
        setIsFocused(false);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev + 1) % flatItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev <= 0 ? flatItems.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsFocused(false);
      setHighlightedIndex(-1);
    } else if (e.key === 'Enter' && highlightedIndex >= 0 && highlightedIndex < flatItems.length) {
      e.preventDefault();
      activateItem(flatItems[highlightedIndex]);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setIsFocused(false);
    setHighlightedIndex(-1);
    if (parsedTmdb?.mediaType === 'tv') {
      onSelectShowById(parsedTmdb.id);
      return;
    }
    if (parsedTmdb?.mediaType === 'movie') {
      return;
    }
    onSearch(query);
  };

  let runningIndex = -1;

  return (
    <div className={compact ? 'relative w-full' : 'space-y-2'}>
      <form
        onSubmit={handleSubmit}
        className={compact ? 'flex items-center gap-1.5 w-full' : 'flex flex-col sm:flex-row gap-2.5'}
      >
        <div className="relative flex-1 min-w-0">
          <Search
            className={`text-[#777990] absolute top-1/2 -translate-y-1/2 pointer-events-none ${
              compact ? 'w-3.5 h-3.5 left-3' : 'w-4 h-4 left-3.5'
            }`}
            aria-hidden="true"
          />
          <input
            id={inputId}
            type="text"
            value={query}
            onChange={e => {
              onQueryChange(e.target.value);
              setIsFocused(true);
            }}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onKeyDown={handleKeyDown}
            role="combobox"
            aria-expanded={showDropdown}
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-label="Rechercher une série ou saisir un ID TMDB"
            title="Rechercher une série (raccourci : / ou Ctrl+K)"
            placeholder={
              compact
                ? 'Rechercher une série ou ID TMDB...'
                : 'Rechercher une série ou coller un lien/ID TMDB (ex : tv/136315-the-bear)...'
            }
            autoComplete="off"
            className={`w-full border rounded-lg text-[#e6e7ef] placeholder:text-[#6c6e84] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors ${
              compact
                ? 'bg-[#0d0d10] pl-8 pr-14 py-1.5 text-sm'
                : 'bg-[#141418] pl-10 pr-16 py-2.5 text-[15px]'
            } ${
              parsedTmdb?.mediaType === 'tv'
                ? 'border-[#90cea1]/65 focus:border-[#90cea1]'
                : parsedTmdb?.mediaType === 'movie'
                  ? 'border-amber-400/65 focus:border-amber-400'
                  : 'border-[#2c2c38] focus:border-[#01b4e4]'
            }`}
          />

          <div
            className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-1 ${
              compact ? 'right-2' : 'right-2.5 gap-1.5'
            }`}
          >
            {query.length > 0 ? (
              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => {
                  requestSeqRef.current += 1;
                  liveSuggestionsRef.current = [];
                  lastFetchedPrefixRef.current = '';
                  onQueryChange('');
                  setLiveSuggestions([]);
                  setLastFetchedPrefix('');
                  setHasFetchedForQuery(false);
                  setSuggestionError('');
                  setHighlightedIndex(-1);
                }}
                aria-label="Effacer la recherche"
                className="p-1 rounded text-[#8e90a6] hover:text-[#e6e7ef] hover:bg-[#23232e] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 rounded border border-[#2c2c38] bg-[#1a1a22] text-[10px] font-mono font-semibold text-[#7e819a] pointer-events-none select-none"
              >
                /
              </kbd>
            )}
            {parsedTmdb?.mediaType === 'tv' && (
              <Check
                data-testid="tmdb-tv-valid-tick"
                className="w-4 h-4 text-[#90cea1] stroke-[2.75] pointer-events-none"
                aria-hidden="true"
              />
            )}
            {parsedTmdb?.mediaType === 'movie' && (
              <AlertCircle
                data-testid="tmdb-movie-warning-icon"
                className="w-4 h-4 text-amber-400 pointer-events-none"
                aria-hidden="true"
              />
            )}
          </div>

          {showDropdown && (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Suggestions de séries"
              className={`absolute left-0 right-0 top-full mt-1.5 bg-[#141418] border border-[#2c2c38] rounded-xl shadow-2xl overflow-hidden max-h-[380px] overflow-y-auto ${
                compact ? 'z-50 min-w-[260px]' : 'z-30'
              }`}
            >
              {(historyMatches.shows.length > 0 || historyMatches.searches.length > 0) && (
                <div className="py-1.5 border-b border-[#23232f]">
                  <div className="px-3 py-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8e90a6]">
                    <History className="w-3 h-3 text-[#01b4e4]" aria-hidden="true" />
                    <span>Historique</span>
                  </div>

                  {historyMatches.shows.map(show => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const isActive = idx === highlightedIndex;
                    return (
                      <button
                        key={`hs-${show.id}`}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseDown={e => e.preventDefault()}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() =>
                          activateItem({ kind: 'history_show', key: `hs-${show.id}`, show })
                        }
                        className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-[#1e222e] text-[#f3f4f8]' : 'hover:bg-[#1a1b24]'
                        }`}
                      >
                        <ResultPoster posterPath={show.posterPath} title={show.name} compact />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[#e6e7ef] truncate">
                            {show.name}
                          </div>
                          <div className="text-[11px] text-[#8e90a6] tabular-nums">
                            {[show.year, show.rating > 0 ? `★ ${show.rating.toFixed(1)}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                        <span className="text-[11px] text-[#6f7187] shrink-0">Récent</span>
                      </button>
                    );
                  })}

                  {historyMatches.searches.map(term => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const isActive = idx === highlightedIndex;
                    return (
                      <button
                        key={`hq-${term}`}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseDown={e => e.preventDefault()}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() =>
                          activateItem({ kind: 'history_search', key: `hq-${term}`, term })
                        }
                        className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-[#1e222e] text-[#f3f4f8]' : 'hover:bg-[#1a1b24]'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 text-[#777990] shrink-0" aria-hidden="true" />
                        <span className="text-xs text-[#c7c9d8] truncate flex-1">{term}</span>
                        <span className="text-[11px] text-[#6f7187] shrink-0">Recherche</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {trimmedQuery && (isLoadingSuggestions || dedupedLiveSuggestions.length > 0) && (
                <div className="py-1.5">
                  <div className="px-3 py-1 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#8e90a6]">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Search className="w-3 h-3 text-[#90cea1] shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Suggestions TMDB ({lastFetchedPrefix || trimmedQuery})
                      </span>
                    </span>
                    {isLoadingSuggestions && (
                      <Loader2 className="w-3 h-3 animate-spin text-[#01b4e4] shrink-0" aria-hidden="true" />
                    )}
                  </div>

                  {dedupedLiveSuggestions.map(show => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const isActive = idx === highlightedIndex;
                    const title = show.name || 'Série sans titre';
                    const year = show.first_air_date ? show.first_air_date.slice(0, 4) : '';
                    const rating =
                      typeof show.vote_average === 'number' && show.vote_average > 0
                        ? `★ ${show.vote_average.toFixed(1)}`
                        : '';
                    return (
                      <button
                        key={`ts-${show.id}`}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseDown={e => e.preventDefault()}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() =>
                          activateItem({ kind: 'tmdb_show', key: `ts-${show.id}`, show })
                        }
                        className={`w-full px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-[#1e222e] text-[#f3f4f8]' : 'hover:bg-[#1a1b24]'
                        }`}
                      >
                        <ResultPoster posterPath={show.poster_path} title={title} compact />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[#e6e7ef] truncate">
                            {title}
                          </div>
                          <div className="text-[11px] text-[#8e90a6] tabular-nums">
                            {[year, rating].filter(Boolean).join(' · ') || `ID #${show.id}`}
                          </div>
                        </div>
                        <span className="text-[11px] text-[#90cea1]/80 shrink-0 tabular-nums">
                          tv/{show.id}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {showEmptyOrErrorState && (
                <div
                  className={`px-3 py-2.5 text-xs ${
                    suggestionError ? 'text-amber-300' : 'text-[#8e90a6]'
                  }`}
                >
                  {suggestionError || `Aucune série trouvée sur TMDB pour « ${trimmedQuery} ».`}
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={isSearching || parsedTmdb?.mediaType === 'movie'}
          aria-label={parsedTmdb?.mediaType === 'tv' ? 'Ouvrir la série TMDB' : 'Rechercher'}
          className={`font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            compact ? 'text-xs px-3 py-2' : 'text-sm px-5 py-2.5'
          } ${
            parsedTmdb?.mediaType === 'tv'
              ? 'bg-[#90cea1] hover:bg-[#a2d8b1] text-[#06130b]'
              : 'bg-[#01b4e4] hover:bg-[#19c2f0] text-[#05080b]'
          }`}
        >
          {parsedTmdb?.mediaType === 'tv'
            ? 'Ouvrir'
            : isSearching
              ? compact
                ? '...'
                : 'Recherche...'
              : compact
                ? 'OK'
                : 'Rechercher'}
        </button>
      </form>

      {!compact && parsedTmdb?.mediaType === 'tv' && (
        <p className="text-xs text-[#90cea1] flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Série TMDB <span className="font-semibold tabular-nums">#{parsedTmdb.id}</span> détectée — appuyez sur Entrée ou cliquez sur « Ouvrir ».
          </span>
        </p>
      )}

      {!compact && parsedTmdb?.mediaType === 'movie' && (
        <p className="text-xs text-amber-300 flex flex-wrap items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Film TMDB <span className="font-semibold tabular-nums">#{parsedTmdb.id}</span> détecté — ce navigateur gère uniquement les séries (épisodes).
          </span>
          <a
            href={parsedTmdb.canonicalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline hover:text-amber-200 transition-colors"
          >
            <span>Voir sur TMDB</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </p>
      )}
    </div>
  );
}
