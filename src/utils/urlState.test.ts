import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAppUrlSearch, parseAppUrlState } from './urlState';

test('parseAppUrlState parses valid show query parameters and ignores invalid values', () => {
  assert.deepEqual(parseAppUrlState(''), { tvId: null });
  assert.deepEqual(parseAppUrlState('?tv=abc&sources=tvdb'), { tvId: null });
  assert.deepEqual(parseAppUrlState('?tv=0'), { tvId: null });

  const parsed = parseAppUrlState(
    '?tv=1396&sources=tmdb,tvdb,imdb,unknown&sync=name&order=dvd&season=3&s0=1&diffs=1&diff=date&q=%20felina%20'
  );
  assert.deepEqual(parsed, {
    tvId: 1396,
    sources: ['tmdb', 'tvdb', 'imdb'],
    syncMode: 'name',
    tvdbSeasonType: 'dvd',
    season: '3',
    includeSpecials: true,
    onlyDiffs: true,
    diffFilter: 'date',
    query: 'felina',
  });

  const minimal = parseAppUrlState('?tv=258266&sync=invalid&order=weird&season=all&diffs=0&diff=bad&q=%20');
  assert.deepEqual(minimal, {
    tvId: 258266,
    sources: undefined,
    syncMode: undefined,
    tvdbSeasonType: undefined,
    season: undefined,
    includeSpecials: undefined,
    onlyDiffs: false,
    diffFilter: undefined,
    query: undefined,
  });

  // Providing diff=<kind> implicitly enables onlyDiffs
  const diffImplicit = parseAppUrlState('?tv=1396&diff=missing');
  assert.equal(diffImplicit.onlyDiffs, true);
  assert.equal(diffImplicit.diffFilter, 'missing');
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
      diffFilter: 'date',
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
      includeSpecials: true,
      onlyDiffs: true,
      diffFilter: 'title',
      query: '  coeur  ',
    }),
    '?tv=1396&sources=tmdb%2Ctvdb&sync=date&order=absolute&season=2&s0=1&diffs=1&diff=title&q=coeur'
  );

  assert.equal(parseAppUrlState('?tv=1396&season=0').season, '0');
  assert.equal(parseAppUrlState('?tv=1396&season=0').includeSpecials, true);
  assert.equal(
    buildAppUrlSearch({ tvId: 1396, sources: ['tmdb'], season: '0', includeSpecials: true }),
    '?tv=1396&sources=tmdb&season=0'
  );
});

test('parseAppUrlState and buildAppUrlSearch support /?q= and /?search= without tv=', () => {
  assert.deepEqual(parseAppUrlState('?q=Mad%20Men'), {
    tvId: null,
    searchQuery: 'Mad Men',
  });
  assert.deepEqual(parseAppUrlState('?search=Breaking+Bad'), {
    tvId: null,
    searchQuery: 'Breaking Bad',
  });
  assert.deepEqual(parseAppUrlState('?q=%20&search=Severance'), {
    tvId: null,
    searchQuery: 'Severance',
  });
  assert.deepEqual(parseAppUrlState('?tv=invalid&q=Lost'), {
    tvId: null,
    searchQuery: 'Lost',
  });
  assert.equal(buildAppUrlSearch({ tvId: null, searchQuery: '  Mad Men  ' }), '?q=Mad+Men');
  assert.equal(buildAppUrlSearch({ tvId: null, searchQuery: '   ' }), '');
});
