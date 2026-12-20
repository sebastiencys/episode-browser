import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractWordBoundaryQuery,
  filterAndRankTmdbSuggestions,
  filterHistorySuggestions,
  normalizeTmdbSearchQuery,
  parseTmdbInput,
} from './tmdbInputParser';

test('parseTmdbInput parses full TMDB URLs, host paths, and short tv/movie paths', () => {
  assert.deepEqual(parseTmdbInput('https://www.themoviedb.org/tv/136315-the-bear'), {
    mediaType: 'tv',
    id: 136315,
    canonicalUrl: 'https://www.themoviedb.org/tv/136315',
  });
  assert.deepEqual(parseTmdbInput('www.themoviedb.org/tv/136315-the-bear'), {
    mediaType: 'tv',
    id: 136315,
    canonicalUrl: 'https://www.themoviedb.org/tv/136315',
  });
  assert.deepEqual(parseTmdbInput('themoviedb.org/tv/136315-the-bear?language=fr-FR'), {
    mediaType: 'tv',
    id: 136315,
    canonicalUrl: 'https://www.themoviedb.org/tv/136315',
  });
  assert.deepEqual(parseTmdbInput('tv/136315-the-bear'), {
    mediaType: 'tv',
    id: 136315,
    canonicalUrl: 'https://www.themoviedb.org/tv/136315',
  });
  assert.deepEqual(parseTmdbInput('/tv/136315/season/1'), {
    mediaType: 'tv',
    id: 136315,
    canonicalUrl: 'https://www.themoviedb.org/tv/136315',
  });
  assert.deepEqual(parseTmdbInput('https://www.themoviedb.org/movie/550-fight-club'), {
    mediaType: 'movie',
    id: 550,
    canonicalUrl: 'https://www.themoviedb.org/movie/550',
  });
  assert.deepEqual(parseTmdbInput('movie/550'), {
    mediaType: 'movie',
    id: 550,
    canonicalUrl: 'https://www.themoviedb.org/movie/550',
  });
});

test('parseTmdbInput rejects plain search queries, invalid IDs, and non-TMDB URLs', () => {
  assert.equal(parseTmdbInput('Breaking Bad'), null);
  assert.equal(parseTmdbInput('tv/abc'), null);
  assert.equal(parseTmdbInput('tv/0'), null);
  assert.equal(parseTmdbInput('https://example.com/tv/136315'), null);
  assert.equal(parseTmdbInput('https://www.themoviedb.org/person/287'), null);
  assert.equal(parseTmdbInput('   '), null);
});

test('extractWordBoundaryQuery returns prefix before last space only for non-TMDB queries', () => {
  assert.equal(extractWordBoundaryQuery('breaking'), '');
  assert.equal(extractWordBoundaryQuery('breaking '), 'breaking');
  assert.equal(extractWordBoundaryQuery('breaking b'), 'breaking');
  assert.equal(extractWordBoundaryQuery('au bout de '), 'au bout de');
  assert.equal(extractWordBoundaryQuery('au  bout de  l'), 'au bout de');
  assert.equal(extractWordBoundaryQuery('   '), '');
  assert.equal(extractWordBoundaryQuery('https://www.themoviedb.org/tv/136315-the-bear '), '');
});

test('filterHistorySuggestions filters shows and searches accent-insensitively', () => {
  const shows = [
    { id: 1, name: 'Au bout de l’enquête', year: '2021', rating: 7.7, posterPath: '', genres: [] },
    { id: 2, name: 'Breaking Bad', year: '2008', rating: 8.9, posterPath: '', genres: [] },
  ];
  const searches = ['enquete criminelle', 'breaking bad', 'lost'];

  const empty = filterHistorySuggestions('', shows, searches);
  assert.equal(empty.shows.length, 2);
  assert.equal(empty.searches.length, 3);

  const filtered = filterHistorySuggestions('enquête', shows, searches);
  assert.deepEqual(
    filtered.shows.map(s => s.id),
    [1]
  );
  assert.deepEqual(filtered.searches, ['enquete criminelle']);
});

test('filterAndRankTmdbSuggestions filters cached results locally and ranks prefix matches first', () => {
  const cachedFromSur = [
    { id: 1, name: 'Sur écoute' },
    { id: 2, name: 'Suits' },
    { id: 3, name: 'La vie sur mesure' },
    { id: 4, name: 'Sur mesure' },
    { id: 5, name: 'Sur le fil' },
  ];

  // Typing "sur " keeps TMDB's native order with prefix matches first
  assert.deepEqual(
    filterAndRankTmdbSuggestions(cachedFromSur, 'sur ').map(s => s.name),
    ['Sur écoute', 'Sur mesure', 'Sur le fil', 'La vie sur mesure']
  );

  // Continuing to type "sur me" filters locally without extra API calls, prefix first
  assert.deepEqual(
    filterAndRankTmdbSuggestions(cachedFromSur, 'sur me').map(s => s.name),
    ['Sur mesure', 'La vie sur mesure']
  );

  // Accent-insensitive filtering for "sur ec"
  assert.deepEqual(
    filterAndRankTmdbSuggestions(cachedFromSur, 'sur ec').map(s => s.name),
    ['Sur écoute']
  );

  // Exact-query mode matches original_name and keeps TMDB native hits (e.g. alt titles)
  const exactHits = [
    { id: 10, name: 'The Wire', original_name: 'The Wire' },
    { id: 11, name: 'Autre série', original_name: 'Sur écoute: doc' },
  ];
  assert.deepEqual(
    filterAndRankTmdbSuggestions(exactHits, 'sur écou', 6, true).map(s => s.id),
    [11, 10]
  );
  assert.deepEqual(
    filterAndRankTmdbSuggestions(exactHits, 'sur écou', 6, false).map(s => s.id),
    [11]
  );
});

test('normalizeTmdbSearchQuery strips diacritics, ligatures, and curly apostrophes safely', () => {
  assert.equal(normalizeTmdbSearchQuery('sur écou'), 'sur ecou');
  assert.equal(normalizeTmdbSearchQuery('Au bout de l’enquête'), "Au bout de l'enquete");
  assert.equal(normalizeTmdbSearchQuery('Cœur de Noël'), 'Coeur de Noel');
  assert.equal(normalizeTmdbSearchQuery('Breaking Bad'), 'Breaking Bad');
  assert.equal(normalizeTmdbSearchQuery('進撃の巨人'), '進撃の巨人');
});
