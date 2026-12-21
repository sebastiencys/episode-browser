import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Clapperboard,
  Database,
  Download,
  Globe,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import type {
  EpisodeSource,
  EpisodeSyncMode,
  NameSyncConfig,
  ServerSourcesStatus,
} from '../types/tmdb';
import { APP_DEFAULTS } from '../utils/appDefaults';
import { sortSourcesCanonical } from '../utils/episodeSync';
import {
  getBaseLanguageCode,
  validateIsoLocale,
} from '../utils/localeLanguages';

const DEFAULT_SYNC_OPTIONS: Array<{ value: EpisodeSyncMode; label: string; title: string }> = [
  {
    value: 'numbering',
    label: 'Numérotation',
    title: 'Aligner par saison et numéro (SxxEyy) à l’ouverture',
  },
  {
    value: 'name',
    label: 'Nom',
    title: 'Aligner par titre normalisé à l’ouverture',
  },
  {
    value: 'date',
    label: 'Date',
    title: 'Aligner par date de diffusion à l’ouverture',
  },
];

interface HeaderProps {
  apiKey: string;
  tvdbApiKey: string;
  tvdbPin: string;
  omdbApiKey: string;
  primaryLanguage: string;
  secondaryLanguage: string;
  onChangeLanguages: (next: { primaryLanguage: string; secondaryLanguage: string }) => void;
  defaultSources: EpisodeSource[];
  onChangeDefaultSources: (next: EpisodeSource[]) => void;
  defaultSyncMode: EpisodeSyncMode;
  onChangeDefaultSyncMode: (next: EpisodeSyncMode) => void;
  nameSyncConfig: NameSyncConfig;
  onChangeNameSyncConfig: (next: NameSyncConfig) => void;
  onSaveAllKeys: (keys: {
    apiKey: string;
    tvdbApiKey: string;
    tvdbPin: string;
    omdbApiKey: string;
  }) => void;
  onExportBackup: () => void;
  onImportBackup: (rawJson: string) => { ok: boolean; message: string };
  serverSourcesStatus: ServerSourcesStatus;
  showSourceSettings: boolean;
  onToggleSourceSettings: (open: boolean) => void;
  onGoHome: () => void;
  headerSearch?: ReactNode;
  containerWidthClass?: string;
}

