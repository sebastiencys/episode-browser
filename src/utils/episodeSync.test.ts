import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClassifiedEpisode } from '../types/tmdb';
import {
  alignEpisodesAcrossSources,
  countDiffBreakdown,
  normalizeEpisodeTitle,
  rowMatchesDiffFilter,
  sanitizeNameSyncConfig,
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

  // Default config (72% threshold, +20% date, +15% numbering): 0.727 + 0.20 + 0.15 -> match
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

  // Strict threshold (80%) with zero bonuses: 0.727 < 0.80 -> no match
  const strictNoBonusResult = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.8, sameDateBonus: 0, sameNumberBonus: 0 },
  });
  assert.equal(strictNoBonusResult.allRowsCount, 2);

  // Strict threshold (80%) with date bonus (+10%): 0.727 + 0.10 = 0.827 >= 0.80 -> match
  const strictWithBonusResult = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.8, sameDateBonus: 0.1, sameNumberBonus: 0 },
  });
  assert.equal(strictWithBonusResult.allRowsCount, 1);
});

test('alignEpisodesAcrossSources ignores liaison stopwords and weights matches by raw character containment', () => {
  const tmdb = [
    makeEp(1, 1, 'La Chute', '2021-01-01'),
    makeEp(1, 2, 'The One with the Cat', '2021-01-08'),
    makeEp(1, 3, 'Affaire Chillou • 19 ans de recherches pour la vérité', '2021-02-20'),
  ];
  const tvdb = [
    makeEp(1, 1, 'Chute', '2021-01-01'),
    makeEp(1, 2, 'The One with the Dog', '2021-01-08'),
    makeEp(1, 3, 'Affaire Chantal de Chillou', '2021-02-13'),
  ];

  // User config (80% threshold, +30% date, +20% num):
  // - "La Chute" vs "Chute" -> 90% -> match
  // - "The One with the Cat" vs "... Dog" -> 33.3% + 30% + 20% = 83.3% (tested at default below)
  // - "Affaire Chillou" vs "Affaire Chantal de Chillou" -> 14/21 = 66.7% + 20% (num) = 86.7% >= 80% -> match
  const userResult = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.8, sameDateBonus: 0.3, sameNumberBonus: 0.2 },
  });

  const chuteRow = userResult.filteredRows.find(r => r.cells.tmdb?.title === 'La Chute');
  assert.ok(chuteRow);
  assert.equal(chuteRow.cells.tvdb?.title, 'Chute');

  const chillouRow = userResult.filteredRows.find(r =>
    r.cells.tmdb?.title.startsWith('Affaire Chillou')
  );
  assert.ok(chillouRow);
  assert.equal(chillouRow.cells.tvdb?.title, 'Affaire Chantal de Chillou');

  // With default settings (72% threshold, +20% date, +15% num):
  // Test unrelated titles on different date & number stay unmatched even in Pass 3.
  const catDiff = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: {
      tmdb: [makeEp(1, 2, 'The One with the Cat', '2021-01-08')],
      tvdb: [makeEp(1, 3, 'The One with the Dog', '2021-01-15')],
    },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });
  assert.equal(catDiff.allRowsCount, 2);

  // Without bonuses at default 72% threshold: "Affaire Chillou" (66.7%) < 72% -> NO match
  const noBonusChillou = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.72, sameDateBonus: 0, sameNumberBonus: 0 },
  });
  const chillouUnmatched = noBonusChillou.filteredRows.find(r =>
    r.cells.tmdb?.title.startsWith('Affaire Chillou')
  );
  assert.ok(chillouUnmatched);
  assert.equal(chillouUnmatched.cells.tvdb, null);
});

