import {
  DEFAULT_PRIMARY_LANGUAGE,
  normalizeLocaleCode,
} from '../src/utils/localeLanguages.ts';
import {
  ProviderUpstreamError,
  ProviderValidationError,
  readUpstreamJson,
} from './sourceProviders.ts';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const UPSTREAM_TIMEOUT_MS = 12_000;
const ALLOWED_TMDB_PATH_RE =
  /^(\/search\/(?:tv|movie)|\/tv\/\d{1,10}(?:\/season\/\d{1,4})?)$/;
const ALLOWED_PARAM_KEYS = new Set(['query', 'append_to_response']);
const ALLOWED_APPEND_VALUES = new Set(['external_ids']);

export interface ValidatedTmdbProxyRequest {
  path: string;
  params: Record<string, string>;
  language: string;
  apiKey: string;
}

export function validateTmdbProxyRequest(
  body: unknown,
  env: { TMDB_API_KEY?: string }
): ValidatedTmdbProxyRequest {
  const apiKey = (env.TMDB_API_KEY || '').trim();
  if (!apiKey) {
    throw new ProviderValidationError(
      'Clé API TMDB manquante. Renseignez-la dans « Paramètres » ou via TMDB_API_KEY sur le serveur.',
      400
    );
  }

  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const rawPath = typeof payload.path === 'string' ? payload.path.trim() : '';
  if (!ALLOWED_TMDB_PATH_RE.test(rawPath)) {
    throw new ProviderValidationError('Chemin TMDB non autorisé.', 400);
  }

  const params: Record<string, string> = {};
  if (payload.params && typeof payload.params === 'object' && !Array.isArray(payload.params)) {
    for (const [k, v] of Object.entries(payload.params as Record<string, unknown>)) {
      if (!ALLOWED_PARAM_KEYS.has(k) || typeof v !== 'string') continue;
      if (k === 'query') {
        const trimmed = v.trim();
        if (trimmed.length > 200) {
          throw new ProviderValidationError('Requête TMDB trop longue.', 400);
        }
        if (trimmed) params.query = trimmed;
      } else if (k === 'append_to_response') {
        if (ALLOWED_APPEND_VALUES.has(v.trim())) {
          params.append_to_response = v.trim();
        }
      }
    }
  }

  const language =
    typeof payload.language === 'string'
      ? normalizeLocaleCode(payload.language, DEFAULT_PRIMARY_LANGUAGE)
      : DEFAULT_PRIMARY_LANGUAGE;

  return { path: rawPath, params, language, apiKey };
}

export async function fetchTmdbViaProxyServer(
  req: ValidatedTmdbProxyRequest
): Promise<{ status: number; data: unknown; retryAfter?: string | null }> {
  const url = new URL(TMDB_BASE + req.path);
  url.searchParams.set('api_key', req.apiKey);
  url.searchParams.set('language', req.language);
  for (const [k, v] of Object.entries(req.params)) {
    url.searchParams.set(k, v);
  }

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (response.status === 429) {
    return {
      status: 429,
      retryAfter: response.headers.get('Retry-After'),
      data: {
        error:
          'Limite de requêtes TMDB atteinte (429). Patientez quelques secondes avant de réessayer.',
      },
    };
  }

  if (response.status === 401) {
    throw new ProviderUpstreamError(
      'Clé API TMDB serveur invalide ou expirée (TMDB_API_KEY).',
      401
    );
  }
  if (response.status === 403) {
    throw new ProviderUpstreamError(
      'Accès refusé par TMDB. Vérifiez la clé TMDB_API_KEY sur le serveur.',
      403
    );
  }
  if (response.status === 404) {
    throw new ProviderUpstreamError('Série ou ressource introuvable sur TMDB.', 404);
  }
  if (!response.ok) {
    throw new ProviderUpstreamError(
      `Le serveur TMDB rencontre une erreur temporaire (${response.status}). Réessayez dans un instant.`,
      response.status >= 500 ? response.status : 502
    );
  }

  const data = await readUpstreamJson<unknown>(response, 'TMDB');
  return { status: 200, data };
}
