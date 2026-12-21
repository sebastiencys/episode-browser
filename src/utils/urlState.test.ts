import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAppUrlSearch, parseAppUrlState } from './urlState';

test('parseAppUrlState parses valid show query parameters and ignores invalid values', () => {
  assert.deepEqual(parseAppUrlState(''), { tvId: null });
  assert.deepEqual(parseAppUrlState('?tv=abc&sources=tvdb'), { tvId: null });
  assert.deepEqual(parseAppUrlState('?tv=0'), { tvId: null });

  const parsed = parseAppUrlState(
    '?tv=1396&sources=tmdb,tvdb,imdb,unknown&sync=name&order=dvd&season=3&diffs=1'
  );
  assert.deepEqual(parsed, {
    tvId: 1396,
    sources: ['tmdb', 'tvdb', 'imdb'],
    syncMode: 'name',
    tvdbSeasonType: 'dvd',
    season: '3',
    onlyDiffs: true,
  });

  const minimal = parseAppUrlState('?tv=258266&sync=invalid&order=weird&season=all&diffs=0');
  assert.deepEqual(minimal, {
    tvId: 258266,
    sources: undefined,
    syncMode: undefined,
    tvdbSeasonType: undefined,
    season: undefined,
    onlyDiffs: false,
  });
});

test('buildAppUrlSearch omits redundant single-source flags and preserves shareable params', () => {
  assert.equal(buildAppUrlSearch({ tvId: null, sources: ['tmdb', 'tvdb'], onlyDiffs: true }), '');

  assert.equal(
    buildAppUrlSearch({
      tvId: 1396,
      sources: ['tmdb'],
      syncMode: 'name',
      tvdbSeasonType: 'dvd',
      season: 'all',
      onlyDiffs: true,
    }),
    '?tv=1396&sources=tmdb'
  );

  assert.equal(
    buildAppUrlSearch({
      tvId: 1396,
      sources: ['tmdb', 'tvdb'],
      syncMode: 'date',
      tvdbSeasonType: 'absolute',
      season: '2',
      onlyDiffs: true,
    }),
    '?tv=1396&sources=tmdb%2Ctvdb&sync=date&order=absolute&season=2&diffs=1'
  );

  assert.equal(parseAppUrlState('?tv=1396&season=0').season, '0');
  assert.equal(
    buildAppUrlSearch({ tvId: 1396, sources: ['tmdb'], season: '0' }),
    '?tv=1396&sources=tmdb&season=0'
  );
});