test('alignEpisodesAcrossSources runs Pass 3 fallback with 2x date and numbering bonuses on remaining unmatched episodes', () => {
  const tmdb = [
    makeEp(1, 1, 'Chute libre', '2008-01-20'),
    makeEp(1, 2, 'Le Choix', '2008-01-27'),
    makeEp(1, 3, 'Titre totalement différent A', '2008-02-03'),
    makeEp(1, 4, 'Part 1', '2008-02-10'),
  ];
  const tvdb = [
    makeEp(1, 1, 'Chute libre', '2008-01-20'),
    makeEp(1, 2, "Cat's in the Bag...", '2008-01-27'),
    makeEp(1, 3, 'Unrelated English Title B', '2008-02-10'), // different date
    makeEp(1, 4, 'Part 2', '2008-02-10'), // same date/number but explicit digit conflict
  ];

  // With user-like bonuses (+20% date, +15% num) and 70% threshold:
  // - S01E01: Pass 1 exact match
  // - S01E02: 0% title overlap -> fails Pass 2 -> Pass 3 gives 2*20% + 2*15% = 70% >= 70% -> MATCH
  // - S01E03: only same number (no same date) -> Pass 3 gives 2*15% = 30% < 70% -> NO match
  // - S01E04: "Part 1" vs "Part 2" -> explicit digit conflict -> BLOCKED even in Pass 3
  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.7, sameDateBonus: 0.2, sameNumberBonus: 0.15 },
  });

  const s1e2 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E02');
  assert.ok(s1e2);
  assert.equal(s1e2.cells.tvdb?.title, "Cat's in the Bag...");

  const s1e3 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E03');
  assert.ok(s1e3);
  assert.equal(s1e3.cells.tvdb, null);

  const s1e4 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E04');
  assert.ok(s1e4);
  assert.equal(s1e4.cells.tvdb, null);
});

test('alignEpisodesAcrossSources aligns double episodes combining prose digits and part numbers (e.g. années 70 (1) vs Partie 1)', () => {
  const tmdb = [
    {
      ...makeEp(1, 15, 'Affaire Brigitte Dewèvre • Le fait divers qui a bouleversé les années 70 (1)', '2021-05-08'),
      secondaryTitle: 'Episode 15',
    },
    {
      ...makeEp(1, 16, 'Affaire Brigitte Dewèvre • Le fait divers qui a bouleversé les années 70 (2)', '2021-05-08'),
      secondaryTitle: 'Episode 16',
    },
  ];
  const tvdb = [
    {
      ...makeEp(1, 15, 'Affaire Brigitte Dewèvre dite de « Bruay-en-Artois » – Partie 1', '2021-05-08'),
      secondaryTitle: 'Brigitte Dewèvre case known as “Bruay-en-Artois” – part 1',
    },
    {
      ...makeEp(1, 16, 'Affaire Brigitte Dewèvre dite de « Bruay-en-Artois » – Partie 2', '2021-05-08'),
      secondaryTitle: 'Brigitte Dewèvre case known as “Bruay-en-Artois” – part 2',
    },
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.8, sameDateBonus: 0.3, sameNumberBonus: 0.2 },
  });

  assert.equal(result.allRowsCount, 2);
  const s1e15 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E15');
  assert.ok(s1e15);
  assert.equal(s1e15.cells.tvdb?.code, 'S01E15');

  const s1e16 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E16');
  assert.ok(s1e16);
  assert.equal(s1e16.cells.tvdb?.code, 'S01E16');
});

test('alignEpisodesAcrossSources aligns double episodes containing numéro 1 / n°1 alongside (1)/(2) and Partie 1/Partie 2', () => {
  const tmdb = [
    {
      ...makeEp(5, 27, 'Affaire Lionel Cardon • Ennemi public numéro 1 (1)', '2025-02-15'),
      secondaryTitle: 'Episode 27',
    },
    {
      ...makeEp(5, 28, 'Affaire Lionel Cardon • Ennemi public numéro 1 (2)', '2025-02-15'),
      secondaryTitle: 'Episode 28',
    },
  ];
  const tvdb = [
    {
      ...makeEp(5, 27, 'Affaire Lionel Cardon, ennemi public n°1 – Partie 1', '2025-02-15'),
      secondaryTitle: 'Lionel Cardon affair, public enemy n°1 (part 1)',
    },
    {
      ...makeEp(5, 28, 'Affaire Lionel Cardon, ennemi public n°1 – Partie 2', '2025-02-15'),
      secondaryTitle: 'Lionel Cardon affair, public enemy n°1 (part 2)',
    },
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.8, sameDateBonus: 0.3, sameNumberBonus: 0.2 },
  });

  assert.equal(result.allRowsCount, 2);
  const s5e27 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S05E27');
  assert.ok(s5e27);
  assert.equal(s5e27.cells.tvdb?.code, 'S05E27');

  const s5e28 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S05E28');
  assert.ok(s5e28);
  assert.equal(s5e28.cells.tvdb?.code, 'S05E28');
});

