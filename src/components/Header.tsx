import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Clapperboard, Globe, SlidersHorizontal, X } from 'lucide-react';
import type { ServerSourcesStatus } from '../types/tmdb';
import {
  getBaseLanguageCode,
  validateIsoLocale,
} from '../utils/localeLanguages';

interface HeaderProps {
  apiKey: string;
  tvdbApiKey: string;
  tvdbPin: string;
  omdbApiKey: string;
  primaryLanguage: string;
  secondaryLanguage: string;
  onChangeLanguages: (next: { primaryLanguage: string; secondaryLanguage: string }) => void;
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
  primaryLanguage,
  secondaryLanguage,
  onChangeLanguages,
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
  const [draftPrimaryLang, setDraftPrimaryLang] = useState(primaryLanguage);
  const [draftSecondaryLang, setDraftSecondaryLang] = useState(secondaryLanguage);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftTmdbKey(apiKey);
    setDraftTvdbKey(tvdbApiKey);
    setDraftTvdbPin(tvdbPin);
    setDraftOmdbKey(omdbApiKey);
  }, [apiKey, tvdbApiKey, tvdbPin, omdbApiKey, showSourceSettings]);

  useEffect(() => {
    setDraftPrimaryLang(primaryLanguage);
  }, [primaryLanguage, showSourceSettings]);

  useEffect(() => {
    setDraftSecondaryLang(secondaryLanguage);
  }, [secondaryLanguage, showSourceSettings]);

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

  const primaryValidation = validateIsoLocale(draftPrimaryLang);
  const secondaryValidation = validateIsoLocale(draftSecondaryLang);
  const effectivePrimaryForCompare = primaryValidation.valid
    ? primaryValidation.normalized
    : primaryLanguage;
  const secondaryMatchesPrimary =
    secondaryValidation.valid &&
    getBaseLanguageCode(secondaryValidation.normalized) ===
      getBaseLanguageCode(effectivePrimaryForCompare);
  const isSecondaryValidated = secondaryValidation.valid && !secondaryMatchesPrimary;

  const handlePrimaryInputChange = (raw: string) => {
    setDraftPrimaryLang(raw);
    const check = validateIsoLocale(raw);
    if (check.valid) {
      const nextSecondary =
        secondaryLanguage &&
        getBaseLanguageCode(secondaryLanguage) === getBaseLanguageCode(check.normalized)
          ? ''
          : secondaryLanguage;
      if (nextSecondary !== secondaryLanguage) {
        setDraftSecondaryLang(nextSecondary);
      }
      onChangeLanguages({
        primaryLanguage: check.normalized,
        secondaryLanguage: nextSecondary,
      });
    }
  };

  const handlePrimaryBlur = () => {
    const check = validateIsoLocale(draftPrimaryLang);
    if (check.valid) {
      setDraftPrimaryLang(check.normalized);
    } else {
      setDraftPrimaryLang(primaryLanguage);
    }
  };

  const handleSecondaryInputChange = (raw: string) => {
    setDraftSecondaryLang(raw);
    if (!raw.trim()) {
      onChangeLanguages({
        primaryLanguage: effectivePrimaryForCompare,
        secondaryLanguage: '',
      });
      return;
    }
    const check = validateIsoLocale(raw);
    if (
      check.valid &&
      getBaseLanguageCode(check.normalized) !== getBaseLanguageCode(effectivePrimaryForCompare)
    ) {
      onChangeLanguages({
        primaryLanguage: effectivePrimaryForCompare,
        secondaryLanguage: check.normalized,
      });
    }
  };

  const handleSecondaryBlur = () => {
    if (!draftSecondaryLang.trim()) {
      setDraftSecondaryLang('');
      return;
    }
    const check = validateIsoLocale(draftSecondaryLang);
    if (
      check.valid &&
      getBaseLanguageCode(check.normalized) !== getBaseLanguageCode(effectivePrimaryForCompare)
    ) {
      setDraftSecondaryLang(check.normalized);
    }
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
            aria-label="Paramètres des sources, clés API et langues"
            className="bg-[#0d0d10] border border-[#272732] rounded-xl p-4 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-[#f1f2f7] uppercase tracking-wider">
                  Paramètres — Langues &amp; clés API
                </h2>
                <p className="text-xs text-[#8e90a6] mt-0.5">
                  Saisissez un code langue ISO (ex : fr-FR, en-US, de-DE, ja) pour la langue primaire et une langue secondaire optionnelle, puis configurez vos clés API.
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

            <div className="pb-3 border-b border-[#21212b] space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e6e7ef]">
                <Globe className="w-3.5 h-3.5 text-[#01b4e4]" aria-hidden="true" />
                <span>Langues des titres — codes ISO (TMDB &amp; TVDB)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="primary-language-input"
                    className="text-xs font-medium text-[#c7c9d8] block"
                  >
                    Langue primaire (code ISO)
                  </label>
                  <div className="relative">
                    <input
                      id="primary-language-input"
                      type="text"
                      value={draftPrimaryLang}
                      onChange={e => handlePrimaryInputChange(e.target.value)}
                      onBlur={handlePrimaryBlur}
                      aria-label="Langue primaire"
                      aria-invalid={!primaryValidation.valid}
                      placeholder="ex : fr-FR"
                      spellCheck={false}
                      autoComplete="off"
                      className={`w-full bg-[#141418] border rounded-lg pl-3 pr-9 py-2 text-xs text-[#e6e7ef] placeholder:text-[#66687c] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors ${
                        primaryValidation.valid
                          ? 'border-[#90cea1]/55 focus:border-[#90cea1]'
                          : 'border-amber-400/60 focus:border-amber-400'
                      }`}
                    />
                    <span
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center"
                      aria-hidden="true"
                    >
                      {primaryValidation.valid ? (
                        <Check
                          data-testid="primary-lang-valid-tick"
                          className="w-4 h-4 text-[#90cea1] stroke-[2.75]"
                        />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-400" />
                      )}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] flex items-center gap-1.5 ${
                      primaryValidation.valid ? 'text-[#90cea1]' : 'text-amber-300'
                    }`}
                  >
                    {primaryValidation.valid ? (
                      <>
                        <span aria-hidden="true">{primaryValidation.flag}</span>
                        <span>
                          ISO valide : {primaryValidation.displayName} ({primaryValidation.normalized})
                        </span>
                      </>
                    ) : (
                      <span>{primaryValidation.error}</span>
                    )}
                  </p>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="secondary-language-input"
                    className="text-xs font-medium text-[#c7c9d8] block"
                  >
                    Langue secondaire (optionnelle)
                  </label>
                  <div className="relative">
                    <input
                      id="secondary-language-input"
                      type="text"
                      value={draftSecondaryLang}
                      onChange={e => handleSecondaryInputChange(e.target.value)}
                      onBlur={handleSecondaryBlur}
                      aria-label="Langue secondaire"
                      aria-invalid={
                        !secondaryValidation.isEmpty &&
                        (!secondaryValidation.valid || secondaryMatchesPrimary)
                      }
                      placeholder="ex : en-US (laisser vide si aucune)"
                      spellCheck={false}
                      autoComplete="off"
                      className={`w-full bg-[#141418] border rounded-lg pl-3 pr-14 py-2 text-xs text-[#e6e7ef] placeholder:text-[#66687c] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#01b4e4] focus-visible:outline-offset-2 transition-colors ${
                        secondaryValidation.isEmpty
                          ? 'border-[#2c2c38] focus:border-[#01b4e4]'
                          : isSecondaryValidated
                            ? 'border-[#90cea1]/55 focus:border-[#90cea1]'
                            : 'border-amber-400/60 focus:border-amber-400'
                      }`}
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {!secondaryValidation.isEmpty && (
                        <button
                          type="button"
                          onClick={() => handleSecondaryInputChange('')}
                          aria-label="Effacer la langue secondaire"
                          title="Désactiver la langue secondaire"
                          className="p-0.5 rounded text-[#8e90a6] hover:text-[#e6e7ef] hover:bg-[#23232e] transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {!secondaryValidation.isEmpty && (
                        <span className="pointer-events-none flex items-center" aria-hidden="true">
                          {isSecondaryValidated ? (
                            <Check
                              data-testid="secondary-lang-valid-tick"
                              className="w-4 h-4 text-[#90cea1] stroke-[2.75]"
                            />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-amber-400" />
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  <p
                    className={`text-[11px] flex items-center gap-1.5 ${
                      secondaryValidation.isEmpty
                        ? 'text-[#777990]'
                        : isSecondaryValidated
                          ? 'text-[#90cea1]'
                          : 'text-amber-300'
                    }`}
                  >
                    {secondaryValidation.isEmpty ? (
                      <span>Aucune langue secondaire active.</span>
                    ) : secondaryMatchesPrimary ? (
                      <span>Déjà utilisée comme langue primaire.</span>
                    ) : isSecondaryValidated ? (
                      <>
                        <span aria-hidden="true">{secondaryValidation.flag}</span>
                        <span>
                          ISO valide : {secondaryValidation.displayName} ({secondaryValidation.normalized})
                        </span>
                      </>
                    ) : (
                      <span>{secondaryValidation.error}</span>
                    )}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#777990]">
                Lorsqu&apos;une langue secondaire est validée, son titre s&apos;affiche entre parenthèses (ex : Le Choix (Cat&apos;s in the Bag...)). IMDb conserve sa langue d&apos;origine.
              </p>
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
