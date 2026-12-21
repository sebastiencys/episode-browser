import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyEpisodesWithFinales } from './finaleDetector';
import {
  buildExclusiveGenreSections,
  episodeMatchesDate,
  episodeMatchesQuery,
  filterEpisodes,
  formatDisplaySecondaryTitle,
  formatFrenchDate,
  splitHighlightSegments,
  textMatchesSearch,
} from './episodeSearch';

const sampleEpisodes = classifyEpisodesWithFinales(
  [
    {
      s: 1,
      e: 1,
      title: 'Chute libre',
      overview: 'Walter White découvre la chimie clandestine.',
      air: '2008-01-20',
      rating: 8.3,
      votes: 300,
      still: '',
    },
    {
      s: 1,
      e: 7,
      title: 'Le Fruit défendu',
      overview: 'Premier affrontement avec Tuco.',
      air: '2008-03-09',
      rating: 8.8,
      votes: 280,
      still: '',
      episodeType: 'finale',
    },
    {
      s: 5,
      e: 16,
      title: 'Felina',
      overview: 'Le dénouement ultime de Walter White.',
      air: '2013-09-29',
      rating: 9.9,
      votes: 1200,
      still: '',
      episodeType: 'finale',
    },
  ],
  {
    status: 'Ended',
    seasons: [
      { season_number: 1, episode_count: 7 },
      { season_number: 5, episode_count: 16 },
    ],
  }
);

test('filterEpisodes filters by onlyFinales, season, and code/text query', () => {
  const allFinales = filterEpisodes(sampleEpisodes, {
    query: '',
    season: 'all',
    onlyFinales: true,
  });
  assert.equal(allFinales.filtered.length, 2);
  assert.deepEqual(
    allFinales.filtered.map(ep => ep.code),
    ['S01E07', 'S05E16']
  );

  const seasonFiveOnly = filterEpisodes(sampleEpisodes, {
    query: '',
    season: '5',
    onlyFinales: false,
  });
  assert.equal(seasonFiveOnly.filtered.length, 1);
  assert.equal(seasonFiveOnly.filtered[0].title, 'Felina');

  const codeQuery = filterEpisodes(sampleEpisodes, {
    query: 's5e16',
    season: 'all',
    onlyFinales: false,
  });
  assert.equal(codeQuery.filtered.length, 1);
  assert.equal(codeQuery.filtered[0].code, 'S05E16');
});

test('filterEpisodes and episodeMatchesDate support YYYY, DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, YYYY/MM/DD, and French month queries', () => {
  const dateFormats = [
    '2013',
    '29/09/2013',
    '29-09-2013',
    '2013-09-29',
    '2013/09/29',
    '09/2013',
    '2013-09',
    '29/09',
    '29 sep 2013',
    'septembre 2013',
  ];

  for (const q of dateFormats) {
    const res = filterEpisodes(sampleEpisodes, {
      query: q,
      season: 'all',
      onlyFinales: false,
    });
    assert.equal(res.filtered.length, 1, `Expected 1 match for date query "${q}"`);
    assert.equal(res.filtered[0].code, 'S05E16');
  }

  assert.equal(episodeMatchesDate('2008-03-09', '9/3/2008'), true);
  assert.equal(episodeMatchesDate('2013-09-29', '1'), false);
  assert.equal(episodeMatchesDate('', '2013'), false);
});

test('splitHighlightSegments splits matched substrings case-insensitively', () => {
  const segments = splitHighlightSegments('Le dénouement de Felina', 'felina');
  assert.deepEqual(segments, [
    { text: 'Le dénouement de ', match: false },
    { text: 'Felina', match: true },
  ]);
});

test('episodeMatchesQuery, textMatchesSearch, and splitHighlightSegments fold accents, apostrophes, ligatures, and dashes', () => {
  const ep = {
    ...sampleEpisodes[0],
    title: 'Au cœur de l’été – Épisode 7',
    overview: 'L’æther et le dénouement.',
  };

  assert.equal(episodeMatchesQuery(ep, "au coeur de l'ete"), true);
  assert.equal(episodeMatchesQuery(ep, 'ete - episode'), true);
  assert.equal(episodeMatchesQuery(ep, 'aether'), true);
  assert.equal(textMatchesSearch(ep.overview, 'denouement'), true);

  assert.deepEqual(splitHighlightSegments('Au cœur de l’été', "coeur de l'ete"), [
    { text: 'Au ', match: false },
    { text: 'cœur de l’été', match: true },
  ]);
  assert.deepEqual(splitHighlightSegments('Le dénouement', 'denouement'), [
    { text: 'Le ', match: false },
    { text: 'dénouement', match: true },
  ]);
});

test('formatFrenchDate formats YYYY-MM-DD cleanly', () => {
  assert.equal(formatFrenchDate('2013-09-29'), '29 sep 2013');
  assert.equal(formatFrenchDate(''), 'Date inconnue');
});

test('buildExclusiveGenreSections excludes pinned shows and respects pinned genre exclusivity', () => {
  const shows = [
    { id: 1, name: 'Show A', year: '2008', rating: 9, posterPath: '', genres: ['Drame', 'Crime'] },
    { id: 2, name: 'Show B', year: '2022', rating: 8.7, posterPath: '', genres: ['Drame', 'Sci-Fi & Fantastique'] },
    { id: 3, name: 'Show C', year: '2017', rating: 8.5, posterPath: '', genres: ['Crime', 'Drame'] },
  ];

  const sections = buildExclusiveGenreSections(shows, [1], ['Crime']);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].genre, 'Crime');
  assert.equal(sections[0].isPinnedGenre, true);
  assert.deepEqual(sections[0].shows.map(s => s.id), [3]);

  // Show C is already claimed by pinned genre 'Crime', so 'Drame' only includes Show B
  assert.equal(sections[1].genre, 'Drame');
  assert.deepEqual(sections[1].shows.map(s => s.id), [2]);
  assert.equal(sections[2].genre, 'Sci-Fi & Fantastique');
  assert.deepEqual(sections[2].shows.map(s => s.id), [2]);
});

test('formatDisplaySecondaryTitle and episodeMatchesQuery handle secondary titles cleanly', () => {
  assert.equal(
    formatDisplaySecondaryTitle('Le Choix', "Cat's in the Bag...", 'fr-FR', 'en-US'),
    "Cat's in the Bag..."
  );
  assert.equal(formatDisplaySecondaryTitle('Phoenix', 'Phoenix', 'fr-FR', 'en-US'), null);
  assert.equal(formatDisplaySecondaryTitle('Felina', 'Felina', 'en-US', 'en-GB'), null);
  assert.equal(formatDisplaySecondaryTitle('Le Choix', '  ', 'fr-FR', 'en-US'), null);

  const bilingualEp = {
    ...sampleEpisodes[0],
    title: 'Le Choix',
    secondaryTitle: "Cat's in the Bag...",
    language: 'fr-FR',
    secondaryLanguage: 'en-US',
  };
  assert.equal(episodeMatchesQuery(bilingualEp, "Cat's in the Bag"), true);
  assert.equal(episodeMatchesQuery(bilingualEp, 'Le Choix'), true);
});
