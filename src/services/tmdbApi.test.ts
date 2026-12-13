import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShowExternalLinks,
  imdbSeasonUrl,
  tmdbEpisodeUrl,
  tmdbSeasonUrl,
  tmdbShowUrl,
  tvdbSeriesUrl,
} from './tmdbApi';

test('tmdbShowUrl, tmdbSeasonUrl, tmdbEpisodeUrl, tvdbSeriesUrl, and imdbSeasonUrl build valid paths', () => {
  assert.equal(tmdbShowUrl(1396), 'https://www.themoviedb.org/tv/1396');
  assert.equal(tmdbSeasonUrl(1396, 1), 'https://www.themoviedb.org/tv/1396/season/1');
  assert.equal(
    tmdbEpisodeUrl(1396, 1, 1),
    'https://www.themoviedb.org/tv/1396/season/1/episode/1'
  );
  assert.equal(
    tmdbEpisodeUrl(1396, 5, 16),
    'https://www.themoviedb.org/tv/1396/season/5/episode/16'
  );
  assert.equal(tvdbSeriesUrl(81189), 'https://www.thetvdb.com/dereferrer/series/81189');
  assert.equal(
    imdbSeasonUrl('tt0903747', 5),
    'https://www.imdb.com/title/tt0903747/episodes/?season=5'
  );
});

test('buildShowExternalLinks returns TMDB, official site, IMDb, TVDB, Wikidata, and social links', () => {
  const links = buildShowExternalLinks({
    id: 1396,
    name: 'Breaking Bad',
    homepage: 'https://www.amc.com/shows/breaking-bad',
    external_ids: {
      imdb_id: 'tt0903747',
      tvdb_id: 81189,
      wikidata_id: 'Q1079',
      twitter_id: '@BreakingBad',
      instagram_id: 'breakingbad',
      facebook_id: 'BreakingBad',
    },
  });

  assert.deepEqual(
    links.map(l => [l.id, l.label, l.url]),
    [
      ['tmdb', 'TMDB', 'https://www.themoviedb.org/tv/1396'],
      ['homepage', 'Site officiel', 'https://www.amc.com/shows/breaking-bad'],
      ['imdb', 'IMDb', 'https://www.imdb.com/title/tt0903747/'],
      ['tvdb', 'TVDB', 'https://www.thetvdb.com/dereferrer/series/81189'],
      ['wikidata', 'Wikidata', 'https://www.wikidata.org/wiki/Q1079'],
      ['twitter', 'X', 'https://x.com/BreakingBad'],
      ['instagram', 'Instagram', 'https://www.instagram.com/breakingbad/'],
      ['facebook', 'Facebook', 'https://www.facebook.com/BreakingBad'],
    ]
  );
});

test('buildShowExternalLinks rejects unsafe homepage URLs and empty/invalid external IDs', () => {
  const links = buildShowExternalLinks({
    id: 95396,
    name: 'Severance',
    homepage: 'javascript:alert(1)',
    external_ids: {
      imdb_id: '  ',
      tvdb_id: 0,
      wikidata_id: null,
      twitter_id: '',
      instagram_id: null,
      facebook_id: null,
    },
  });

  assert.deepEqual(
    links.map(l => l.id),
    ['tmdb']
  );
});
