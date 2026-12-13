import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClassifiedEpisode } from '../types/tmdb';
import {
  alignEpisodesAcrossSources,
  normalizeEpisodeTitle,
  sortSourcesCanonical,
} from './episodeSync';

function makeEp(
  s: number,
  e: number,
  title: string,
  air = '2013-01-01',
  finaleKind: ClassifiedEpisode['finaleKind'] = null
): ClassifiedEpisode {
  const code = `S${String(s).padStart(2, '0')}E${String(e).padStart(2, '0')}`;
  return {
    s,
    e,
    code,
    title,
    overview: '',
    air,
    rating: 8.5,
    votes: 100,
    still: '',
    finaleKind,
    isFinalEpisode: finaleKind !== null,
  };
}

test('sortSourcesCanonical keeps TMDB, TVDB, IMDb order and deduplicates', () => {
  assert.deepEqual(sortSourcesCanonical(['imdb', 'tmdb', 'imdb']), ['tmdb', 'imdb']);
  assert.deepEqual(sortSourcesCanonical(['tvdb', 'imdb', 'tmdb']), ['tmdb', 'tvdb', 'imdb']);
});

test('alignEpisodesAcrossSources aligns by numbering across 3 providers and flags missing/diff cells', () => {
  const tmdb = [
    makeEp(1, 1, 'Chute libre', '2008-01-20'),
    makeEp(1, 2, 'Le Choix', '2008-01-27'),
    makeEp(1, 3, 'Dérapage', '2008-02-10', 'season_finale'),
  ];
  const tvdb = [
    makeEp(1, 1, 'Chute libre', '2008-01-20'),
    makeEp(1, 2, 'Cat’s in the Bag...', '2008-01-28'),
  ];
  const imdb = [
    makeEp(1, 1, 'Pilot', '2008-01-20'),
    makeEp(1, 2, 'Cat’s in the Bag...', '2008-01-27'),
    makeEp(1, 3, '...And the Bag’s in the River', '2008-02-10', 'season_finale'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb', 'imdb'],
    episodesBySource: { tmdb, tvdb, imdb },
    loadedSources: ['tmdb', 'tvdb', 'imdb'],
    syncMode: 'numbering',
    query: '',
    season: 'all',
  });

  assert.equal(result.allRowsCount, 3);
  assert.equal(result.groupedBySeason.length, 1);

  const row1 = result.filteredRows[0];
  assert.equal(row1.cells.tmdb?.code, 'S01E01');
  assert.equal(row1.cells.tvdb?.code, 'S01E01');
  assert.equal(row1.cells.imdb?.code, 'S01E01');
  assert.equal(row1.diffs.hasNumberMismatch, false);
  assert.equal(row1.diffs.hasTitleMismatch, true);
  assert.equal(row1.diffs.hasAnyDiff, false);
  assert.equal(row1.diffs.hasMissing, false);

  const row2 = result.filteredRows[1];
  assert.equal(row2.diffs.hasDateMismatch, true);

  const row3 = result.filteredRows[2];
  assert.equal(row3.cells.tvdb, null);
  assert.equal(row3.diffs.hasMissing, true);
});

