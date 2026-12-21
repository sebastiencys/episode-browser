interface VercelReq {
  method?: string;
}

interface VercelRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
}

export default function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Méthode non autorisée.' });
    return;
  }

  res.status(200).json({
    tmdbConfiguredOnServer: Boolean(process.env.TMDB_API_KEY?.trim()),
    tvdbConfiguredOnServer: Boolean(process.env.TVDB_API_KEY?.trim()),
    omdbConfiguredOnServer: Boolean(process.env.OMDB_API_KEY?.trim()),
  });
}
