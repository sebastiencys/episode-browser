import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTmdbHttpError,
  parseJsonOrThrow,
  parseRetryAfterMs,
  searchTmdbShows,
  TmdbApiError,
} from './tmdbApi';

test('parseRetryAfterMs parses seconds, HTTP dates, and clamps bounds safely', () => {
  assert.equal(parseRetryAfterMs('2', 1200, 1000), 2000);
  assert.equal(parseRetryAfterMs('0', 1200, 1000), 250);
  assert.equal(parseRetryAfterMs('30', 1200, 1000), 10_000);
  assert.equal(parseRetryAfterMs('', 1500, 1000), 1500);
  assert.equal(parseRetryAfterMs(null, 1500, 1000), 1500);

  const now = Date.parse('2026-12-19T22:00:00.000Z');
  const futureDate = 'Sat, 19 Dec 2026 22:00:03 GMT';
  assert.equal(parseRetryAfterMs(futureDate, 1200, now), 3000);

  const pastDate = 'Sat, 19 Dec 2026 21:59:55 GMT';
  assert.equal(parseRetryAfterMs(pastDate, 1200, now), 250);
});

test('formatTmdbHttpError returns clear French messages for common TMDB statuses', () => {
  assert.match(formatTmdbHttpError(401), /Clé API TMDB invalide/i);
  assert.match(formatTmdbHttpError(403), /Accès refusé par TMDB/i);
  assert.match(formatTmdbHttpError(404), /introuvable sur TMDB/i);
  assert.match(formatTmdbHttpError(429), /429/);
  assert.match(formatTmdbHttpError(503), /temporaire \(503\)/i);
  assert.match(formatTmdbHttpError(418, 'Teapot'), /418 : Teapot/);
});

test('searchTmdbShows retries on HTTP 429 using Retry-After and succeeds', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) {
      return new Response('Too Many Requests', {
        status: 429,
        headers: { 'Retry-After': '0' },
      });
    }
    return new Response(JSON.stringify({ results: [{ id: 1438, name: 'Sur écoute' }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const results = await searchTmdbShows('sur écou', 'fake-key', 'fr-FR');
    assert.equal(calls, 2);
    assert.equal(results.length, 1);
    assert.equal(results[0].name, 'Sur écoute');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('searchTmdbShows throws TmdbApiError with 429 message after exhausting retries', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async () => {
    calls += 1;
    return new Response('Too Many Requests', {
      status: 429,
      headers: { 'Retry-After': '0' },
    });
  }) as typeof fetch;

  try {
    await assert.rejects(
      () => searchTmdbShows('sur écou', 'fake-key', 'fr-FR'),
      (err: unknown) => {
        assert.ok(err instanceof TmdbApiError);
        assert.equal(err.status, 429);
        assert.match(err.message, /429/);
        return true;
      }
    );
    assert.equal(calls, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('parseJsonOrThrow returns detailed French errors for empty, HTML, and plain-text responses', async () => {
  await assert.rejects(
    () => parseJsonOrThrow(new Response('', { status: 502, statusText: 'Bad Gateway' }), 'TVDB', { isProxyRoute: true }),
    /Réponse vide de TVDB \(HTTP 502 Bad Gateway\)/i
  );

  await assert.rejects(
    () =>
      parseJsonOrThrow(
        new Response('<!doctype html><html><body>App</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
        'TVDB',
        { isProxyRoute: true }
      ),
    /Route proxy TVDB introuvable.*page HTML/i
  );

  await assert.rejects(
    () =>
      parseJsonOrThrow(
        new Response('A server error has occurred\nFUNCTION_INVOCATION_FAILED', {
          status: 500,
          headers: { 'Content-Type': 'text/plain' },
        }),
        'TVDB',
        { isProxyRoute: true }
      ),
    /HTTP 500.*text\/plain.*FUNCTION_INVOCATION_FAILED/i
  );

  const ok = await parseJsonOrThrow<{ ok: boolean }>(
    new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
    'TVDB',
    { isProxyRoute: true }
  );
  assert.deepEqual(ok, { ok: true });
});
