import { useState } from 'react';
import { ArrowLeft, ExternalLink, Film } from 'lucide-react';
import { POSTER_THUMB, tmdbShowUrl } from '../services/tmdbApi';
import type { TmdbShowDetails } from '../types/tmdb';
import { normalizeGenres } from '../utils/episodeSearch';
import { translateShowStatus } from '../utils/finaleDetector';

interface ShowHeaderCardProps {
  show: TmdbShowDetails;
  totalEpisodes: number;
  isDemoMode: boolean;
  onBack: () => void;
}

export function ShowHeaderCard({
  show,
  totalEpisodes,
  isDemoMode,
  onBack,
}: ShowHeaderCardProps) {
  const [posterFailed, setPosterFailed] = useState(false);

  const title = show.name || 'Série';
  const genres = normalizeGenres(show);
  const year = show.first_air_date ? show.first_air_date.slice(0, 4) : '';
  const statusLabel = translateShowStatus(show.status);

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
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#f3f4f8] tracking-tight">
                {title}
              </h2>
              <a
                href={tmdbShowUrl(show.id)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Voir ${title} sur TMDB`}
                className="inline-flex items-center gap-1 text-xs text-[#8e90a6] hover:text-[#01b4e4] transition-colors whitespace-nowrap"
              >
                <span>TMDB</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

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
            <span>{totalEpisodes} épisodes</span>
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
            {isDemoMode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#8e90a6]">Démo hors ligne</span>
              </>
            )}
          </div>

          {show.overview && (
            <p className="text-xs sm:text-sm text-[#8e90a6] mt-2.5 leading-relaxed max-w-3xl">
              {show.overview.length > 240
                ? `${show.overview.slice(0, 240)}…`
                : show.overview}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