test('alignEpisodesAcrossSources matches Émission N° 07/08/09 with Émission 7/8/9 [07] and blocks mismatched numbers', () => {
  const tmdb = [
    { ...makeEp(2, 1, 'Émission N° 07 : Du Samedi 11 novembre 2023', '2023-11-11'), secondaryTitle: 'Episode 1' },
    { ...makeEp(2, 2, 'Émission N° 08 : Du Samedi 18 novembre 2023', '2023-11-18'), secondaryTitle: 'Episode 2' },
    { ...makeEp(2, 3, 'Émission N° 09 : Du Samedi 25 novembre 2023', '2023-12-02'), secondaryTitle: 'Episode 3' },
    makeEp(2, 4, 'Émission N° 10 : Du Samedi 2 décembre 2023', '2023-12-09'),
  ];
  const tvdb = [
    makeEp(2, 1, 'Émission 7', '2023-11-11'),
    makeEp(2, 2, 'Émission 8', '2023-11-18'),
    makeEp(2, 3, 'Émission 9 [07]', '2023-11-25'),
    makeEp(2, 4, 'Émission 11 [10]', '2023-12-09'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });

  const s2e01 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S02E01');
  assert.equal(s2e01?.cells.tvdb?.title, 'Émission 7');

  const s2e02 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S02E02');
  assert.equal(s2e02?.cells.tvdb?.title, 'Émission 8');

  const s2e03 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S02E03');
  assert.equal(s2e03?.cells.tvdb?.title, 'Émission 9 [07]');

  // Émission N° 10 must NOT falsely match Émission 11 even though [10] appears in TVDB title
  const s2e04 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S02E04');
  assert.equal(s2e04?.cells.tvdb, null);
});

test('sanitizeNameSyncConfig allows bonuses up to 100%', () => {
  const clamped = sanitizeNameSyncConfig({
    threshold: 0.72,
    sameDateBonus: 1,
    sameNumberBonus: 1.5,
  });
  assert.equal(clamped.sameDateBonus, 1);
  assert.equal(clamped.sameNumberBonus, 1);
});

test('alignEpisodesAcrossSources populates matchInfoBySource for exact, fuzzy, and fallback matches', () => {
  const tmdb = [
    makeEp(1, 1, 'Pilot', '2020-01-01'),
    makeEp(1, 2, 'Affaire Chillou • 19 ans de recherches pour la vérité', '2020-01-08'),
    makeEp(1, 3, 'Alpha Beta Gamma', '2020-01-15'),
  ];
  const tvdb = [
    makeEp(1, 1, 'Pilot', '2020-01-01'),
    makeEp(1, 2, 'Affaire Chantal de Chillou', '2020-01-08'),
    makeEp(1, 3, 'Completely Different Name', '2020-01-15'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
    nameSyncConfig: { threshold: 0.7, sameDateBonus: 0.2, sameNumberBonus: 0.15 },
  });

  const r1 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E01');
  assert.equal(r1?.matchInfoBySource?.tvdb?.method, 'exact');

  const r2 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E02');
  assert.equal(r2?.matchInfoBySource?.tvdb?.method, 'fuzzy');
  assert.equal(r2?.matchInfoBySource?.tvdb?.dateBonus, 0.2);

  const r3 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E03');
  assert.equal(r3?.matchInfoBySource?.tvdb?.method, 'fallback');
  assert.equal(r3?.matchInfoBySource?.tvdb?.dateBonus, 0.4);
  assert.equal(r3?.matchInfoBySource?.tvdb?.numberBonus, 0.3);
});

