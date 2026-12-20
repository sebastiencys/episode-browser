import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAppDefaults } from './appDefaults';

test('resolveAppDefaults falls back to built-in defaults when env is empty', () => {
  assert.deepEqual(resolveAppDefaults({}), {
    primaryLanguage: 'fr-FR',
    secondaryLanguage: '',
    defaultSources: ['tmdb'],
    defaultSyncMode: 'numbering',
    seasonsCollapsed: false,
    nameSyncConfig: {
      threshold: 0.72,
      sameDateBonus: 0.2,
      sameNumberBonus: 0.15,
    },
  });
});

test('resolveAppDefaults parses valid VITE_DEFAULT_* values including percentages and lists', () => {
  assert.deepEqual(
    resolveAppDefaults({
      VITE_DEFAULT_PRIMARY_LANGUAGE: 'en-GB',
      VITE_DEFAULT_SECONDARY_LANGUAGE: 'fr-FR',
      VITE_DEFAULT_SOURCES: 'imdb, TMDB, tvdb, invalid',
      VITE_DEFAULT_SYNC_MODE: 'NAME',
      VITE_DEFAULT_SEASONS_COLLAPSED: 'true',
      VITE_DEFAULT_NAME_SYNC_THRESHOLD: '80%',
      VITE_DEFAULT_NAME_SYNC_DATE_BONUS: '0.25',
      VITE_DEFAULT_NAME_SYNC_NUMBER_BONUS: '10',
    }),
    {
      primaryLanguage: 'en-GB',
      secondaryLanguage: 'fr-FR',
      defaultSources: ['tmdb', 'tvdb', 'imdb'],
      defaultSyncMode: 'name',
      seasonsCollapsed: true,
      nameSyncConfig: {
        threshold: 0.8,
        sameDateBonus: 0.25,
        sameNumberBonus: 0.1,
      },
    }
  );
});

test('resolveAppDefaults ignores same-base secondary language and clamps invalid/out-of-range values', () => {
  const defaults = resolveAppDefaults({
    VITE_DEFAULT_PRIMARY_LANGUAGE: 'en-US',
    VITE_DEFAULT_SECONDARY_LANGUAGE: 'en-GB',
    VITE_DEFAULT_SOURCES: 'unknown',
    VITE_DEFAULT_SYNC_MODE: 'invalid',
    VITE_DEFAULT_SEASONS_COLLAPSED: 'maybe',
    VITE_DEFAULT_NAME_SYNC_THRESHOLD: '99',
    VITE_DEFAULT_NAME_SYNC_DATE_BONUS: '-5',
    VITE_DEFAULT_NAME_SYNC_NUMBER_BONUS: 'abc',
  });

  assert.equal(defaults.primaryLanguage, 'en-US');
  assert.equal(defaults.secondaryLanguage, '');
  assert.deepEqual(defaults.defaultSources, ['tmdb']);
  assert.equal(defaults.defaultSyncMode, 'numbering');
  assert.equal(defaults.seasonsCollapsed, false);
  assert.deepEqual(defaults.nameSyncConfig, {
    threshold: 0.95,
    sameDateBonus: 0,
    sameNumberBonus: 0.15,
  });
});
