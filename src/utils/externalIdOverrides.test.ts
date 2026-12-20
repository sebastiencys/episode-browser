import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeExternalIds,
  parseManualImdbId,
  parseManualTvdbId,
  sanitizeManualExternalIdsMap,
} from './externalIdOverrides';

test('parseManualTvdbId accepts numeric IDs, URLs, short paths, and rejects invalid inputs', () => {
  assert.deepEqual(parseManualTvdbId(''), { value: undefined });
  assert.deepEqual(parseManualTvdbId(' 449030 '), { value: 449030 });
  assert.deepEqual(parseManualTvdbId('https://www.thetvdb.com/dereferrer/series/449030'), {
    value: 449030,
  });
  assert.deepEqual(parseManualTvdbId('https://thetvdb.com/?tab=series&id=81189'), {
    value: 81189,
  });
  assert.deepEqual(parseManualTvdbId('tvdb/81189'), { value: 81189 });
  assert.ok(parseManualTvdbId('0').error);
  assert.ok(parseManualTvdbId('https://thetvdb.com/series/13h15-le-dimanche').error);
  assert.ok(parseManualTvdbId('abc').error);
});

test('parseManualImdbId accepts tt IDs, URLs, short paths, and normalizes lowercase', () => {
  assert.deepEqual(parseManualImdbId(''), { value: undefined });
  assert.deepEqual(parseManualImdbId(' TT0903747 '), { value: 'tt0903747' });
  assert.deepEqual(parseManualImdbId('https://www.imdb.com/title/tt0903747/episodes/'), {
    value: 'tt0903747',
  });
  assert.deepEqual(parseManualImdbId('title/tt12345678'), { value: 'tt12345678' });
  assert.ok(parseManualImdbId('0903747').error);
  assert.ok(parseManualImdbId('tt12').error);
});

test('mergeExternalIds applies manual overrides without wiping unrelated TMDB IDs', () => {
  const tmdbIds = { tvdb_id: 100, imdb_id: null, wikidata_id: 'Q123' };
  assert.deepEqual(mergeExternalIds(tmdbIds, { tvdb_id: 200, imdb_id: 'tt1234567' }), {
    tvdb_id: 200,
    imdb_id: 'tt1234567',
    wikidata_id: 'Q123',
  });
  assert.deepEqual(mergeExternalIds(null, { tvdb_id: 449030 }), {
    tvdb_id: 449030,
  });
  assert.equal(mergeExternalIds(null, null), null);
});

test('sanitizeManualExternalIdsMap strips invalid entries cleanly', () => {
  assert.deepEqual(
    sanitizeManualExternalIdsMap({
      '258266': { tvdb_id: 449030, imdb_id: 'TT1234567' },
      badKey: { tvdb_id: 123 },
      '999': { tvdb_id: -5, imdb_id: 'invalid' },
    }),
    {
      '258266': { tvdb_id: 449030, imdb_id: 'tt1234567' },
    }
  );
  assert.deepEqual(sanitizeManualExternalIdsMap(null), {});
});
