import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyEpisodesWithFinales,
  getFinaleLabel,
  getFinaleSummary,
  getSeasonFinaleMap,
  translateShowStatus,
} from './finaleDetector';
import type { RawEpisode } from '../types/tmdb';

function ep(
  s: number,
  e: number,
  overrides: Partial<RawEpisode> = {}
): RawEpisode {
  return {
    s,
    e,
    title: `Épisode ${s}.${e}`,
    overview: '',
    air: '2020-05-01',
    rating: 8.5,
    votes: 100,
    still: '',
    ...overrides,
  };
}

test('identifies season finales and series finale on an ended multi-season show', () => {
  const raw = [
    ep(1, 1),
    ep(1, 2),
    ep(1, 7),
    ep(2, 1),
    ep(2, 13),
    ep(3, 1),
    ep(3, 16),
  ];

  const classified = classifyEpisodesWithFinales(
    raw,
    {
      status: 'Ended',
      seasons: [
        { season_number: 1, episode_count: 7 },
        { season_number: 2, episode_count: 13 },
        { season_number: 3, episode_count: 16 },
      ],
      next_episode_to_air: null,
    },
    '2026-01-01'
  );

  assert.equal(classified[0].finaleKind, null);
  assert.equal(classified[1].finaleKind, null);
  assert.equal(classified[2].finaleKind, 'season_finale');
  assert.equal(classified[3].finaleKind, null);
  assert.equal(classified[4].finaleKind, 'season_finale');
  assert.equal(classified[5].finaleKind, null);
  assert.equal(classified[6].finaleKind, 'series_finale');
  assert.equal(classified[6].code, 'S03E16');

  const summary = getFinaleSummary(classified);
  assert.equal(summary.seriesFinale?.code, 'S03E16');
  assert.equal(summary.seasonFinales.length, 2);
  assert.equal(summary.totalFinales, 3);
});

test('marks last episode of canceled show as series finale even with explicit finale episode_type', () => {
  const raw = [
    ep(1, 1, { episodeType: 'standard' }),
    ep(1, 10, { episodeType: 'finale' }),
  ];

  const classified = classifyEpisodesWithFinales(raw, {
    status: 'Canceled',
    seasons: [{ season_number: 1, episode_count: 10 }],
    next_episode_to_air: null,
  });

  assert.equal(classified[0].finaleKind, null);
  assert.equal(classified[1].finaleKind, 'series_finale');
});

test('does not mark series finale on a returning series, marks season finales instead', () => {
  const raw = [
    ep(1, 1, { air: '2022-02-18' }),
    ep(1, 9, { air: '2022-04-08', episodeType: 'finale' }),
    ep(2, 1, { air: '2025-01-17' }),
    ep(2, 10, { air: '2025-03-21', episodeType: 'finale' }),
  ];

  const classified = classifyEpisodesWithFinales(
    raw,
    {
      status: 'Returning Series',
      seasons: [
        { season_number: 1, episode_count: 9 },
        { season_number: 2, episode_count: 10 },
      ],
      next_episode_to_air: null,
    },
    '2026-01-01'
  );

  assert.equal(classified[1].finaleKind, 'season_finale');
  assert.equal(classified[3].finaleKind, 'season_finale');

  const summary = getFinaleSummary(classified);
  assert.equal(summary.seriesFinale, null);
  assert.equal(summary.seasonFinales.length, 2);
});

test('does not falsely label an incomplete currently airing season as a finale', () => {
  const raw = [
    ep(1, 1, { air: '2024-01-01' }),
    ep(1, 8, { air: '2024-03-01' }),
    ep(2, 1, { air: '2026-12-01' }),
    ep(2, 2, { air: '2026-12-19' }),
  ];

  const classified = classifyEpisodesWithFinales(
    raw,
    {
      status: 'Returning Series',
      seasons: [
        { season_number: 1, episode_count: 8 },
        { season_number: 2, episode_count: 10 },
      ],
      next_episode_to_air: { season_number: 2, episode_number: 2, air_date: '2026-12-19' },
    },
    '2026-12-12'
  );

  assert.equal(classified[1].finaleKind, 'season_finale');
  assert.equal(classified[3].finaleKind, null);
});

test('preserves mid_season_finale when TMDB episode_type is mid_season', () => {
  const raw = [
    ep(4, 1),
    ep(4, 5, { episodeType: 'mid_season' }),
    ep(4, 10, { episodeType: 'finale' }),
  ];

  const classified = classifyEpisodesWithFinales(raw, {
    status: 'Ended',
    seasons: [{ season_number: 4, episode_count: 10 }],
  });

  assert.equal(classified[1].finaleKind, 'mid_season_finale');
  assert.equal(classified[2].finaleKind, 'series_finale');

  const map = getSeasonFinaleMap(classified);
  assert.equal(map.get(4)?.e, 10);
});

test('ignores season 0 specials for finale classification', () => {
  const raw = [ep(0, 1), ep(1, 1), ep(1, 5)];
  const classified = classifyEpisodesWithFinales(raw, {
    status: 'Ended',
    seasons: [{ season_number: 1, episode_count: 5 }],
  });

  assert.equal(classified[0].finaleKind, null);
  assert.equal(classified[2].finaleKind, 'series_finale');
});

test('label and status translations return clean French labels', () => {
  assert.equal(getFinaleLabel('series_finale'), 'Final de série');
  assert.equal(getFinaleLabel('season_finale'), 'Final de saison');
  assert.equal(getFinaleLabel('mid_season_finale'), 'Final de mi-saison');
  assert.equal(translateShowStatus('Ended'), 'Terminée');
  assert.equal(translateShowStatus('Returning Series'), 'En cours');
  assert.equal(translateShowStatus('Canceled'), 'Annulée');
});
