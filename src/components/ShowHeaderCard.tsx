import { useState } from 'react';
import { ArrowLeft, ExternalLink, Film, Globe } from 'lucide-react';
import { POSTER_THUMB, buildShowExternalLinks } from '../services/tmdbApi';
import type {
  EpisodeSource,
  TitleLanguage,
  TmdbShowDetails,
  TvdbSeasonType,
} from '../types/tmdb';
import { normalizeGenres } from '../utils/episodeSearch';
import { translateShowStatus } from '../utils/finaleDetector';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  formatProviderLanguageBadge,
} from '../utils/localeLanguages';

interface ShowHeaderCardProps {
  show: TmdbShowDetails;
  totalEpisodes: number;
  isDemoMode: boolean;
  selectedSources: EpisodeSource[];
  sourceLanguages: Partial<Record<EpisodeSource, TitleLanguage>>;
  sourceSecondaryLanguages: Partial<Record<EpisodeSource, TitleLanguage>>;
  tvdbSeasonType: TvdbSeasonType;
  onBack: () => void;
}

const TVDB_ORDER_LABELS: Record<TvdbSeasonType, string> = {
  default: 'Ordre officiel',
  official: 'Diffusion',
  dvd: 'Ordre DVD',
  absolute: 'Ordre absolu',
};

export function ShowHeaderCard({
  show,
  totalEpisodes,
  isDemoMode,
  selectedSources,
  sourceLanguages,
  sourceSecondaryLanguages,
  tvdbSeasonType,
  onBack,
}: ShowHeaderCardProps) {
  const [posterFailed, setPosterFailed] = useState(false);

  const title = show.name || 'Série';
  const genres = normalizeGenres(show);
  const year = show.first_air_date ? show.first_air_date.slice(0, 4) : '';
  const statusLabel = translateShowStatus(show.status);
  const externalLinks = buildShowExternalLinks(show);

  const formatSourceName = (source: EpisodeSource) => {
    const primary =
      sourceLanguages[source] || (source === 'imdb' ? 'en-US' : show.language || DEFAULT_PRIMARY_LANGUAGE);
    const secondary = source === 'imdb' ? undefined : sourceSecondaryLanguages[source];
    const langTag = formatProviderLanguageBadge(primary, secondary).fullText;
    if (source === 'tvdb') return `TVDB (${TVDB_ORDER_LABELS[tvdbSeasonType]} · ${langTag})`;
    if (source === 'imdb') return `IMDb (OMDb · ${langTag})`;
    return isDemoMode ? `TMDB (Démo · ${langTag})` : `TMDB (${langTag})`;
  };

  const activeSourceLabel = selectedSources.map(formatSourceName).join(' + ');

  return (
    <section
      aria-label={`Informations sur ${title}`}
      className="bg-[#141418] border border-[#272732] rounded-xl p-4 sm:p-5"
    >
      <div className="flex items-start gap-3.5 sm:gap-4">
        {show.poster_path && !posterFailed ? (
          <img
            src={POSTER_THUMB + show.poster_path}
            alt={`Affiche de ${title}`}
            referrerPolicy="no-referrer"
            onError={() => setPosterFailed(true)}
            className="w-14 h-21 sm:w-16 sm:h-24 object-cover rounded-lg bg-[#1c1c24] border border-[#2c2c38] shrink-0"
          />
        ) : (
          <div
            className="w-14 h-21 sm:w-16 sm:h-24 rounded-lg bg-[#1a1a22] border border-[#2c2c38] flex items-center justify-center text-[#01b4e4]/70 shrink-0"
            aria-hidden="true"
          >
            <Film className="w-6 h-6" />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#f3f4f8] tracking-tight min-w-0">
              {title}
              {show.secondaryName && (
                <span className="text-[#9ca0b5] font-medium text-base sm:text-lg">
                  {' '}
                  ({show.secondaryName})
                </span>
              )}
            </h2>

            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 bg-[#20202a] hover:bg-[#2a2a36] border border-[#323240] text-[#e6e7ef] text-xs font-semibold px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retour</span>
            </button>
          </div>

          <div className="text-xs sm:text-sm text-[#9ca0b5] mt-1.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
            {year && <span>{year}</span>}
            {statusLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    show.status === 'Ended' || show.status === 'Canceled'
                      ? 'text-amber-300 font-medium'
                      : 'text-[#5cd4f4] font-medium'
                  }
                >
                  {statusLabel}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {totalEpisodes} épisode{totalEpisodes > 1 ? 's' : ''}
            </span>
            {show.vote_average ? (
              <>
                <span aria-hidden="true">·</span>
                <span>★ {show.vote_average.toFixed(1)}</span>
              </>
            ) : null}
            {genres.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#90cea1]">{genres.join(' / ')}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="text-[#8e90a6]">
              {selectedSources.length > 1 ? 'Sources' : 'Source'} : {activeSourceLabel}
            </span>
          </div>

          {show.overview && (
            <p className="text-xs sm:text-sm text-[#8e90a6] mt-2.5 leading-relaxed max-w-3xl">
              {show.overview.length > 240
                ? `${show.overview.slice(0, 240)}…`
                : show.overview}
            </p>
          )}

          {externalLinks.length > 0 && (
            <nav
              aria-label={`Liens externes pour ${title}`}
              className="mt-3 flex flex-wrap items-center gap-1.5"
            >
              {externalLinks.map(link => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={link.ariaLabel}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#272732] bg-[#18181f] hover:border-[#01b4e4]/45 hover:bg-[#1b222c] px-2.5 py-1 text-xs font-medium text-[#a9abc0] hover:text-[#66d9f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01b4e4]/70 transition-colors whitespace-nowrap"
                >
                  {link.id === 'homepage' && (
                    <Globe className="w-3.5 h-3.5 text-[#90cea1]" aria-hidden="true" />
                  )}
                  <span>{link.label}</span>
                  <ExternalLink className="w-3 h-3 opacity-75" aria-hidden="true" />
                </a>
              ))}
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