test('alignEpisodesAcrossSources aligns by name even when season/episode numbering differs', () => {
  const tmdb = [
    makeEp(1, 1, 'Pilot', '2010-01-01'),
    makeEp(2, 1, 'État critique', '2011-01-01'),
    makeEp(2, 2, 'Part 1', '2011-01-08'),
    makeEp(2, 3, 'Part 2', '2011-01-15'),
    makeEp(5, 14, 'Seul au monde (Ozymandias)', '2013-09-15'),
  ];
  const tvdb = [
    makeEp(1, 1, 'Pilot', '2010-01-01'),
    makeEp(1, 14, 'Etat critique!', '2011-01-01'),
    makeEp(2, 2, 'Part 2', '2011-01-15'),
    makeEp(5, 14, 'Ozymandias', '2013-09-15'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });

  assert.equal(result.allRowsCount, 5);

  const ozymandiasRow = result.filteredRows.find(
    r => r.cells.tmdb?.title === 'Seul au monde (Ozymandias)'
  );
  assert.ok(ozymandiasRow);
  assert.equal(ozymandiasRow.cells.tvdb?.title, 'Ozymandias');

  const critiqueRow = result.filteredRows.find(r => r.cells.tmdb?.title === 'État critique');
  assert.ok(critiqueRow);
  assert.equal(critiqueRow.cells.tmdb?.code, 'S02E01');
  assert.equal(critiqueRow.cells.tvdb?.code, 'S01E14');
  assert.equal(critiqueRow.diffs.hasNumberMismatch, true);
  assert.equal(critiqueRow.diffs.hasTitleMismatch, false);

  // "Part 1" must NOT falsely match "Part 2"
  const part1Row = result.filteredRows.find(r => r.cells.tmdb?.title === 'Part 1');
  const part2Row = result.filteredRows.find(r => r.cells.tmdb?.title === 'Part 2');
  assert.ok(part1Row);
  assert.ok(part2Row);
  assert.equal(part1Row.cells.tvdb, null);
  assert.equal(part2Row.cells.tvdb?.title, 'Part 2');
});

test('alignEpisodesAcrossSources aligns by air date including same-day double episodes', () => {
  const tmdb = [
    makeEp(1, 1, 'Première partie', '2020-05-01'),
    makeEp(1, 2, 'Deuxième partie', '2020-05-01'),
  ];
  const imdb = [
    makeEp(1, 1, 'Part One', '2020-05-01'),
    makeEp(1, 2, 'Part Two', '2020-05-01'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'imdb'],
    episodesBySource: { tmdb, imdb },
    loadedSources: ['tmdb', 'imdb'],
    syncMode: 'date',
    query: '',
    season: 'all',
  });

  assert.equal(result.allRowsCount, 2);
  assert.equal(result.filteredRows[0].cells.tmdb?.title, 'Première partie');
  assert.equal(result.filteredRows[0].cells.imdb?.title, 'Part One');
  assert.equal(result.filteredRows[1].cells.tmdb?.title, 'Deuxième partie');
  assert.equal(result.filteredRows[1].cells.imdb?.title, 'Part Two');
});

test('alignEpisodesAcrossSources filters rows across any matching provider on search or season', () => {
  const tmdb = [
    makeEp(1, 1, 'Chute libre', '2008-01-20'),
    makeEp(5, 14, 'Seul au monde', '2013-09-15'),
  ];
  const imdb = [
    makeEp(1, 1, 'Pilot', '2008-01-20'),
    makeEp(5, 14, 'Ozymandias', '2013-09-15'),
  ];

  const byImdbTitle = alignEpisodesAcrossSources({
    sources: ['tmdb', 'imdb'],
    episodesBySource: { tmdb, imdb },
    loadedSources: ['tmdb', 'imdb'],
    syncMode: 'numbering',
    query: 'Ozymandias',
    season: 'all',
  });

  assert.equal(byImdbTitle.filteredRows.length, 1);
  assert.equal(byImdbTitle.filteredRows[0].cells.tmdb?.title, 'Seul au monde');
  assert.equal(byImdbTitle.filteredRows[0].cells.imdb?.title, 'Ozymandias');

  assert.equal(normalizeEpisodeTitle('  Épisode: L’Âge d’Or! '), 'episode lage dor');
});

test('alignEpisodesAcrossSources aligns FR episode with EN provider via secondaryTitle in name mode', () => {
  const tmdb = [{ ...makeEp(1, 2, 'Le Choix', '2008-01-27'), secondaryTitle: "Cat's in the Bag..." }];
  const imdb = [makeEp(1, 3, "Cat's in the Bag...", '2008-01-27')];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'imdb'],
    episodesBySource: { tmdb, imdb },
    loadedSources: ['tmdb', 'imdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });

  assert.equal(result.allRowsCount, 1);
  assert.equal(result.filteredRows[0].cells.tmdb?.title, 'Le Choix');
  assert.equal(result.filteredRows[0].cells.imdb?.title, "Cat's in the Bag...");
});
