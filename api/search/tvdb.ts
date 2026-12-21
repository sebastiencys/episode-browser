import {
  ProviderUpstreamError,
  ProviderValidationError,
  searchTvdbSeries,
  validateTvdbSearchRequest,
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
    const validated = validateTvdbSearchRequest(req.body, {
      TVDB_API_KEY: process.env.TVDB_API_KEY,
      TVDB_PIN: process.env.TVDB_PIN,
    });
    const results = await searchTvdbSeries(validated);
    res.status(200).json({ results });
  } catch (err) {
    if (err instanceof ProviderValidationError || err instanceof ProviderUpstreamError) {
      if (err instanceof ProviderUpstreamError && err.retryAfter) {
        res.setHeader('Retry-After', err.retryAfter);
      }
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('TVDB search error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(502).json({ error: 'Impossible de rechercher sur TheTVDB.' });
  }
}
