import { ProviderUpstreamError, ProviderValidationError } from '../server/sourceProviders.ts';
import {
  fetchTmdbViaProxyServer,
  validateTmdbProxyRequest,
} from '../server/tmdbProxy.ts';

interface VercelReq {
  method?: string;
  body?: unknown;
}

interface VercelRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Méthode non autorisée.' });
    return;
  }

  try {
    const validated = validateTmdbProxyRequest(req.body, {
      TMDB_API_KEY: process.env.TMDB_API_KEY,
    });
    const result = await fetchTmdbViaProxyServer(validated);
    if (result.retryAfter) {
      res.setHeader('Retry-After', result.retryAfter);
    }
    res.status(result.status).json(result.data);
  } catch (err) {
    if (err instanceof ProviderValidationError || err instanceof ProviderUpstreamError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('TMDB proxy error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(502).json({ error: 'Impossible de joindre TMDB depuis le serveur.' });
  }
}
