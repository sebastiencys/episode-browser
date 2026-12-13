import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatProviderLanguageBadge,
  getBaseLanguageCode,
  getLanguageMeta,
  normalizeLocaleCode,
  toTvdbLanguageCode,
  validateIsoLocale,
} from './localeLanguages';

test('normalizeLocaleCode and language code helpers map BCP-47 locales cleanly', () => {
  assert.equal(normalizeLocaleCode('fr-fr'), 'fr-FR');
  assert.equal(normalizeLocaleCode('en_gb'), 'en-GB');
  assert.equal(normalizeLocaleCode('ja'), 'ja');
  assert.equal(normalizeLocaleCode('invalid/../../x', 'fr-FR'), 'fr-FR');

  assert.equal(getBaseLanguageCode('fr-FR'), 'fr');
  assert.equal(toTvdbLanguageCode('fr-FR'), 'fra');
  assert.equal(toTvdbLanguageCode('en-GB'), 'eng');
  assert.equal(toTvdbLanguageCode('ja-JP'), 'jpn');
  assert.equal(toTvdbLanguageCode('de-DE'), 'deu');
  assert.equal(toTvdbLanguageCode('sv-SE'), 'swe');
});

test('getLanguageMeta and formatProviderLanguageBadge return clean flags and combined labels', () => {
  const fr = getLanguageMeta('fr-FR');
  assert.equal(fr.flag, '🇫🇷');
  assert.equal(fr.shortCode, 'FR');

  const uk = getLanguageMeta('en-GB');
  assert.equal(uk.flag, '🇬🇧');
  assert.equal(uk.shortCode, 'EN');

  const se = getLanguageMeta('sv-SE');
  assert.equal(se.flag, '🇸🇪');
  assert.equal(se.shortCode, 'SV');

  const single = formatProviderLanguageBadge('fr-FR', '');
  assert.equal(single.flagText, '🇫🇷');
  assert.equal(single.codeText, 'FR');

  const bilingual = formatProviderLanguageBadge('fr-FR', 'en-US');
  assert.equal(bilingual.flagText, '🇫🇷/🇺🇸');
  assert.equal(bilingual.codeText, 'FR+EN');
  assert.equal(bilingual.fullText, '🇫🇷 FR + 🇺🇸 EN');

  const sameBase = formatProviderLanguageBadge('en-US', 'en-GB');
  assert.equal(sameBase.codeText, 'EN');
});

test('validateIsoLocale validates ISO 639 / ISO 3166 codes and rejects invalid inputs', () => {
  const fr = validateIsoLocale('fr-fr');
  assert.equal(fr.valid, true);
  assert.equal(fr.normalized, 'fr-FR');
  assert.equal(fr.flag, '🇫🇷');

  const sv = validateIsoLocale('sv-se');
  assert.equal(sv.valid, true);
  assert.equal(sv.normalized, 'sv-SE');
  assert.equal(sv.flag, '🇸🇪');

  const shortEn = validateIsoLocale('en');
  assert.equal(shortEn.valid, true);
  assert.equal(shortEn.normalized, 'en');

  assert.equal(validateIsoLocale('').valid, false);
  assert.equal(validateIsoLocale('').isEmpty, true);
  assert.equal(validateIsoLocale('xx').valid, false);
  assert.equal(validateIsoLocale('fr-ZZ').valid, false);
  assert.equal(validateIsoLocale('und').valid, false);
  assert.equal(validateIsoLocale('fr/../../').valid, false);
});
