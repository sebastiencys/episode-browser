import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClassifiedEpisode } from '../types/tmdb';
import {
  detachEpisodeFromRow,
  removeManualPairingById,
  restoreEpisodeAutoMatch,
  sanitizeManualPairingsMap,
  sanitizeShowManualPairings,
  upsertManualPairing,
} from './manualPairings';

function makeEp(s: number, e: number, title: string): ClassifiedEpisode {
  return {
    s,
    e,
    code: `S${String(s).padStart(2, '0')}E${String(e).padStart(2, '0')}`,
    title,
    overview: '',
    air: '2023-01-01',
    rating: 0,
    votes: 0,
    still: '',
    finaleKind: null,
    isFinalEpisode: false,
  };
}

test('sanitizeShowManualPairings and sanitizeManualPairingsMap drop invalid or duplicate entries', () => {
  const cleaned = sanitizeShowManualPairings({
    pairings: [
      { id: 'p1', cells: { tmdb: '1:1', tvdb: '1:2' } },
      { id: 'dup', cells: { tmdb: '1:1', imdb: '1:3' } }, // tmdb:1:1 already used -> only imdb remains (<2) -> dropped
      { id: 'bad', cells: { tmdb: 'invalid', tvdb: '1:4' } },
    ],
    detached: ['tmdb:1:1', 'tvdb:2:3', 'tvdb:2:3', 'other:1:1'],
  });
  assert.equal(cleaned.pairings.length, 1);
  assert.deepEqual(cleaned.pairings[0].cells, { tmdb: '1:1', tvdb: '1:2' });
  assert.deepEqual(cleaned.detached, ['tvdb:2:3']);

  const map = sanitizeManualPairingsMap({
    '1396': cleaned,
    '999': { pairings: [], detached: [] },
    bad: cleaned,
  });
  assert.deepEqual(Object.keys(map), ['1396']);
});

test('upsertManualPairing carries over compatible third source and removes detached tokens', () => {
  let state = upsertManualPairing(
    { pairings: [], detached: ['tmdb:2:1', 'tvdb:2:5'] },
    { source: 'tmdb', epKey: '2:1' },
    { source: 'tvdb', epKey: '2:5' }
  );
  assert.equal(state.pairings.length, 1);
  assert.deepEqual(state.detached, []);

  // Linking imdb:2:9 to tvdb:2:5 should merge tmdb:2:1 into the same pairing
  state = upsertManualPairing(
    state,
    { source: 'tvdb', epKey: '2:5' },
    { source: 'imdb', epKey: '2:9' }
  );
  assert.equal(state.pairings.length, 1);
  assert.deepEqual(state.pairings[0].cells, {
    tmdb: '2:1',
    tvdb: '2:5',
    imdb: '2:9',
  });

  // Same-source link is a no-op
  const unchanged = upsertManualPairing(
    state,
    { source: 'tmdb', epKey: '2:1' },
    { source: 'tmdb', epKey: '2:2' }
  );
  assert.deepEqual(unchanged, state);
});

test('detachEpisodeFromRow, restoreEpisodeAutoMatch, and removeManualPairingById work cleanly', () => {
  // Detaching an auto-matched row adds target token to detached
  const detachedAuto = detachEpisodeFromRow(
    undefined,
    { tmdb: makeEp(1, 1, 'A'), tvdb: makeEp(1, 1, 'B') },
    'tvdb',
    '1:1'
  );
  assert.deepEqual(detachedAuto.detached, ['tvdb:1:1']);

  const restored = restoreEpisodeAutoMatch(detachedAuto, 'tvdb', '1:1');
  assert.deepEqual(restored.detached, []);

  // Detaching one side of a 3-way manual pairing keeps the remaining 2-way pairing
  const threeWay = {
    pairings: [{ id: 'p3', cells: { tmdb: '1:1', tvdb: '1:2', imdb: '1:3' } }],
    detached: [],
  };
  const afterDetachImdb = detachEpisodeFromRow(
    threeWay,
    { tmdb: makeEp(1, 1, 'A'), tvdb: makeEp(1, 2, 'B'), imdb: makeEp(1, 3, 'C') },
    'imdb',
    '1:3'
  );
  assert.equal(afterDetachImdb.pairings.length, 1);
  assert.deepEqual(afterDetachImdb.pairings[0].cells, { tmdb: '1:1', tvdb: '1:2' });
  assert.deepEqual(afterDetachImdb.detached, ['imdb:1:3']);

  const afterRemove = removeManualPairingById(afterDetachImdb, 'p3');
  assert.equal(afterRemove.pairings.length, 0);
});
