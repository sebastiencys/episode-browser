import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTmdbProxyRequest } from './tmdbProxy.ts';
import { ProviderValidationError } from './sourceProviders.ts';

test('validateTmdbProxyRequest allows valid TMDB paths and strips disallowed params', () => {
  assert.deepEqual(
    validateTmdbProxyRequest(
      {
        path: '/search/tv',
        params: { query: '  sur ecou  ', api_key: 'attacker', extra: 'drop' },
        language: 'fr',
      },
      { TMDB_API_KEY: 'server-secret' }
    ),
    {
      path: '/search/tv',
      params: { query: 'sur ecou' },
      language: 'fr',
      apiKey: 'server-secret',
    }
  );

  assert.deepEqual(
    validateTmdbProxyRequest(
      {
        path: '/tv/136315',
        params: { append_to_response: 'external_ids' },
        language: 'en-US',
      },
      { TMDB_API_KEY: 'server-secret' }
    ),
    {
      path: '/tv/136315',
      params: { append_to_response: 'external_ids' },
      language: 'en-US',
      apiKey: 'server-secret',
    }
  );

  assert.equal(
    validateTmdbProxyRequest(
      { path: '/tv/136315/season/1', language: 'fr-FR' },
      { TMDB_API_KEY: 'server-secret' }
    ).path,
    '/tv/136315/season/1'
  );
});

test('validateTmdbProxyRequest rejects missing key, disallowed paths, and oversized queries', () => {
  assert.throws(
    () => validateTmdbProxyRequest({ path: '/search/tv' }, {}),
    ProviderValidationError
  );
  assert.throws(
    () =>
      validateTmdbProxyRequest(
        { path: '/account/123/favorite' },
        { TMDB_API_KEY: 'server-secret' }
      ),
    ProviderValidationError
  );
  assert.throws(
    () =>
      validateTmdbProxyRequest(
        { path: '/search/tv', params: { query: 'a'.repeat(201) } },
        { TMDB_API_KEY: 'server-secret' }
      ),
    ProviderValidationError
  );
});
