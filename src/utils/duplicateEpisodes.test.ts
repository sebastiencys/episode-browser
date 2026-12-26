import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ClassifiedEpisode } from '../types/tmdb';
import {
  detectDuplicateEpisodesInSource,
  detectDuplicatesAcrossSources,
  isGenericEpisodeTitle,
} from './duplicateEpisodes';

function makeEp(overrides: Partial<ClassifiedEpisode> & { s: number; e: number; title: string }): ClassifiedEpisode {
  const code = `S${String(overrides.s).padStart(2, '0')}E${String(overrides.e).padStart(2, '0')}`;
  return {
    s: overrides.s,
    e: overrides.e,
    code,
    title: overrides.title,
    secondaryTitle: overrides.secondaryTitle,
    overview: overrides.overview ?? '',
    air: overrides.air ?? '',
    rating: overrides.rating ?? 0,
    votes: overrides.votes ?? 0,
    still: overrides.still ?? '',
    finaleKind: overrides.finaleKind ?? null,
    isFinalEpisode: overrides.isFinalEpisode ?? false,
    episodeId: overrides.episodeId,
  };
}

describe('isGenericEpisodeTitle', () => {
  it('flags placeholder titles and numeric-only titles', () => {
    assert.equal(isGenericEpisodeTitle(''), true);
    assert.equal(isGenericEpisodeTitle('tbd'), true);
    assert.equal(isGenericEpisodeTitle('episode 1'), true);
    assert.equal(isGenericEpisodeTitle('emission 42'), true);
    assert.equal(isGenericEpisodeTitle('12'), true);
    assert.equal(isGenericEpisodeTitle('le mariage de figaro'), false);
  });
});

describe('detectDuplicateEpisodesInSource', () => {
  it('groups exact title duplicates with the lowest numbering as primary', () => {
    const episodes = [
      makeEp({ s: 2, e: 4, title: 'La grande aventure', air: '2022-05-01' }),
      makeEp({ s: 1, e: 2, title: 'La grande aventure', air: '2021-01-10' }),
      makeEp({ s: 3, e: 1, title: 'La grande aventure!', air: '2023-02-01' }),
      makeEp({ s: 1, e: 3, title: 'Un autre épisode', air: '2021-01-17' }),
    ];

    const groups = detectDuplicateEpisodesInSource('tmdb', episodes, { includeSpecials: false });
    assert.equal(groups.length, 1);
    assert.equal(groups[0].primary.code, 'S01E02');
    assert.deepEqual(
      groups[0].duplicates.map(d => d.episode.code),
      ['S02E04', 'S03E01']
    );
    assert.equal(groups[0].strongestReason, 'exact_title');
  });

  it('prioritizes exact_title_and_date when title and air date both match', () => {
    const episodes = [
      makeEp({ s: 1, e: 1, title: 'Le pilote', air: '2020-09-01' }),
      makeEp({ s: 1, e: 2, title: 'Le pilote', air: '2020-09-01' }),
    ];

    const groups = detectDuplicateEpisodesInSource('tvdb', episodes, { includeSpecials: false });
    assert.equal(groups.length, 1);
    assert.equal(groups[0].strongestReason, 'exact_title_and_date');
    assert.equal(groups[0].duplicates[0].reason, 'exact_title_and_date');
  });

  it('ignores Season 0 when includeSpecials is false and includes it when true', () => {
    const episodes = [
      makeEp({ s: 0, e: 1, title: 'Noël à Paris', air: '2020-12-25' }),
      makeEp({ s: 1, e: 10, title: 'Noël à Paris', air: '2020-12-25' }),
    ];

    assert.equal(
      detectDuplicateEpisodesInSource('tmdb', episodes, { includeSpecials: false }).length,
      0
    );
    const withSpecials = detectDuplicateEpisodesInSource('tmdb', episodes, {
      includeSpecials: true,
    });
    assert.equal(withSpecials.length, 1);
    assert.equal(withSpecials[0].primary.code, 'S00E01');
    assert.equal(withSpecials[0].duplicates[0].episode.code, 'S01E10');
  });

  it('does not flag Part 1 and Part 2 or generic titles as duplicates', () => {
    const episodes = [
      makeEp({ s: 1, e: 1, title: 'Le grand final (Partie 1)', air: '2021-05-01' }),
      makeEp({ s: 1, e: 2, title: 'Le grand final (Partie 2)', air: '2021-05-08' }),
      makeEp({ s: 2, e: 1, title: 'Episode 1', air: '2022-01-01' }),
      makeEp({ s: 3, e: 1, title: 'Episode 1', air: '2023-01-01' }),
      makeEp({ s: 2, e: 2, title: 'TBD', air: '' }),
      makeEp({ s: 2, e: 3, title: 'TBD', air: '' }),
    ];

    const groups = detectDuplicateEpisodesInSource('tmdb', episodes, { includeSpecials: false });
    assert.equal(groups.length, 0);
  });

  it('detects same-date similar titles and secondary title matches', () => {
    const episodes = [
      makeEp({ s: 1, e: 5, title: 'L’affaire Durand • Partie spéciale', air: '2022-03-10' }),
      makeEp({ s: 1, e: 6, title: 'Affaire Durand', air: '2022-03-10' }),
      makeEp({
        s: 2,
        e: 1,
        title: 'Titre FR différent',
        secondaryTitle: 'The Hidden Valley',
        air: '2023-01-01',
      }),
      makeEp({
        s: 2,
        e: 9,
        title: 'Autre titre FR',
        secondaryTitle: 'The Hidden Valley',
        air: '2023-04-01',
      }),
    ];

    const groups = detectDuplicateEpisodesInSource('tmdb', episodes, { includeSpecials: false });
    assert.equal(groups.length, 2);
    assert.equal(groups[0].primary.code, 'S01E05');
    assert.equal(groups[0].duplicates[0].reason, 'same_date_similar_title');
    assert.equal(groups[1].primary.code, 'S02E01');
    assert.equal(groups[1].duplicates[0].episode.code, 'S02E09');
  });

  it('handles multi-source detection cleanly', () => {
    const res = detectDuplicatesAcrossSources(
      ['tmdb', 'tvdb'],
      {
        tmdb: [
          makeEp({ s: 1, e: 1, title: 'Les ombres du passé', air: '2021-01-01' }),
          makeEp({ s: 1, e: 8, title: 'Les ombres du passé', air: '2021-02-01' }),
        ],
        tvdb: [
          makeEp({ s: 1, e: 1, title: 'Alpha', air: '2021-01-01' }),
          makeEp({ s: 1, e: 2, title: 'Beta', air: '2021-01-08' }),
        ],
      },
      { includeSpecials: false }
    );
    assert.equal(res.tmdb.length, 1);
    assert.equal(res.tvdb.length, 0);
    assert.equal(res.imdb.length, 0);
  });
});
