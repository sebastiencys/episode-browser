import {
  ProviderUpstreamError,
  ProviderValidationError,
  fetchImdbEpisodesViaOmdb,
  validateImdbRequest,
} from '../../server/sourceProviders.ts';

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
    const validated = validateImdbRequest(req.body, {
      OMDB_API_KEY: process.env.OMDB_API_KEY,
    });
    const result = await fetchImdbEpisodesViaOmdb(validated);
    res.status(200).json({
      episodes: result.episodes,
      sourceUrl: result.sourceUrl,
      language: result.language,
    });
  } catch (err) {
    if (err instanceof ProviderValidationError || err instanceof ProviderUpstreamError) {
      if (err instanceof ProviderUpstreamError && err.retryAfter) {
        res.setHeader('Retry-After', err.retryAfter);
      }
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('IMDb/OMDb proxy error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(502).json({ error: 'Impossible de récupérer les épisodes IMDb via OMDb.' });
  }
}