test('countDiffBreakdown and rowMatchesDiffFilter track categories while keeping title opt-in', () => {
  const tmdb = [
    makeEp(1, 1, 'Chute libre', '2008-01-20'), // title-only diff
    makeEp(1, 2, 'Le Choix', '2008-01-27'), // date diff
    makeEp(1, 3, 'Final', '2008-02-03', 'season_finale'), // finale diff
    makeEp(1, 4, 'Exclusif', '2008-02-10'), // missing on tvdb
  ];
  const tvdb = [
    makeEp(1, 1, 'Pilot', '2008-01-20'),
    makeEp(1, 2, 'Le Choix', '2008-01-28'),
    makeEp(1, 3, 'Final', '2008-02-03'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'numbering',
    query: '',
    season: 'all',
  });

  const breakdown = countDiffBreakdown(result.filteredRows);
  assert.equal(breakdown.any, 3);
  assert.equal(breakdown.title, 1);
  assert.equal(breakdown.date, 1);
  assert.equal(breakdown.finale, 1);
  assert.equal(breakdown.missing, 1);
  assert.equal(breakdown.number, 0);

  assert.equal(result.filteredRows.filter(r => rowMatchesDiffFilter(r, 'all')).length, 3);
  assert.equal(result.filteredRows.filter(r => rowMatchesDiffFilter(r, 'title')).length, 1);
  assert.equal(result.filteredRows.filter(r => rowMatchesDiffFilter(r, 'missing')).length, 1);
});

test('alignEpisodesAcrossSources applies manualPairings and isolates detached episodes', () => {
  const tmdb = [
    makeEp(1, 1, 'Alpha', '2020-01-01'),
    makeEp(1, 2, 'Beta', '2020-01-08'),
  ];
  const tvdb = [
    makeEp(1, 1, 'Alpha TVDB', '2020-01-01'),
    makeEp(1, 2, 'Beta TVDB', '2020-01-08'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'numbering',
    query: '',
    season: 'all',
    manualPairings: {
      pairings: [{ id: 'tmdb:1:1|tvdb:1:2', cells: { tmdb: '1:1', tvdb: '1:2' } }],
      detached: ['tvdb:1:1'],
    },
  });

  const manualRow = result.filteredRows.find(r => r.manualPairingId === 'tmdb:1:1|tvdb:1:2');
  assert.ok(manualRow);
  assert.equal(manualRow.cells.tmdb?.title, 'Alpha');
  assert.equal(manualRow.cells.tvdb?.title, 'Beta TVDB');
  assert.equal(manualRow.matchInfoBySource?.tvdb?.method, 'manual');

  const detachedRow = result.filteredRows.find(r => r.isManualDetached);
  assert.ok(detachedRow);
  assert.equal(detachedRow.cells.tmdb, null);
  assert.equal(detachedRow.cells.tvdb?.title, 'Alpha TVDB');

  const tmdbBetaRow = result.filteredRows.find(r => r.cells.tmdb?.title === 'Beta');
  assert.ok(tmdbBetaRow);
  assert.equal(tmdbBetaRow.cells.tvdb, null);
});

