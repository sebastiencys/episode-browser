import type { ClassifiedEpisode, EpisodeSource } from '../types/tmdb';

const VALID_SOURCES = new Set<EpisodeSource>(['tmdb', 'tvdb', 'imdb']);

export interface ManualPairingEntry {
  id: string;
  cells: Partial<Record<EpisodeSource, string>>;
}

export interface ShowManualPairings {
  pairings: ManualPairingEntry[];
  detached: string[];
}

export type ManualPairingsMap = Record<string, ShowManualPairings>;

export function episodeStableKey(ep: Pick<ClassifiedEpisode, 's' | 'e'>): string {
  return `${ep.s}:${ep.e}`;
}

export function episodeDetachToken(source: EpisodeSource, epKey: string): string {
  return `${source}:${epKey}`;
}

function isValidEpKey(raw: unknown): raw is string {
  return typeof raw === 'string' && /^\d{1,4}:\d{1,4}$/.test(raw.trim());
}

function isValidDetachToken(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const match = /^(tmdb|tvdb|imdb):(\d{1,4}:\d{1,4})$/.exec(raw.trim());
  return Boolean(match);
}

export function sanitizeShowManualPairings(raw: unknown): ShowManualPairings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { pairings: [], detached: [] };
  }
  const obj = raw as Record<string, unknown>;
  const pairings: ManualPairingEntry[] = [];
  const seenCellTokens = new Set<string>();

  if (Array.isArray(obj.pairings)) {
    for (const item of obj.pairings) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const entry = item as Record<string, unknown>;
      const rawCells = entry.cells;
      if (!rawCells || typeof rawCells !== 'object' || Array.isArray(rawCells)) continue;

      const cells: Partial<Record<EpisodeSource, string>> = {};
      for (const [src, key] of Object.entries(rawCells as Record<string, unknown>)) {
        if (!VALID_SOURCES.has(src as EpisodeSource)) continue;
        if (!isValidEpKey(key)) continue;
        const cleanKey = key.trim();
        const token = episodeDetachToken(src as EpisodeSource, cleanKey);
        if (seenCellTokens.has(token)) continue;
        cells[src as EpisodeSource] = cleanKey;
        seenCellTokens.add(token);
      }

      if (Object.keys(cells).length >= 2) {
        const id =
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim()
            : Object.entries(cells)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([s, k]) => `${s}:${k}`)
                .join('|');
        pairings.push({ id, cells });
      }
    }
  }

  const detached = Array.isArray(obj.detached)
    ? Array.from(
        new Set(
          obj.detached
            .filter(isValidDetachToken)
            .map(token => token.trim())
            .filter(token => !seenCellTokens.has(token))
        )
      )
    : [];

  return { pairings, detached };
}

export function sanitizeManualPairingsMap(raw: unknown): ManualPairingsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: ManualPairingsMap = {};
  for (const [showKey, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{1,10}$/.test(showKey)) continue;
    const sanitized = sanitizeShowManualPairings(val);
    if (sanitized.pairings.length > 0 || sanitized.detached.length > 0) {
      result[showKey] = sanitized;
    }
  }
  return result;
}

export function upsertManualPairing(
  current: ShowManualPairings | undefined,
  a: { source: EpisodeSource; epKey: string },
  b: { source: EpisodeSource; epKey: string }
): ShowManualPairings {
  if (a.source === b.source) {
    return current ?? { pairings: [], detached: [] };
  }
  const base = sanitizeShowManualPairings(current);
  const tokenA = episodeDetachToken(a.source, a.epKey);
  const tokenB = episodeDetachToken(b.source, b.epKey);

  // Remove both endpoints from any existing manual pairing or detach list
  const remainingPairings: ManualPairingEntry[] = [];
  let mergedCells: Partial<Record<EpisodeSource, string>> = {
    [a.source]: a.epKey,
    [b.source]: b.epKey,
  };

  for (const p of base.pairings) {
    const hasA = p.cells[a.source] === a.epKey;
    const hasB = p.cells[b.source] === b.epKey;
    if (hasA || hasB) {
      // Carry over unrelated third-provider cell if compatible
      for (const [src, key] of Object.entries(p.cells) as Array<[EpisodeSource, string]>) {
        if (src !== a.source && src !== b.source && !mergedCells[src]) {
          mergedCells[src] = key;
        }
      }
      continue;
    }
    remainingPairings.push(p);
  }

  const nextId = Object.entries(mergedCells)
    .sort(([sa], [sb]) => sa.localeCompare(sb))
    .map(([s, k]) => `${s}:${k}`)
    .join('|');

  remainingPairings.push({ id: nextId, cells: mergedCells });

  const nextDetached = base.detached.filter(t => t !== tokenA && t !== tokenB);
  return sanitizeShowManualPairings({ pairings: remainingPairings, detached: nextDetached });
}

export function detachEpisodeFromRow(
  current: ShowManualPairings | undefined,
  rowCells: Partial<Record<EpisodeSource, ClassifiedEpisode | null>>,
  targetSource: EpisodeSource,
  targetEpKey: string
): ShowManualPairings {
  const base = sanitizeShowManualPairings(current);
  const targetToken = episodeDetachToken(targetSource, targetEpKey);

  const nextPairings: ManualPairingEntry[] = [];
  let removedFromManual = false;

  for (const p of base.pairings) {
    if (p.cells[targetSource] === targetEpKey) {
      removedFromManual = true;
      const remainingCells = { ...p.cells };
      delete remainingCells[targetSource];
      if (Object.keys(remainingCells).length >= 2) {
        nextPairings.push({
          ...p,
          cells: remainingCells,
        });
      }
    } else {
      nextPairings.push(p);
    }
  }

  // Always add to detached if it was auto-matched (or if another cell existed on the row)
  const otherPresentCount = Object.entries(rowCells).filter(
    ([src, ep]) => src !== targetSource && Boolean(ep)
  ).length;
  const nextDetached = new Set(base.detached);
  if (!removedFromManual || otherPresentCount > 0) {
    nextDetached.add(targetToken);
  }

  return sanitizeShowManualPairings({
    pairings: nextPairings,
    detached: Array.from(nextDetached),
  });
}

export function restoreEpisodeAutoMatch(
  current: ShowManualPairings | undefined,
  source: EpisodeSource,
  epKey: string
): ShowManualPairings {
  const base = sanitizeShowManualPairings(current);
  const token = episodeDetachToken(source, epKey);
  return sanitizeShowManualPairings({
    pairings: base.pairings,
    detached: base.detached.filter(t => t !== token),
  });
}

export function removeManualPairingById(
  current: ShowManualPairings | undefined,
  pairingId: string
): ShowManualPairings {
  const base = sanitizeShowManualPairings(current);
  return sanitizeShowManualPairings({
    pairings: base.pairings.filter(p => p.id !== pairingId),
    detached: base.detached,
  });
}
