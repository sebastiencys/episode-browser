import type {
  ClassifiedEpisode,
  FinaleKind,
  FinaleSummary,
  RawEpisode,
  TmdbShowDetails,
} from '../types/tmdb';

export function formatEpisodeCode(season: number, episode: number): string {
  return `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`;
}

export function isEndedStatus(status?: string | null): boolean {
  if (!status) return false;
  const normalized = status.trim().toLowerCase();
  return normalized === 'ended' || normalized === 'canceled' || normalized === 'cancelled';
}

export function translateShowStatus(status?: string | null): string {
  if (!status) return '';
  switch (status.trim().toLowerCase()) {
    case 'ended':
      return 'Terminée';
    case 'canceled':
    case 'cancelled':
      return 'Annulée';
    case 'returning series':
      return 'En cours';
    case 'in production':
      return 'En production';
    case 'planned':
      return 'Prévue';
    case 'pilot':
      return 'Pilote';
    default:
      return status;
  }
}

export function getFinaleLabel(kind: FinaleKind | null): string {
  switch (kind) {
    case 'series_finale':
      return 'Final de série';
    case 'season_finale':
      return 'Final de saison';
    case 'mid_season_finale':
      return 'Final de mi-saison';
    default:
      return '';
  }
}

export function classifyEpisodesWithFinales(
  episodes: RawEpisode[],
  showMeta?: Pick<TmdbShowDetails, 'status' | 'seasons' | 'next_episode_to_air'>,
  referenceDate: string = new Date().toISOString().slice(0, 10)
): ClassifiedEpisode[] {
  if (!episodes.length) return [];

  const regularEpisodes = episodes.filter(ep => ep.s > 0);
  const maxRegularSeason = regularEpisodes.reduce((max, ep) => Math.max(max, ep.s), 0);

  const seasonCountMap = new Map<number, number>();
  (showMeta?.seasons || []).forEach(season => {
    if (season.season_number > 0 && typeof season.episode_count === 'number') {
      seasonCountMap.set(season.season_number, season.episode_count);
    }
  });

  const maxEpisodePerSeason = new Map<number, number>();
  const episodeCountPerSeason = new Map<number, number>();
  regularEpisodes.forEach(ep => {
    const prevMax = maxEpisodePerSeason.get(ep.s) ?? 0;
    if (ep.e > prevMax) maxEpisodePerSeason.set(ep.s, ep.e);
    episodeCountPerSeason.set(ep.s, (episodeCountPerSeason.get(ep.s) ?? 0) + 1);
  });

  const showEnded = isEndedStatus(showMeta?.status);
  const nextEp = showMeta?.next_episode_to_air ?? null;

  return episodes.map(ep => {
    const code = formatEpisodeCode(ep.s, ep.e);

    if (ep.s <= 0) {
      return {
        ...ep,
        code,
        finaleKind: null,
        isFinalEpisode: false,
      };
    }

    const maxEpInSeason = maxEpisodePerSeason.get(ep.s) ?? 0;
    const isLastListedInSeason = ep.e === maxEpInSeason;
    const isLastSeason = ep.s === maxRegularSeason;
    const expectedSeasonCount = seasonCountMap.get(ep.s);
    const loadedCountInSeason = episodeCountPerSeason.get(ep.s) ?? 0;
    const hasMissingLaterEpisodes =
      typeof expectedSeasonCount === 'number' &&
      expectedSeasonCount > 0 &&
      loadedCountInSeason < expectedSeasonCount &&
      ep.e < expectedSeasonCount;

    const epType = (ep.episodeType || '').trim().toLowerCase();

    let finaleKind: FinaleKind | null = null;

    if (epType === 'mid_season') {
      finaleKind = 'mid_season_finale';
    } else if (epType === 'finale') {
      const hasLaterNextEpisode =
        Boolean(nextEp) &&
        ((nextEp!.season_number > ep.s) ||
          (nextEp!.season_number === ep.s && nextEp!.episode_number > ep.e));

      if (showEnded && isLastSeason && isLastListedInSeason && !hasLaterNextEpisode) {
        finaleKind = 'series_finale';
      } else {
        finaleKind = 'season_finale';
      }
    } else if (isLastListedInSeason && !hasMissingLaterEpisodes) {
      if (isLastSeason && showEnded) {
        const hasLaterNextEpisode =
          Boolean(nextEp) &&
          ((nextEp!.season_number > ep.s) ||
            (nextEp!.season_number === ep.s && nextEp!.episode_number > ep.e));
        if (!hasLaterNextEpisode) {
          finaleKind = 'series_finale';
        }
      } else if (!isLastSeason) {
        // Past regular season before a newer regular season
        finaleKind = 'season_finale';
      } else {
        // Latest season of an ongoing / returning show without explicit episode_type='finale'
        const hasAired = Boolean(ep.air && ep.air <= referenceDate);
        const fullSeasonScheduled =
          typeof expectedSeasonCount === 'number' &&
          expectedSeasonCount > 1 &&
          loadedCountInSeason >= expectedSeasonCount &&
          Boolean(ep.air);
        const hasNextEpisodeInSameSeason =
          Boolean(nextEp) && nextEp!.season_number === ep.s && nextEp!.episode_number > ep.e;

        if (!hasNextEpisodeInSameSeason && (hasAired || fullSeasonScheduled)) {
          finaleKind = 'season_finale';
        }
      }
    }

    return {
      ...ep,
      code,
      finaleKind,
      isFinalEpisode: finaleKind !== null,
    };
  });
}

export function getFinaleSummary(episodes: ClassifiedEpisode[]): FinaleSummary {
  let seriesFinale: ClassifiedEpisode | null = null;
  const seasonFinales: ClassifiedEpisode[] = [];
  const midSeasonFinales: ClassifiedEpisode[] = [];

  for (const ep of episodes) {
    if (ep.finaleKind === 'series_finale') {
      seriesFinale = ep;
    } else if (ep.finaleKind === 'season_finale') {
      seasonFinales.push(ep);
    } else if (ep.finaleKind === 'mid_season_finale') {
      midSeasonFinales.push(ep);
    }
  }

  return {
    seriesFinale,
    seasonFinales,
    midSeasonFinales,
    totalFinales: (seriesFinale ? 1 : 0) + seasonFinales.length + midSeasonFinales.length,
  };
}

export function getSeasonFinaleMap(
  episodes: ClassifiedEpisode[]
): Map<number, ClassifiedEpisode> {
  const map = new Map<number, ClassifiedEpisode>();
  for (const ep of episodes) {
    if (ep.finaleKind === 'series_finale' || ep.finaleKind === 'season_finale') {
      map.set(ep.s, ep);
    }
  }
  return map;
}