export function Header({
  apiKey,
  tvdbApiKey,
  tvdbPin,
  omdbApiKey,
  primaryLanguage,
  secondaryLanguage,
  onChangeLanguages,
  defaultSources,
  onChangeDefaultSources,
  defaultSyncMode,
  onChangeDefaultSyncMode,
  nameSyncConfig,
  onChangeNameSyncConfig,
  onSaveAllKeys,
  onExportBackup,
  onImportBackup,
  serverSourcesStatus,
  showSourceSettings,
  onToggleSourceSettings,
  onGoHome,
  headerSearch,
  containerWidthClass = 'max-w-6xl',
}: HeaderProps) {
  const [draftTmdbKey, setDraftTmdbKey] = useState(apiKey);
  const [draftTvdbKey, setDraftTvdbKey] = useState(tvdbApiKey);
  const [draftTvdbPin, setDraftTvdbPin] = useState(tvdbPin);
  const [draftOmdbKey, setDraftOmdbKey] = useState(omdbApiKey);
  const [draftPrimaryLang, setDraftPrimaryLang] = useState(primaryLanguage);
  const [draftSecondaryLang, setDraftSecondaryLang] = useState(secondaryLanguage);
  const [savedNotice, setSavedNotice] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const importInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleToggleDefaultSource = (source: EpisodeSource) => {
    const exists = defaultSources.includes(source);
    if (exists) {
      if (defaultSources.length <= 1) return;
      onChangeDefaultSources(defaultSources.filter(item => item !== source));
      return;
    }
    onChangeDefaultSources(sortSourcesCanonical([...defaultSources, source]));
  };

  return (
    <header className="bg-[#141418] border-b border-[#272732] px-4 sm:px-6 py-4">
      <div className={`${containerWidthClass} mx-auto flex flex-col gap-3 transition-[max-width]`}>
        <div
          className={
            headerSearch
              ? 'flex flex-wrap md:flex-nowrap items-center justify-between gap-3 md:gap-4'
              : 'flex items-center justify-between gap-4'
          }
        >
          <button
            type="button"
            onClick={onGoHome}
            className="order-1 inline-flex items-center gap-2.5 text-left font-display text-lg font-semibold tracking-tight text-[#01b4e4] hover:text-[#40ccf2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Clapperboard className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>TMDB Episode Browser</span>
          </button>

          {headerSearch && (
            <div className="order-3 w-full md:order-2 md:flex-1 md:max-w-xl">
              {headerSearch}
            </div>
          )}

          <button
            type="button"
            onClick={() => onToggleSourceSettings(!showSourceSettings)}
            aria-expanded={showSourceSettings}
            className="order-2 md:order-3 inline-flex items-center justify-center gap-1.5 border text-xs font-semibold px-3 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-[#18181f] hover:bg-[#22222c] border-[#2c2c38] text-[#c7c9d8] aria-expanded:bg-[#1a1a22] aria-expanded:border-[#01b4e4] aria-expanded:text-[#5cd4f4]"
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

            <div className="pb-3 border-b border-[#21212b] space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e6e7ef]">
                <Database className="w-3.5 h-3.5 text-[#01b4e4]" aria-hidden="true" />
                <span>Vue par défaut (à l&apos;ouverture d&apos;une série)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#c7c9d8] block">
                    Providers chargés automatiquement (1 à 3)
                  </span>
                  <div
                    className="inline-flex flex-wrap items-center gap-1.5"
                    role="group"
                    aria-label="Providers par défaut"
                  >
                    {(['tmdb', 'tvdb', 'imdb'] as EpisodeSource[]).map(src => {
                      const active = defaultSources.includes(src);
                      const label = src === 'tmdb' ? 'TMDB' : src === 'tvdb' ? 'TVDB' : 'IMDb (OMDb)';
                      const activeClasses =
                        src === 'tmdb'
                          ? 'bg-[#1a1c26] border-[#01b4e4] text-[#66d9f7]'
                          : src === 'tvdb'
                            ? 'bg-[#1a221d] border-[#90cea1] text-[#90cea1]'
                            : 'bg-amber-500/15 border-amber-400/70 text-amber-300';
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() => handleToggleDefaultSource(src)}
                          aria-pressed={active}
                          title={
                            active && defaultSources.length === 1
                              ? `${label} — Au moins 1 provider doit rester actif`
                              : active
                                ? `Retirer ${label} du chargement automatique`
                                : `Charger ${label} automatiquement`
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? activeClasses
                              : 'bg-[#141418] border-[#2c2c38] text-[#a9abc0] hover:text-[#e6e7ef] hover:bg-[#1f1f29]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#c7c9d8] block">
                    Synchronisation par défaut
                  </span>
                  <div
                    className="inline-flex items-center gap-1 p-0.5 bg-[#141418] border border-[#272732] rounded-md"
                    role="group"
                    aria-label="Synchronisation par défaut"
                  >
                    {DEFAULT_SYNC_OPTIONS.map(opt => {
                      const active = defaultSyncMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onChangeDefaultSyncMode(opt.value)}
                          aria-pressed={active}
                          title={opt.title}
                          className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#1c222e] text-[#66d9f7]'
                              : 'text-[#8e90a6] hover:text-[#e6e7ef]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="pb-3 border-b border-[#21212b] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e6e7ef]">
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#01b4e4]" aria-hidden="true" />
                  <span>Synchronisation par nom — seuil &amp; bonus</span>
                </div>
                {(nameSyncConfig.threshold !== APP_DEFAULTS.nameSyncConfig.threshold ||
                  nameSyncConfig.sameDateBonus !== APP_DEFAULTS.nameSyncConfig.sameDateBonus ||
                  nameSyncConfig.sameNumberBonus !== APP_DEFAULTS.nameSyncConfig.sameNumberBonus) && (
                  <button
                    type="button"
                    onClick={() => onChangeNameSyncConfig(APP_DEFAULTS.nameSyncConfig)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#8e90a6] hover:text-[#66d9f7] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>
                      Réinitialiser (
                      {Math.round(APP_DEFAULTS.nameSyncConfig.threshold * 100)}% / +
                      {Math.round(APP_DEFAULTS.nameSyncConfig.sameDateBonus * 100)}% / +
                      {Math.round(APP_DEFAULTS.nameSyncConfig.sameNumberBonus * 100)}%)
                    </span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label htmlFor="name-sync-threshold" className="font-medium text-[#c7c9d8]">
                      Seuil de correspondance
                    </label>
                    <span className="font-semibold text-[#66d9f7] tabular-nums">
                      {Math.round(nameSyncConfig.threshold * 100)} %
                    </span>
                  </div>
                  <input
                    id="name-sync-threshold"
                    type="range"
                    min={40}
                    max={95}
                    step={5}
                    value={Math.round(nameSyncConfig.threshold * 100)}
                    onChange={e =>
                      onChangeNameSyncConfig({
                        ...nameSyncConfig,
                        threshold: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-[#01b4e4] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label htmlFor="name-sync-date-bonus" className="font-medium text-[#c7c9d8]">
                      Bonus date identique
                    </label>
                    <span className="font-semibold text-[#90cea1] tabular-nums">
                      +{Math.round(nameSyncConfig.sameDateBonus * 100)} %
                    </span>
                  </div>
                  <input
                    id="name-sync-date-bonus"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(nameSyncConfig.sameDateBonus * 100)}
                    onChange={e =>
                      onChangeNameSyncConfig({
                        ...nameSyncConfig,
                        sameDateBonus: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-[#90cea1] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label htmlFor="name-sync-number-bonus" className="font-medium text-[#c7c9d8]">
                      Bonus numérotation (SxxEyy)
                    </label>
                    <span className="font-semibold text-[#90cea1] tabular-nums">
                      +{Math.round(nameSyncConfig.sameNumberBonus * 100)} %
                    </span>
                  </div>
                  <input
                    id="name-sync-number-bonus"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(nameSyncConfig.sameNumberBonus * 100)}
                    onChange={e =>
                      onChangeNameSyncConfig({
                        ...nameSyncConfig,
                        sameNumberBonus: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-[#90cea1] cursor-pointer"
                  />
                </div>
              </div>

              <p className="text-[11px] text-[#777990]">
                En mode Nom, le score combiné (similarité du titre + bonus) doit atteindre ce seuil. S&apos;il reste des épisodes non appairés, une passe de secours double les bonus de date et de numérotation (au même seuil). Les conflits explicites (ex : Part 1 / Part 2) restent bloqués.
              </p>
            </div>

            <form onSubmit={handleSaveKeys} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="api-key-input" className="text-xs font-medium text-[#c7c9d8]">
                    Clé API TMDB (v3)
                  </label>
                  {serverSourcesStatus.tmdbConfiguredOnServer && (
                    <span className="text-[11px] text-[#90cea1]">Serveur</span>
                  )}
                </div>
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
                  Les autres paramètres sont mémorisés automatiquement ; ce bouton enregistre uniquement les clés API dans votre navigateur.
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 bg-[#01b4e4]/20 hover:bg-[#01b4e4]/30 border border-[#01b4e4]/60 text-[#66d9f7] text-xs font-semibold px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#90cea1]" aria-hidden="true" />
                      <span>Clés API enregistrées</span>
                    </>
                  ) : (
                    <span>Enregistrer les clés API</span>
                  )}
                </button>
              </div>
            </form>

            <div className="pt-3 border-t border-[#21212b] flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-[#8e90a6]">
                Sauvegarde locale (réglages, épingles, historique et IDs manuels — sans les clés API).
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onExportBackup();
                    setBackupFeedback({ ok: true, message: 'Sauvegarde JSON téléchargée.' });
                    window.setTimeout(() => setBackupFeedback(null), 2500);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#2c2c38] bg-[#141418] hover:bg-[#1e1e26] text-[11px] font-medium text-[#c7c9d8] hover:text-[#e6e7ef] transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" aria-hidden="true" />
                  <span>Exporter JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#2c2c38] bg-[#141418] hover:bg-[#1e1e26] text-[11px] font-medium text-[#c7c9d8] hover:text-[#e6e7ef] transition-colors cursor-pointer"
                >
                  <Upload className="w-3 h-3" aria-hidden="true" />
                  <span>Importer JSON</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    void file.text().then(text => {
                      const res = onImportBackup(text);
                      setBackupFeedback(res);
                      window.setTimeout(() => setBackupFeedback(null), 3500);
                    });
                  }}
                />
              </div>
              {backupFeedback && (
                <p
                  role="status"
                  className={`w-full text-[11px] ${
                    backupFeedback.ok ? 'text-[#90cea1]' : 'text-amber-300'
                  }`}
                >
                  {backupFeedback.message}
                </p>
              )}
            </div>
          </section>
        )}
      </div>
    </header>
  );
}
