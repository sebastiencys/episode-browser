import type {
  EpisodeSource,
  EpisodeSyncMode,
  NameSyncConfig,
  RecentShowEntry,
} from '../types/tmdb';
import { sanitizeDefaultSources, sanitizeDefaultSyncMode } from './appDefaults';
import { sanitizeNameSyncConfig } from './episodeSync';
import {
  type ManualExternalIdsMap,
  sanitizeManualExternalIdsMap,
} from './externalIdOverrides';
import {
  type ManualPairingsMap,
  sanitizeManualPairingsMap,
} from './manualPairings';
import { normalizeLocaleCode } from './localeLanguages';
import type { AlignedSeasonGroup } from './episodeSync';

export const BACKUP_SCHEMA_VERSION = 1;

export interface AppBackupPayload {
  version: number;
  exportedAt: string;
  primaryLanguage?: string;
  secondaryLanguage?: string;
  seasonsCollapsedPreference?: boolean;
  defaultSources?: EpisodeSource[];
  defaultSyncMode?: EpisodeSyncMode;
  nameSyncConfig?: NameSyncConfig;
  pinnedShows?: number[];
  pinnedGenres?: string[];
  recentSearches?: string[];
  recentShows?: RecentShowEntry[];
  manualExternalIds?: ManualExternalIdsMap;
  manualPairings?: ManualPairingsMap;
}

export function buildAppBackupPayload(data: Omit<AppBackupPayload, 'version' | 'exportedAt'>): AppBackupPayload {
  return {
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...data,
  };
}

export function parseAppBackupPayload(
  rawJson: string
): { payload?: AppBackupPayload; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { error: 'Fichier JSON invalide.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: 'Format de sauvegarde non reconnu.' };
  }

  const obj = parsed as Record<string, unknown>;
  const out: AppBackupPayload = {
    version: typeof obj.version === 'number' ? obj.version : BACKUP_SCHEMA_VERSION,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
  };

  let recognizedKeys = 0;

  if (typeof obj.primaryLanguage === 'string' && obj.primaryLanguage.trim()) {
    out.primaryLanguage = normalizeLocaleCode(obj.primaryLanguage, 'fr-FR');
    recognizedKeys += 1;
  }
  if (typeof obj.secondaryLanguage === 'string') {
    out.secondaryLanguage = obj.secondaryLanguage.trim()
      ? normalizeLocaleCode(obj.secondaryLanguage, '')
      : '';
    recognizedKeys += 1;
  }
  if (typeof obj.seasonsCollapsedPreference === 'boolean') {
    out.seasonsCollapsedPreference = obj.seasonsCollapsedPreference;
    recognizedKeys += 1;
  }
  if (Array.isArray(obj.defaultSources)) {
    out.defaultSources = sanitizeDefaultSources(obj.defaultSources);
    recognizedKeys += 1;
  }
  if (typeof obj.defaultSyncMode === 'string') {
    out.defaultSyncMode = sanitizeDefaultSyncMode(obj.defaultSyncMode);
    recognizedKeys += 1;
  }
  if (obj.nameSyncConfig && typeof obj.nameSyncConfig === 'object') {
    out.nameSyncConfig = sanitizeNameSyncConfig(obj.nameSyncConfig as Partial<NameSyncConfig>);
    recognizedKeys += 1;
  }
  if (Array.isArray(obj.pinnedShows)) {
    out.pinnedShows = obj.pinnedShows
      .map(Number)
      .filter(id => Number.isInteger(id) && id > 0);
    recognizedKeys += 1;
  }
  if (Array.isArray(obj.pinnedGenres)) {
    out.pinnedGenres = obj.pinnedGenres.filter(
      (g): g is string => typeof g === 'string' && g.trim().length > 0
    );
    recognizedKeys += 1;
  }
  if (Array.isArray(obj.recentSearches)) {
    out.recentSearches = obj.recentSearches.filter(
      (s): s is string => typeof s === 'string' && s.trim().length > 0
    );
    recognizedKeys += 1;
  }
  if (Array.isArray(obj.recentShows)) {
    out.recentShows = obj.recentShows
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object') &&
          typeof (item as Record<string, unknown>).id === 'number' &&
          typeof (item as Record<string, unknown>).name === 'string' &&
          ((item as Record<string, unknown>).name as string).trim().length > 0
      )
      .map(item => ({
        id: item.id as number,
        name: (item.name as string).trim(),
        year: typeof item.year === 'string' ? item.year : '',
        rating: typeof item.rating === 'number' ? item.rating : 0,
        posterPath: typeof item.posterPath === 'string' ? item.posterPath : '',
        genres: Array.isArray(item.genres)
          ? item.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
          : [],
      }));
    recognizedKeys += 1;
  }
  if (obj.manualExternalIds && typeof obj.manualExternalIds === 'object') {
    out.manualExternalIds = sanitizeManualExternalIdsMap(obj.manualExternalIds);
    recognizedKeys += 1;
  }
  if (obj.manualPairings && typeof obj.manualPairings === 'object') {
    out.manualPairings = sanitizeManualPairingsMap(obj.manualPairings);
    recognizedKeys += 1;
  }

  if (recognizedKeys === 0) {
    return { error: 'Aucun paramètre exploitable trouvé dans ce fichier.' };
  }

  return { payload: out };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildComparisonCsv(
  sources: EpisodeSource[],
  groupedBySeason: AlignedSeasonGroup[]
): string {
  const headers: string[] = ['Saison', 'Ecart', 'Detail_ecarts'];
  for (const src of sources) {
    const label = src.toUpperCase();
    headers.push(`${label}_Code`, `${label}_Titre`, `${label}_Titre_secondaire`, `${label}_Date`);
  }

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const group of groupedBySeason) {
    for (const row of group.rows) {
      const diffTags: string[] = [];
      if (row.diffs.hasMissing) diffTags.push('absent');
      if (row.diffs.hasNumberMismatch) diffTags.push('numero');
      if (row.diffs.hasTitleMismatch) diffTags.push('titre');
      if (row.diffs.hasDateMismatch) diffTags.push('date');
      if (row.diffs.hasFinaleMismatch) diffTags.push('final');

      const cells: Array<string | number | boolean> = [
        group.season,
        row.diffs.hasAnyDiff ? 'oui' : 'non',
        diffTags.join('; '),
      ];

      for (const src of sources) {
        const ep = row.cells[src];
        cells.push(ep?.code || '', ep?.title || '', ep?.secondaryTitle || '', ep?.air || '');
      }
      lines.push(cells.map(escapeCsvCell).join(','));
    }
  }

  return lines.join('\r\n');
}

