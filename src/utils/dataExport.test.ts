import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_SCHEMA_VERSION,
  buildAppBackupPayload,
  buildComparisonCsv,
  buildComparisonMarkdown,
  parseAppBackupPayload,
} from './dataExport';
import type { AlignedSeasonGroup } from './episodeSync';

test('backup payload round-trip sanitizes preferences and never requires API keys', () => {
  const payload = buildAppBackupPayload({
    primaryLanguage: 'fr-FR',
    secondaryLanguage: 'en-US',
    seasonsCollapsedPreference: true,
    defaultSources: ['tmdb', 'tvdb'],
    defaultSyncMode: 'name',
    pinnedShows: [1396, 258266],
    pinnedGenres: ['Drame'],
    recentSearches: ['Breaking Bad'],
    manualExternalIds: { '258266': { tvdb_id: 444444, imdb_id: 'tt1234567' } },
    manualPairings: {
      '258266': {
        pairings: [{ id: 'tmdb:2:1|tvdb:2:2', cells: { tmdb: '2:1', tvdb: '2:2' } }],
        detached: ['tvdb:2:1'],
      },
    },
  });

  assert.equal(payload.version, BACKUP_SCHEMA_VERSION);
  assert.ok(typeof payload.exportedAt === 'string' && payload.exportedAt.length > 0);

  const parsed = parseAppBackupPayload(JSON.stringify(payload));
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.payload?.primaryLanguage, 'fr-FR');
  assert.equal(parsed.payload?.secondaryLanguage, 'en-US');
  assert.equal(parsed.payload?.seasonsCollapsedPreference, true);
  assert.deepEqual(parsed.payload?.defaultSources, ['tmdb', 'tvdb']);
  assert.equal(parsed.payload?.defaultSyncMode, 'name');
  assert.deepEqual(parsed.payload?.pinnedShows, [1396, 258266]);
  assert.deepEqual(parsed.payload?.manualExternalIds, {
    '258266': { tvdb_id: 444444, imdb_id: 'tt1234567' },
  });
  assert.deepEqual(parsed.payload?.manualPairings, {
    '258266': {
      pairings: [{ id: 'tmdb:2:1|tvdb:2:2', cells: { tmdb: '2:1', tvdb: '2:2' } }],
      detached: ['tvdb:2:1'],
    },
  });

  assert.ok(parseAppBackupPayload('{invalid').error);
  assert.ok(parseAppBackupPayload('[]').error);
  assert.ok(parseAppBackupPayload('{"unrelated":true}').error);
});

test('buildComparisonCsv escapes quotes/commas and tags diff details accurately', () => {
  const groups: AlignedSeasonGroup[] = [
    {
      season: 1,
      rows: [
        {
          key: 'r1',
          sortSeason: 1,
          sortEpisode: 1,
          cells: {
            tmdb: {
              s: 1,
              e: 1,
              code: 'S01E01',
              title: 'Pilot, "Part 1"',
              secondaryTitle: 'Chute libre',
              overview: '',
              air: '2008-01-20',
              rating: 8.5,
              votes: 100,
              still: '',
              finaleKind: null,
              isFinalEpisode: false,
            },
            tvdb: null,
          },
          diffs: {
            hasAnyDiff: true,
            hasMissing: true,
            hasNumberMismatch: false,
            hasTitleMismatch: false,
            hasDateMismatch: false,
            hasFinaleMismatch: false,
          },
        },
      ],
    },
  ];

  const csv = buildComparisonCsv(['tmdb', 'tvdb'], groups);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 2);
  assert.equal(
    lines[0],
    'Saison,Ecart,Detail_ecarts,TMDB_Code,TMDB_Titre,TMDB_Titre_secondaire,TMDB_Date,TVDB_Code,TVDB_Titre,TVDB_Titre_secondaire,TVDB_Date'
  );
  assert.equal(
    lines[1],
    '1,oui,absent,S01E01,"Pilot, ""Part 1""",Chute libre,2008-01-20,,,,'
  );
});

test('buildComparisonMarkdown formats tables, escapes pipes, and labels Season 0', () => {
  const groups: AlignedSeasonGroup[] = [
    {
      season: 0,
      rows: [
        {
          key: 's0r1',
          sortSeason: 0,
          sortEpisode: 1,
          cells: {
            tmdb: {
              s: 0,
              e: 1,
              code: 'S00E01',
              title: 'Special | Bonus',
              overview: '',
              air: '2008-01-01',
              rating: 0,
              votes: 0,
              still: '',
              finaleKind: null,
              isFinalEpisode: false,
            },
            tvdb: null,
          },
          diffs: {
            hasAnyDiff: true,
            hasMissing: true,
            hasNumberMismatch: false,
            hasTitleMismatch: false,
            hasDateMismatch: false,
            hasFinaleMismatch: false,
          },
        },
      ],
    },
  ];

  const md = buildComparisonMarkdown('Breaking Bad', ['tmdb', 'tvdb'], groups, {
    onlyDiffs: true,
  });
  assert.match(md, /^# Breaking Bad — Écarts/m);
  assert.match(md, /^## Saison 0 \(Spéciaux\)/m);
  assert.match(md, /\*\*S00E01\*\* Special \\\| Bonus \(2008-01-01\) \| — \| absent \|/);
});

