import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ProviderUpstreamError,
  ProviderValidationError,
  normalizeOmdbSearchResults,
  normalizeOmdbSeasonEpisodes,
  normalizeTvdbEpisodes,
  normalizeTvdbImageUrl,
  normalizeTvdbSearchResults,
  parseUpstreamRetryAfterMs,
  readUpstreamJson,
  validateImdbRequest,
  validateImdbSearchRequest,
  validateTvdbRequest,
  validateTvdbSearchRequest,
} from './sourceProviders.ts';

test('validateTvdbRequest validates tvdbId, seasonType allowlist, primaryLang/secondaryLang, and env fallback', () => {
  const valid = validateTvdbRequest(
    { tvdbId: 81189, seasonType: 'dvd' },
    { TVDB_API_KEY: 'srv-key', TVDB_PIN: '1234' }
  );
  assert.equal(valid.tvdbId, 81189);
  assert.equal(valid.seasonType, 'dvd');
  assert.equal(valid.primaryLang, 'fr-FR');
  assert.equal(valid.secondaryLang, '');
  assert.equal(valid.apiKey, 'srv-key');
  assert.equal(valid.pin, '1234');
  assert.equal(valid.includeSpecials, false);

  const withSpecials = validateTvdbRequest(
    { tvdbId: 81189, includeSpecials: true },
    { TVDB_API_KEY: 'srv-key' }
  );
  assert.equal(withSpecials.includeSpecials, true);

  const validWithSecondary = validateTvdbRequest(
    {
      tvdbId: 81189,
      seasonType: 'default',
      primaryLang: 'de-DE',
      secondaryLang: 'en-US',
      apiKey: 'k',
    },
    {}
  );
  assert.equal(validWithSecondary.primaryLang, 'de-DE');
  assert.equal(validWithSecondary.secondaryLang, 'en-US');

  const sameBase = validateTvdbRequest(
    {
      tvdbId: 81189,
      seasonType: 'default',
      primaryLang: 'en-US',
      secondaryLang: 'en-GB',
      apiKey: 'k',
    },
    {}
  );
  assert.equal(sameBase.secondaryLang, '');

  assert.throws(
    () => validateTvdbRequest({ tvdbId: 0, apiKey: 'abc' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateTvdbRequest({ tvdbId: '81189/../../etc', apiKey: 'abc' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateTvdbRequest({ tvdbId: 81189, seasonType: 'invalid', apiKey: 'abc' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateTvdbRequest({ tvdbId: 81189 }, {}),
    ProviderValidationError
  );
});

test('validateImdbRequest validates tt IDs, positive season bounds, and API key', () => {
  const valid = validateImdbRequest(
    { imdbId: 'tt0903747', seasons: [1, 2, -1, 0, 5, 1] },
    { OMDB_API_KEY: 'omdb-srv' }
  );
  assert.equal(valid.imdbId, 'tt0903747');
  assert.deepEqual(valid.seasons, [1, 2, 5]);
  assert.equal(valid.apiKey, 'omdb-srv');

  assert.throws(
    () => validateImdbRequest({ imdbId: '0903747', apiKey: 'k' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateImdbRequest({ imdbId: 'https://evil.test/tt0903747', apiKey: 'k' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateImdbRequest({ imdbId: 'tt0903747' }, {}),
    ProviderValidationError
  );
});

test('normalizeTvdbEpisodes filters specials, sorts episodes, and builds safe TVDB links', () => {
  assert.equal(
    normalizeTvdbImageUrl('/banners/episodes/81189/349232.jpg'),
    'https://artworks.thetvdb.com/banners/episodes/81189/349232.jpg'
  );
  assert.equal(normalizeTvdbImageUrl('https://evil.example/a.jpg'), '');

  const eps = normalizeTvdbEpisodes(
    [
      {
        id: 100,
        seasonNumber: 0,
        number: 1,
        name: 'Special',
        aired: '2008-01-01',
      },
      {
        id: 202,
        seasonNumber: 1,
        number: 2,
        name: 'Cat’s in the Bag...',
        aired: '2008-01-27',
        overview: 'Deuxième épisode',
        image: 'https://artworks.thetvdb.com/banners/ep2.jpg',
      },
      {
        id: 201,
        seasonNumber: 1,
        number: 1,
        name: 'Pilot',
        aired: '2008-01-20',
      },
    ],
    81189,
    'default'
  );

  assert.equal(eps.length, 2);
  assert.equal(eps[0].e, 1);
  assert.equal(eps[0].externalUrl, 'https://www.thetvdb.com/dereferrer/episode/201');
  assert.equal(eps[1].e, 2);
  assert.equal(eps[1].still, 'https://artworks.thetvdb.com/banners/ep2.jpg');

  const withSpecialsEps = normalizeTvdbEpisodes(
    [
      {
        id: 100,
        seasonNumber: 0,
        number: 1,
        name: 'Special',
        aired: '2008-01-01',
      },
      {
        id: 201,
        seasonNumber: 1,
        number: 1,
        name: 'Pilot',
        aired: '2008-01-20',
      },
    ],
    81189,
    'default',
    'fr-FR',
    undefined,
    undefined,
    true
  );
  assert.equal(withSpecialsEps.length, 2);
  assert.equal(withSpecialsEps[0].s, 0);
  assert.equal(withSpecialsEps[0].e, 1);
  assert.equal(withSpecialsEps[0].title, 'Special');

  const bilingualEps = normalizeTvdbEpisodes(
    [
      { id: 201, seasonNumber: 1, number: 1, name: 'Chute libre', aired: '2008-01-20' },
      { id: 202, seasonNumber: 1, number: 2, name: 'Le Choix', aired: '2008-01-27' },
      { id: 203, seasonNumber: 2, number: 12, name: 'Phoenix', aired: '2009-05-24' },
    ],
    81189,
    'default',
    'fr-FR',
    [
      { id: 201, seasonNumber: 1, number: 1, name: 'Pilot' },
      { id: 202, seasonNumber: 1, number: 2, name: "Cat's in the Bag..." },
      { id: 203, seasonNumber: 2, number: 12, name: 'Phoenix' },
    ],
    'en-US'
  );
  assert.equal(bilingualEps[0].title, 'Chute libre');
  assert.equal(bilingualEps[0].secondaryTitle, 'Pilot');
  assert.equal(bilingualEps[0].secondaryLanguage, 'en-US');
  assert.equal(bilingualEps[1].title, 'Le Choix');
  assert.equal(bilingualEps[1].secondaryTitle, "Cat's in the Bag...");
  assert.equal(bilingualEps[2].secondaryTitle, undefined);
});

test('normalizeTvdbEpisodes maps TVDB v4 finaleType to episodeType', () => {
  const eps = normalizeTvdbEpisodes(
    [
      { id: 1, seasonNumber: 7, number: 1, name: 'Standard', finaleType: null },
      { id: 2, seasonNumber: 7, number: 7, name: 'Waterloo', finaleType: 'midseason' },
      { id: 3, seasonNumber: 7, number: 14, name: 'Person to Person', finaleType: 'series' },
      { id: 4, seasonNumber: 6, number: 13, name: 'In Care Of', finaleType: 'season' },
      { id: 5, seasonNumber: 6, number: 1, name: 'Other', finaleType: 'unknown' },
    ],
    80337,
    'default'
  );

  const byId = (id: number) => eps.find(ep => ep.episodeId === id);
  assert.equal(byId(1)?.episodeType, undefined);
  assert.equal(byId(2)?.episodeType, 'mid_season');
  assert.equal(byId(3)?.episodeType, 'finale');
  assert.equal(byId(4)?.episodeType, 'finale');
  assert.equal(byId(5)?.episodeType, undefined);
});

test('normalizeOmdbSeasonEpisodes maps ratings, dates, and IMDb episode URLs cleanly', () => {
  const eps = normalizeOmdbSeasonEpisodes(
    [
      {
        Title: 'Revenir et mourir',
        Released: '2013-09-29',
        Episode: '16',
        imdbRating: '9.9',
        imdbID: 'tt2301455',
      },
      {
        Title: 'N/A',
        Released: 'N/A',
        Episode: '1',
        imdbRating: 'N/A',
        imdbID: 'invalid',
      },
    ],
    5,
    'tt0903747'
  );

  assert.equal(eps.length, 2);
  assert.equal(eps[0].e, 1);
  assert.equal(eps[0].title, '');
  assert.equal(eps[0].air, '');
  assert.equal(eps[0].rating, 0);
  assert.equal(eps[0].externalUrl, 'https://www.imdb.com/title/tt0903747/episodes/?season=5');

  assert.equal(eps[1].e, 16);
  assert.equal(eps[1].title, 'Revenir et mourir');
  assert.equal(eps[1].air, '2013-09-29');
  assert.equal(eps[1].rating, 9.9);
  assert.equal(eps[1].externalUrl, 'https://www.imdb.com/title/tt2301455/');
});

test('parseUpstreamRetryAfterMs parses seconds, HTTP dates, and clamps bounds', () => {
  assert.equal(parseUpstreamRetryAfterMs('2', 1000), 2000);
  assert.equal(parseUpstreamRetryAfterMs('0', 1000), 250);
  assert.equal(parseUpstreamRetryAfterMs('30', 1000), 5000);
  const futureDate = new Date(1_000_000 + 3000).toUTCString();
  assert.equal(parseUpstreamRetryAfterMs(futureDate, 1000, 1_000_000), 3000);
  assert.equal(parseUpstreamRetryAfterMs('invalid', 1500), 1500);
  assert.equal(parseUpstreamRetryAfterMs(null, 1500), 1500);
});

test('validateTvdbSearchRequest validates query and key fallback', () => {
  const valid = validateTvdbSearchRequest(
    { query: '13h15 le dimanche' },
    { TVDB_API_KEY: 'srv-tvdb', TVDB_PIN: '9999' }
  );
  assert.equal(valid.query, '13h15 le dimanche');
  assert.equal(valid.apiKey, 'srv-tvdb');
  assert.equal(valid.pin, '9999');

  assert.throws(
    () => validateTvdbSearchRequest({ query: '   ', apiKey: 'k' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateTvdbSearchRequest({ query: 'a'.repeat(121), apiKey: 'k' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateTvdbSearchRequest({ query: 'test' }, {}),
    ProviderValidationError
  );
});

test('normalizeTvdbSearchResults deduplicates, prefers French names, and extracts IMDb IDs', () => {
  const results = normalizeTvdbSearchResults([
    {
      id: 'series-81189',
      name: 'Breaking Bad',
      translations: { fra: 'Breaking Bad', eng: 'Breaking Bad' },
      first_air_time: '2008-01-20',
      remote_ids: [{ id: 'TT0903747', sourceName: 'IMDB' }],
    },
    {
      tvdb_id: '81189',
      name: 'Duplicate',
    },
    {
      tvdb_id: '444444',
      name: 'Sunday Magazine',
      translations: { fra: '13h15 le dimanche' },
      year: 2007,
      remote_ids: [{ id: 'invalid' }],
    },
    {
      id: 'bad-id',
      name: 'Ignored',
    },
  ]);

  assert.equal(results.length, 2);
  assert.deepEqual(results[0], {
    tvdbId: 81189,
    name: 'Breaking Bad',
    year: '2008',
    imdbId: 'tt0903747',
    url: 'https://www.thetvdb.com/dereferrer/series/81189',
  });
  assert.deepEqual(results[1], {
    tvdbId: 444444,
    name: '13h15 le dimanche',
    year: '2007',
    imdbId: undefined,
    url: 'https://www.thetvdb.com/dereferrer/series/444444',
  });
});

test('readUpstreamJson throws descriptive ProviderUpstreamError on empty or HTML responses', async () => {
  await assert.rejects(
    () => readUpstreamJson(new Response('', { status: 200 }), 'TVDB'),
    (err: unknown) => {
      assert.ok(err instanceof ProviderUpstreamError);
      assert.equal(err.status, 502);
      assert.match(err.message, /Réponse vide de TVDB/i);
      return true;
    }
  );

  await assert.rejects(
    () =>
      readUpstreamJson(
        new Response('<html><body>Bad Gateway</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
        'OMDb'
      ),
    (err: unknown) => {
      assert.ok(err instanceof ProviderUpstreamError);
      assert.match(err.message, /non-JSON.*OMDb.*text\/html.*Bad Gateway/i);
      return true;
    }
  );
});

test('validateImdbSearchRequest validates query and OMDb key fallback', () => {
  const valid = validateImdbSearchRequest(
    { query: 'Breaking Bad' },
    { OMDB_API_KEY: 'srv-omdb' }
  );
  assert.equal(valid.query, 'Breaking Bad');
  assert.equal(valid.apiKey, 'srv-omdb');

  assert.throws(
    () => validateImdbSearchRequest({ query: '   ', apiKey: 'k' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateImdbSearchRequest({ query: 'a'.repeat(121), apiKey: 'k' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () => validateImdbSearchRequest({ query: 'Breaking Bad' }, {}),
    ProviderValidationError
  );
});

test('normalizeOmdbSearchResults deduplicates, validates tt IDs, and extracts start year', () => {
  const results = normalizeOmdbSearchResults([
    { Title: 'Breaking Bad', Year: '2008–2013', imdbID: 'TT0903747', Type: 'series' },
    { Title: 'Duplicate', Year: '2008', imdbID: 'tt0903747', Type: 'series' },
    { Title: 'Invalid ID', Year: '2020', imdbID: '0903747', Type: 'series' },
    { Title: 'The Wire', Year: '2002–2008', imdbID: 'tt0306414', Type: 'series' },
  ]);

  assert.deepEqual(results, [
    {
      imdbId: 'tt0903747',
      name: 'Breaking Bad',
      year: '2008',
      url: 'https://www.imdb.com/title/tt0903747/',
    },
    {
      imdbId: 'tt0306414',
      name: 'The Wire',
      year: '2002',
      url: 'https://www.imdb.com/title/tt0306414/',
    },
  ]);
});

