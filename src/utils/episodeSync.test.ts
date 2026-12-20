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

test('alignEpisodesAcrossSources matches prose numbers on one side while blocking conflicting numbers and part/episode markers', () => {
  const tmdb = [
    {
      ...makeEp(1, 13, 'Affaire Stéphanie Fauviaux • La vérité au bout de 17 ans', '2021-04-24'),
      secondaryTitle: 'Episode 13',
    },
    makeEp(2, 1, 'Le final (Partie 2)', '2022-01-02'),
    makeEp(2, 2, 'La suite (2e partie)', '2022-01-09'),
    makeEp(2, 3, 'Episode 13', '2022-01-16'),
    makeEp(2, 4, 'Affaire X • 17 ans', '2022-01-23'),
    makeEp(2, 5, 'Affaire Y • 10 ans', '2022-01-30'),
  ];
  const tvdb = [
    {
      ...makeEp(1, 13, 'Affaire Stéphanie Fauviaux', '2021-04-24'),
      secondaryTitle: 'Stéphanie Fauviaux affair',
    },
    makeEp(2, 1, 'Le final', '2022-01-02'),
    makeEp(2, 2, 'La suite', '2022-01-09'),
    makeEp(2, 3, 'Episode', '2022-01-16'),
    makeEp(2, 4, 'Affaire X (17 ans)', '2022-01-23'),
    makeEp(2, 5, 'Affaire Y (20 ans)', '2022-01-30'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });

  const s1e13 = result.filteredRows.find(
    r => r.cells.tmdb?.title === 'Affaire Stéphanie Fauviaux • La vérité au bout de 17 ans'
  );
  assert.ok(s1e13);
  assert.equal(s1e13.cells.tvdb?.title, 'Affaire Stéphanie Fauviaux');

  const affaireX = result.filteredRows.find(r => r.cells.tmdb?.title === 'Affaire X • 17 ans');
  assert.ok(affaireX);
  assert.equal(affaireX.cells.tvdb?.title, 'Affaire X (17 ans)');

  const finalPart2 = result.filteredRows.find(r => r.cells.tmdb?.title === 'Le final (Partie 2)');
  assert.ok(finalPart2);
  assert.equal(finalPart2.cells.tvdb, null);

  const suite2e = result.filteredRows.find(r => r.cells.tmdb?.title === 'La suite (2e partie)');
  assert.ok(suite2e);
  assert.equal(suite2e.cells.tvdb, null);

  const ep13 = result.filteredRows.find(r => r.cells.tmdb?.title === 'Episode 13');
  assert.ok(ep13);
  assert.equal(ep13.cells.tvdb, null);

  const affaireY = result.filteredRows.find(r => r.cells.tmdb?.title === 'Affaire Y • 10 ans');
  assert.ok(affaireY);
  assert.equal(affaireY.cells.tvdb, null);
});

test('alignEpisodesAcrossSources uses configurable threshold and same-date/same-number bonuses for partial title matches', () => {
  const tmdb = [
    {
      ...makeEp(1, 6, "Affaire Berrehouc • L'ADN au cœur de l'enquête", '2021-03-06'),
      secondaryTitle: 'Episode 6',
    },
  ];
  const tvdb = [
    {
      ...makeEp(1, 6, 'Affaire Katell Berrehouc', '2021-03-06'),
      secondaryTitle: 'Katell Berrehouc affair',
    },
  ];

  // Default config (72% threshold, +20% date, +15% numbering): 0.48 + 0.20 + 0.15 = 0.83 -> match
  const matchedDefault = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });
  assert.equal(matchedDefault.allRowsCount, 1);
  assert.equal(matchedDefault.filteredRows[0].cells.tvdb?.title, 'Affaire Katell Berrehouc');

  // Strict threshold (90%): 0.83 < 0.90 -> no match
  const strictResult = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.9, sameDateBonus: 0.2, sameNumberBonus: 0.15 },
  });
  assert.equal(strictResult.allRowsCount, 2);

  // Zero bonuses with default 72% threshold: 0.48 < 0.72 -> no match
  const noBonusResult = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.72, sameDateBonus: 0, sameNumberBonus: 0 },
  });
  assert.equal(noBonusResult.allRowsCount, 2);
});