function escapeMdCell(value: string | null | undefined): string {
  return (value || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function buildComparisonMarkdown(
  showTitle: string,
  sources: EpisodeSource[],
  groupedBySeason: AlignedSeasonGroup[],
  options?: { onlyDiffs?: boolean }
): string {
  const lines: string[] = [
    `# ${showTitle.trim() || 'Série'}${options?.onlyDiffs ? ' — Écarts' : ''}`,
    '',
  ];

  const hasAnyRow = groupedBySeason.some(group => group.rows.length > 0);
  if (!hasAnyRow) {
    lines.push('_Aucun épisode à afficher._');
    return lines.join('\n');
  }

  const isMulti = sources.length >= 2;
  const headerCols = [
    ...sources.map(src => src.toUpperCase()),
    ...(isMulti ? ['Écarts'] : []),
  ];
  const sepCols = headerCols.map(() => '---');

  for (const group of groupedBySeason) {
    if (group.rows.length === 0) continue;
    const seasonTitle = group.season === 0 ? 'Saison 0 (Spéciaux)' : `Saison ${group.season}`;
    lines.push(`## ${seasonTitle}`, '');
    lines.push(`| ${headerCols.join(' | ')} |`);
    lines.push(`| ${sepCols.join(' | ')} |`);

    for (const row of group.rows) {
      const cells = sources.map(src => {
        const ep = row.cells[src];
        if (!ep) return '—';
        const parts = [`**${ep.code}** ${escapeMdCell(ep.title || `Épisode ${ep.e}`)}`];
        if (ep.air) parts.push(`(${ep.air})`);
        return parts.join(' ');
      });

      if (isMulti) {
        const diffTags: string[] = [];
        if (row.diffs.hasMissing) diffTags.push('absent');
        if (row.diffs.hasNumberMismatch) diffTags.push('numéro');
        if (row.diffs.hasTitleMismatch) diffTags.push('titre');
        if (row.diffs.hasDateMismatch) diffTags.push('date');
        if (row.diffs.hasFinaleMismatch) diffTags.push('final');
        cells.push(diffTags.length > 0 ? diffTags.join(', ') : 'ok');
      }

      lines.push(`| ${cells.join(' | ')} |`);
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd();
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
