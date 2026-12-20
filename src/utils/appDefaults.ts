import type { EpisodeSource, EpisodeSyncMode, NameSyncConfig } from '../types/tmdb';
import {
  DEFAULT_NAME_SYNC_CONFIG,
  sanitizeNameSyncConfig,
  sortSourcesCanonical,
} from './episodeSync';
import {
  DEFAULT_PRIMARY_LANGUAGE,
  getBaseLanguageCode,
  normalizeLocaleCode,
} from './localeLanguages';

export interface AppDefaults {
  primaryLanguage: string;
  secondaryLanguage: string;
  defaultSources: EpisodeSource[];
  defaultSyncMode: EpisodeSyncMode;
  seasonsCollapsed: boolean;
  nameSyncConfig: NameSyncConfig;
}

const VALID_SOURCES: EpisodeSource[] = ['tmdb', 'tvdb', 'imdb'];
const VALID_SYNC_MODES: EpisodeSyncMode[] = ['numbering', 'name', 'date'];

export function sanitizeDefaultSources(raw: unknown): EpisodeSource[] {
  if (!Array.isArray(raw)) return ['tmdb'];
  const filtered = raw.filter(
    (s): s is EpisodeSource =>
      typeof s === 'string' && VALID_SOURCES.includes(s as EpisodeSource)
  );
  const sorted = sortSourcesCanonical(filtered);
  return sorted.length > 0 ? sorted : ['tmdb'];
}

export function sanitizeDefaultSyncMode(raw: unknown): EpisodeSyncMode {
  return typeof raw === 'string' && VALID_SYNC_MODES.includes(raw as EpisodeSyncMode)
    ? (raw as EpisodeSyncMode)
    : 'numbering';
}

function parseSourcesEnv(raw?: string): EpisodeSource[] {
  if (!raw || !raw.trim()) return ['tmdb'];
  const tokens = raw
    .split(',')
    .map(part => part.trim().toLowerCase())
    .filter(Boolean);
  return sanitizeDefaultSources(tokens);
}

function parseBooleanEnv(raw: string | undefined, fallback: boolean): boolean {
  if (!raw || !raw.trim()) return fallback;
  const val = raw.trim().toLowerCase();
  if (val === 'true' || val === '1' || val === 'yes' || val === 'oui') return true;
  if (val === 'false' || val === '0' || val === 'no' || val === 'non') return false;
  return fallback;
}

/**
 * Parses a ratio/percentage env var (accepts either "0.72" or "72" / "72%").
 */
function parseRatioEnv(raw: string | undefined, fallback: number): number {
  if (!raw || !raw.trim()) return fallback;
  const cleaned = raw.trim().replace('%', '').replace(',', '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return fallback;
  return num > 1 ? num / 100 : num;
}

export function resolveAppDefaults(
  env: Record<string, string | undefined> = {}
): AppDefaults {
  const rawPrimary = env.VITE_DEFAULT_PRIMARY_LANGUAGE?.trim();
  const primaryLanguage = rawPrimary
    ? normalizeLocaleCode(rawPrimary, DEFAULT_PRIMARY_LANGUAGE)
    : DEFAULT_PRIMARY_LANGUAGE;

  const rawSecondary = env.VITE_DEFAULT_SECONDARY_LANGUAGE?.trim();
  let secondaryLanguage = '';
  if (rawSecondary) {
    const normalizedSec = normalizeLocaleCode(rawSecondary, '');
    if (
      normalizedSec &&
      getBaseLanguageCode(normalizedSec) !== getBaseLanguageCode(primaryLanguage)
    ) {
      secondaryLanguage = normalizedSec;
    }
  }

  const defaultSources = parseSourcesEnv(env.VITE_DEFAULT_SOURCES);
  const defaultSyncMode = sanitizeDefaultSyncMode(
    env.VITE_DEFAULT_SYNC_MODE?.trim().toLowerCase()
  );
  const seasonsCollapsed = parseBooleanEnv(env.VITE_DEFAULT_SEASONS_COLLAPSED, false);

  const nameSyncConfig = sanitizeNameSyncConfig({
    threshold: parseRatioEnv(
      env.VITE_DEFAULT_NAME_SYNC_THRESHOLD,
      DEFAULT_NAME_SYNC_CONFIG.threshold
    ),
    sameDateBonus: parseRatioEnv(
      env.VITE_DEFAULT_NAME_SYNC_DATE_BONUS,
      DEFAULT_NAME_SYNC_CONFIG.sameDateBonus
    ),
    sameNumberBonus: parseRatioEnv(
      env.VITE_DEFAULT_NAME_SYNC_NUMBER_BONUS,
      DEFAULT_NAME_SYNC_CONFIG.sameNumberBonus
    ),
  });

  return {
    primaryLanguage,
    secondaryLanguage,
    defaultSources,
    defaultSyncMode,
    seasonsCollapsed,
    nameSyncConfig,
  };
}

const viteEnv =
  typeof import.meta !== 'undefined' &&
  (import.meta as { env?: Record<string, string | undefined> }).env
    ? (import.meta as { env?: Record<string, string | undefined> }).env!
    : {};

export const APP_DEFAULTS: AppDefaults = resolveAppDefaults(viteEnv);
