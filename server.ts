import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ProviderUpstreamError,
  ProviderValidationError,
  fetchImdbEpisodesViaOmdb,
  fetchTvdbEpisodesForShow,
  searchImdbSeriesViaOmdb,
  searchTvdbSeries,
  validateImdbRequest,
  validateImdbSearchRequest,
  validateTvdbRequest,
  validateTvdbSearchRequest,
} from './server/sourceProviders.ts';
import {
  fetchTmdbViaProxyServer,
  validateTmdbProxyRequest,
} from './server/tmdbProxy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  const httpServer = http.createServer(app);

  app.get('/api/sources/status', (_req: Request, res: Response) => {
    res.json({
      tmdbConfiguredOnServer: Boolean(process.env.TMDB_API_KEY?.trim()),
      tvdbConfiguredOnServer: Boolean(process.env.TVDB_API_KEY?.trim()),
      omdbConfiguredOnServer: Boolean(process.env.OMDB_API_KEY?.trim()),
    });
  });

  app.post('/api/tmdb', async (req: Request, res: Response) => {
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
  });

  app.post('/api/episodes/tvdb', async (req: Request, res: Response) => {
    try {
      const validated = validateTvdbRequest(req.body, {
        TVDB_API_KEY: process.env.TVDB_API_KEY,
        TVDB_PIN: process.env.TVDB_PIN,
      });
      const result = await fetchTvdbEpisodesForShow(validated);
      res.json({
        episodes: result.episodes,
        sourceUrl: result.sourceUrl,
        seasonType: validated.seasonType,
        language: result.language,
        secondaryLanguage: result.secondaryLanguage,
      });
    } catch (err) {
      if (err instanceof ProviderValidationError || err instanceof ProviderUpstreamError) {
        if (err instanceof ProviderUpstreamError && err.retryAfter) {
          res.setHeader('Retry-After', err.retryAfter);
        }
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error('TVDB proxy error:', err instanceof Error ? err.message : 'Unknown error');
      res.status(502).json({ error: 'Impossible de récupérer les épisodes depuis TheTVDB.' });
    }
  });

  app.post('/api/episodes/imdb', async (req: Request, res: Response) => {
    try {
      const validated = validateImdbRequest(req.body, {
        OMDB_API_KEY: process.env.OMDB_API_KEY,
      });
      const result = await fetchImdbEpisodesViaOmdb(validated);
      res.json({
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
  });

  app.post('/api/search/tvdb', async (req: Request, res: Response) => {
    try {
      const validated = validateTvdbSearchRequest(req.body, {
        TVDB_API_KEY: process.env.TVDB_API_KEY,
        TVDB_PIN: process.env.TVDB_PIN,
      });
      const results = await searchTvdbSeries(validated);
      res.json({ results });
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
  });

  app.post('/api/search/imdb', async (req: Request, res: Response) => {
    try {
      const validated = validateImdbSearchRequest(req.body, {
        OMDB_API_KEY: process.env.OMDB_API_KEY,
      });
      const results = await searchImdbSeriesViaOmdb(validated);
      res.json({ results });
    } catch (err) {
      if (err instanceof ProviderValidationError || err instanceof ProviderUpstreamError) {
        if (err instanceof ProviderUpstreamError && err.retryAfter) {
          res.setHeader('Retry-After', err.retryAfter);
        }
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error('IMDb/OMDb search error:', err instanceof Error ? err.message : 'Unknown error');
      res.status(502).json({ error: 'Impossible de rechercher sur IMDb via OMDb.' });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Route API introuvable.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