test('alignEpisodesAcrossSources compares titles per language so matching EN secondary titles do not flag hasTitleMismatch', () => {
  const tmdb = [
    {
      ...makeEp(1, 1, 'Smoke gets in your eyes', '2007-07-19'),
      language: 'fr-FR',
    },
    {
      ...makeEp(1, 2, 'Ce que veulent les femmes', '2007-07-26'),
      secondaryTitle: 'Ladies Room',
      language: 'fr-FR',
      secondaryLanguage: 'en-US',
    },
    {
      ...makeEp(1, 3, 'Le mariage de Figaro', '2007-08-02'),
      secondaryTitle: 'Marriage of Figaro',
      language: 'fr-FR',
      secondaryLanguage: 'en-US',
    },
    {
      ...makeEp(1, 4, 'Nouveau départ', '2007-08-09'),
      secondaryTitle: 'New Amsterdam',
      language: 'fr-FR',
      secondaryLanguage: 'en-US',
    },
  ];
  const tvdb = [
    {
      ...makeEp(1, 1, 'Smoke Gets in Your Eyes', '2007-07-19'),
      language: 'fr-FR',
    },
    {
      ...makeEp(1, 2, 'Ce que veulent les femmes', '2007-07-26'),
      secondaryTitle: 'Ladies Room',
      language: 'fr-FR',
      secondaryLanguage: 'en-US',
    },
    {
      ...makeEp(1, 3, 'Le mariage de Figaro', '2007-08-02'),
      secondaryTitle: 'Marriage of Figaro',
      language: 'fr-FR',
      secondaryLanguage: 'en-US',
    },
    {
      ...makeEp(1, 4, 'Un autre titre FR', '2007-08-09'),
      secondaryTitle: 'New Amsterdam',
      language: 'fr-FR',
      secondaryLanguage: 'en-US',
    },
  ];
  const imdb = [
    { ...makeEp(1, 1, 'Smoke Gets in Your Eyes', '2007-07-19'), language: 'en-US' },
    { ...makeEp(1, 2, 'Ladies Room', '2007-07-26'), language: 'en-US' },
    { ...makeEp(1, 3, 'Marriage of Figaro', '2007-08-02'), language: 'en-US' },
    { ...makeEp(1, 4, 'New Amsterdam', '2007-08-09'), language: 'en-US' },
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb', 'imdb'],
    episodesBySource: { tmdb, tvdb, imdb },
    loadedSources: ['tmdb', 'tvdb', 'imdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });

  const byCode = (code: string) => result.filteredRows.find(r => r.cells.tmdb?.code === code);
  assert.equal(byCode('S01E01')?.diffs.hasTitleMismatch, false);
  assert.equal(byCode('S01E02')?.diffs.hasTitleMismatch, false);
  assert.equal(byCode('S01E03')?.diffs.hasTitleMismatch, false);
  // Real FR mismatch between TMDB and TVDB is still flagged
  assert.equal(byCode('S01E04')?.diffs.hasTitleMismatch, true);
});

test('attaches suspected duplicate TVDB orphan onto matched TMDB row in name mode', () => {
  const tmdb = [
    makeEp(1, 5, 'Les étonnantes enquêtes du bureau des ovnis', '2020-10-31'),
  ];
  const tvdb = [
    makeEp(1, 5, 'Les étonnantes enquêtes du bureau des ovnis', '2020-10-31'),
    makeEp(3, 5, 'Les étonnantes enquêtes du bureau des ovnis', '2023-11-05'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });

  // No orphan Saison 3 "Absent sur une source" row!
  assert.equal(result.allRowsCount, 1);
  assert.equal(result.filteredRows[0].diffs.hasMissing, false);
  const attached = result.filteredRows[0].duplicateEpisodesBySource?.tvdb ?? [];
  assert.equal(attached.length, 1);
  assert.equal(attached[0].episode.code, 'S03E05');

  // Searching or filtering by S03E05 / season 3 still finds the parent row
  const byQuery = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: 'S03E05',
    season: 'all',
  });
  assert.equal(byQuery.filteredRows.length, 1);

  const bySeason = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: '3',
  });
  assert.equal(bySeason.filteredRows.length, 1);
});

test('attaches suspected duplicate TMDB orphan symmetrically onto matched row and keeps Part 1/Part 2 separate', () => {
  const tmdb = [
    makeEp(1, 1, 'Le secret de la vallée', '2020-01-01'),
    makeEp(2, 4, 'Le secret de la vallée', '2021-02-01'),
    makeEp(1, 2, 'Le grand final (Partie 1)', '2020-01-08'),
    makeEp(1, 3, 'Le grand final (Partie 2)', '2020-01-15'),
  ];
  const tvdb = [
    makeEp(1, 1, 'Le secret de la vallée', '2020-01-01'),
    makeEp(1, 2, 'Le grand final (Partie 1)', '2020-01-08'),
  ];

  const result = alignEpisodesAcrossSources({
    sources: ['tmdb', 'tvdb'],
    episodesBySource: { tmdb, tvdb },
    loadedSources: ['tmdb', 'tvdb'],
    syncMode: 'name',
    query: '',
    season: 'all',
  });

  // S02E04 attaches to S01E01; S01E03 (Partie 2) stays separate!
  assert.equal(result.allRowsCount, 3);
  const first = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E01');
  assert.equal(first?.duplicateEpisodesBySource?.tmdb?.[0].episode.code, 'S02E04');
  const part2 = result.filteredRows.find(r => r.cells.tmdb?.code === 'S01E03');
  assert.equal(part2?.diffs.hasMissing, true);
});
