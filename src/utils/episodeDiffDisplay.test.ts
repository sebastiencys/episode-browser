import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDateDeltaDays,
  computeTitleDiffSegments,
  formatDateDeltaLabel,
  parseIsoDateUtcMs,
  resolveBestReferenceTitle,
} from './episodeDiffDisplay';

test('parseIsoDateUtcMs, computeDateDeltaDays, and formatDateDeltaLabel handle valid and invalid dates', () => {
  assert.equal(parseIsoDateUtcMs(''), null);
  assert.equal(parseIsoDateUtcMs('2023-02-29'), null);
  assert.equal(parseIsoDateUtcMs('not-a-date'), null);
  assert.ok(typeof parseIsoDateUtcMs('2024-02-29') === 'number');

  assert.equal(computeDateDeltaDays('2023-11-11', '2023-11-18'), 7);
  assert.equal(computeDateDeltaDays('2023-11-18', '2023-11-16'), -2);
  assert.equal(computeDateDeltaDays('2023-11-11', '2023-11-11'), 0);
  assert.equal(computeDateDeltaDays('2023-11-11', ''), null);

  assert.equal(formatDateDeltaLabel(7), '+7 j');
  assert.equal(formatDateDeltaLabel(-2), '-2 j');
  assert.equal(formatDateDeltaLabel(0), '');
  assert.equal(formatDateDeltaLabel(null), '');
});

test('computeTitleDiffSegments highlights differing words while preserving punctuation and folding accents/zeros', () => {
  const segs = computeTitleDiffSegments(
    'Émission N° 07 : Du Samedi 11 novembre',
    'Emission n° 7 - Spéciale'
  );
  assert.equal(segs.map(s => s.text).join(''), 'Émission N° 07 : Du Samedi 11 novembre');

  const diffTexts = segs.filter(s => s.diff).map(s => s.text);
  assert.ok(diffTexts.includes('Du'));
  assert.ok(diffTexts.includes('Samedi'));
  assert.ok(diffTexts.includes('11'));
  assert.ok(diffTexts.includes('novembre'));

  const sameJoined = segs
    .filter(s => !s.diff)
    .map(s => s.text)
    .join('');
  assert.ok(sameJoined.includes('Émission'));
  assert.ok(sameJoined.includes('07'));
  assert.ok(sameJoined.includes(':'));
});

test('computeTitleDiffSegments leaves title unhighlighted when reference is empty', () => {
  assert.deepEqual(computeTitleDiffSegments('Pilot', ''), [{ text: 'Pilot', diff: false }]);
  assert.deepEqual(computeTitleDiffSegments('', 'Pilot'), []);
});

test('resolveBestReferenceTitle compares English cells against secondary English reference titles', () => {
  const tmdbBilingual = {
    title: 'Le mariage de Figaro',
    secondaryTitle: 'Marriage of Figaro',
    language: 'fr-FR',
    secondaryLanguage: 'en-US',
  };
  const omdbExact = {
    title: 'Marriage of Figaro',
    language: 'en-US',
  };
  const omdbMinorDiff = {
    title: 'The Marriage of Figaro',
    language: 'en-US',
  };

  assert.equal(resolveBestReferenceTitle(omdbExact, tmdbBilingual), 'Marriage of Figaro');
  assert.equal(resolveBestReferenceTitle(omdbMinorDiff, tmdbBilingual), 'Marriage of Figaro');

  const minorSegs = computeTitleDiffSegments(
    omdbMinorDiff.title,
    resolveBestReferenceTitle(omdbMinorDiff, tmdbBilingual) || ''
  );
  assert.deepEqual(
    minorSegs.filter(s => s.diff).map(s => s.text),
    ['The']
  );

  // When reference has no secondary English title, avoid comparing EN words against FR title
  const tmdbFrOnly = {
    title: 'Le mariage de Figaro',
    language: 'fr-FR',
  };
  assert.equal(resolveBestReferenceTitle(omdbExact, tmdbFrOnly), null);
});
