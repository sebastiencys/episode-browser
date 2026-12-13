import { useEffect, useState, type FormEvent } from 'react';
import { Check, Clapperboard, Globe, SlidersHorizontal, X } from 'lucide-react';
import type { ServerSourcesStatus } from '../types/tmdb';

interface HeaderProps {
  apiKey: string;
  tvdbApiKey: string;
  tvdbPin: string;
  omdbApiKey: string;
  includeEnglishTitles: boolean;
  onToggleIncludeEnglishTitles: (enabled: boolean) => void;
  onSaveAllKeys: (keys: {
    apiKey: string;
    tvdbApiKey: string;
    tvdbPin: string;
    omdbApiKey: string;
  }) => void;
  serverSourcesStatus: ServerSourcesStatus;
  showSourceSettings: boolean;
  onToggleSourceSettings: (open: boolean) => void;
  onGoHome: () => void;
}

export function Header({
  apiKey,
  tvdbApiKey,
  tvdbPin,
  omdbApiKey,
  includeEnglishTitles,
  onToggleIncludeEnglishTitles,
  onSaveAllKeys,
  serverSourcesStatus,
  showSourceSettings,
  onToggleSourceSettings,
  onGoHome,
}: HeaderProps) {
  const [draftTmdbKey, setDraftTmdbKey] = useState(apiKey);
  const [draftTvdbKey, setDraftTvdbKey] = useState(tvdbApiKey);
  const [draftTvdbPin, setDraftTvdbPin] = useState(tvdbPin);
  const [draftOmdbKey, setDraftOmdbKey] = useState(omdbApiKey);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftTmdbKey(apiKey);
    setDraftTvdbKey(tvdbApiKey);
    setDraftTvdbPin(tvdbPin);
    setDraftOmdbKey(omdbApiKey);
  }, [apiKey, tvdbApiKey, tvdbPin, omdbApiKey, showSourceSettings]);

  const handleSaveKeys = (e: FormEvent) => {
    e.preventDefault();
    onSaveAllKeys({
      apiKey: draftTmdbKey.trim(),
      tvdbApiKey: draftTvdbKey.trim(),
      tvdbPin: draftTvdbPin.trim(),
      omdbApiKey: draftOmdbKey.trim(),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <header className="bg-[#141418] border-b border-[#272732] px-4 sm:px-6 py-4">
      <div className="max-w-6xl mx-auto flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2.5 text-left font-display text-lg font-semibold tracking-tight text-[#01b4e4] hover:text-[#40ccf2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Clapperboard className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>TMDB Episode Browser</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSourceSettings(!showSourceSettings)}
            aria-expanded={showSourceSettings}
            className={`inline-flex items-center justify-center gap-1.5 border text-xs font-semibold px-3 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showSourceSettings
                ? 'bg-[#1a1a22] border-[#01b4e4] text-[#5cd4f4]'
                : 'bg-[#18181f] hover:bg-[#22222c] border-[#2c2c38] text-[#c7c9d8]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Paramètres</span>
          </button>
        </div>

        {showSourceSettings && (
          <section
            aria-label="Paramètres des sources, clés API et langue"
            className="bg-[#0d0d10] border border-[#272732] rounded-xl p-4 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-[#f1f2f7] uppercase tracking-wider">
                  Paramètres — Clés API &amp; titres en anglais
                </h2>
                <p className="text-xs text-[#8e90a6] mt-0.5">
                  Les épisodes sont affichés en français par défaut. Configurez vos clés TMDB, TVDB et OMDb ci-dessous.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleSourceSettings(false)}
                aria-label="Fermer les paramètres"
                className="p-1 rounded-md text-[#8e90a6] hover:text-[#f1f2f7] hover:bg-[#1b1b23] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#21212b]">
              <div className="space-y-0.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e6e7ef]">
                  <Globe className="w-3.5 h-3.5 text-[#01b4e4]" aria-hidden="true" />
                  <span>Récupérer aussi les titres anglais (EN) — TMDB &amp; TVDB</span>
                </div>
                <p className="text-[11px] text-[#777990]">
                  Affiche le titre anglais entre parenthèses en plus du français (ex : Le Choix (Cat&apos;s in the Bag...)). IMDb est déjà en anglais.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={includeEnglishTitles}
                onClick={() => onToggleIncludeEnglishTitles(!includeEnglishTitles)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  includeEnglishTitles
                    ? 'bg-[#1a222c] border-[#01b4e4] text-[#66d9f7]'
                    : 'bg-[#141418] border-[#2c2c38] text-[#9ca0b5] hover:text-[#e6e7ef] hover:bg-[#1b1b23]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-flex items-center justify-center w-4 h-4 rounded border transition-colors ${
                    includeEnglishTitles
                      ? 'bg-[#01b4e4] border-[#01b4e4] text-[#0d0d10]'
                      : 'border-[#3a3b4b] bg-[#0d0d10]'
                  }`}
                >
                  {includeEnglishTitles && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <span>{includeEnglishTitles ? 'Anglais (EN) activé · FR + EN' : 'FR uniquement'}</span>
              </button>
            </div>

            <form onSubmit={handleSaveKeys} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label htmlFor="api-key-input" className="text-xs font-medium text-[#c7c9d8] block">
                  Clé API TMDB (v3)
                </label>
                <input
                  id="api-key-input"
                  type="password"
                  value={draftTmdbKey}
                  onChange={e => setDraftTmdbKey(e.target.value)}
                  aria-label="Clé API TMDB"
                  placeholder="Clé API TMDB..."
                  autoComplete="off"
                  className="w-full bg-[#141418] border border-[#2c2c38] rounded-lg px-3 py-2 text-xs text-[#e6e7ef] placeholder:text-[#66687c] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="tvdb-key-input" className="text-xs font-medium text-[#c7c9d8]">
                    Clé API TVDB (v4)
                  </label>
                  {serverSourcesStatus.tvdbConfiguredOnServer && (
                    <span className="text-[11px] text-[#90cea1]">Serveur</span>
                  )}
                </div>
                <input
                  id="tvdb-key-input"
                  type="password"
                  value={draftTvdbKey}
                  onChange={e => setDraftTvdbKey(e.target.value)}
                  placeholder="Clé API TheTVDB v4..."
                  autoComplete="off"
                  className="w-full bg-[#141418] border border-[#2c2c38] rounded-lg px-3 py-2 text-xs text-[#e6e7ef] placeholder:text-[#66687c] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="tvdb-pin-input" className="text-xs font-medium text-[#c7c9d8] block">
                  PIN TVDB (optionnel)
                </label>
                <input
                  id="tvdb-pin-input"
                  type="password"
                  value={draftTvdbPin}
                  onChange={e => setDraftTvdbPin(e.target.value)}
                  placeholder="PIN d’abonné..."
                  autoComplete="off"
                  className="w-full bg-[#141418] border border-[#2c2c38] rounded-lg px-3 py-2 text-xs text-[#e6e7ef] placeholder:text-[#66687c] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="omdb-key-input" className="text-xs font-medium text-[#c7c9d8]">
                    Clé API OMDb (IMDb)
                  </label>
                  {serverSourcesStatus.omdbConfiguredOnServer && (
                    <span className="text-[11px] text-[#90cea1]">Serveur</span>
                  )}
                </div>
                <input
                  id="omdb-key-input"
                  type="password"
                  value={draftOmdbKey}
                  onChange={e => setDraftOmdbKey(e.target.value)}
                  placeholder="Clé OMDb (omdbapi.com)..."
                  autoComplete="off"
                  className="w-full bg-[#141418] border border-[#2c2c38] rounded-lg px-3 py-2 text-xs text-[#e6e7ef] placeholder:text-[#66687c] focus:border-[#01b4e4] focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#777990]">
                  Les clés saisies ici sont mémorisées localement dans votre navigateur.
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 bg-[#01b4e4]/20 hover:bg-[#01b4e4]/30 border border-[#01b4e4]/60 text-[#66d9f7] text-xs font-semibold px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#90cea1]" aria-hidden="true" />
                      <span>Paramètres enregistrés</span>
                    </>
                  ) : (
                    <span>Enregistrer les clés API</span>
                  )}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>
    </header>
  );
}
