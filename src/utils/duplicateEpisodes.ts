import type { ClassifiedEpisode, EpisodeSource } from '../types/tmdb';
import {
  evaluateDuplicateEpisodeMatch,
  isGenericEpisodeTitle,
  normalizeTitleForDuplicate,
  type DuplicateReason,
} from './episodeSync';

export { isGenericEpisodeTitle, type DuplicateReason };

export interface DuplicateMatchEntry {
  episode: ClassifiedEpisode;
  reason: DuplicateReason;
  similarity: number;
}

export interface DuplicateEpisodeGroup {
  id: string;
  source: EpisodeSource;
  primary: ClassifiedEpisode;
  duplicates: DuplicateMatchEntry[];
  strongestReason: DuplicateReason;
}

export interface DetectDuplicatesOptions {
  includeSpecials: boolean;
}

const REASON_PRIORITY: Record<DuplicateReason, number> = {
  exact_title_and_date: 4,
  exact_title: 3,
  same_date_similar_title: 2,
  similar_title: 1,
};

export const DUPLICATE_REASON_LABELS: Record<DuplicateReason, string> = {
  exact_title_and_date: 'Titre et date identiques',
  exact_title: 'Titre identique',
  same_date_similar_title: 'Même date et titre proche',
  similar_title: 'Titre très proche',
};

const MIN_SIGNIFICANT_TOKEN_LENGTH = 3;

function compareEpisodesByNumber(a: ClassifiedEpisode, b: ClassifiedEpisode): number {
  if (a.s !== b.s) return a.s - b.s;
  if (a.e !== b.e) return a.e - b.e;
  return (a.air || '').localeCompare(b.air || '');
}

function getEpisodeIdentityKey(ep: ClassifiedEpisode, index: number): string {
  return `${ep.code}-${ep.episodeId ?? index}`;
}

interface IndexedEpisode {
  ep: ClassifiedEpisode;
  index: number;
  normTitle: string;
  normSecondary: string;
  hasUsablePrimary: boolean;
  hasUsableSecondary: boolean;
  air: string;
}

function extractIndexTokens(normTitle: string): string[] {
  if (!normTitle) return [];
  return normTitle
    .split(/\s+/)
    .filter(token => token.length >= MIN_SIGNIFICANT_TOKEN_LENGTH);
}

/**
 * Detect suspected duplicate episodes inside a single source list.
 * Episodes are grouped into connected components and sorted by lowest (season, episode)
 * so `primary` is always the lowest numbering and `duplicates` are the subsequent ones.
 */
export function detectDuplicateEpisodesInSource(
  source: EpisodeSource,
  episodes: ClassifiedEpisode[],
  options: DetectDuplicatesOptions
): DuplicateEpisodeGroup[] {
  const scoped = (options.includeSpecials ? episodes : episodes.filter(ep => ep.s > 0))
    .slice()
    .sort(compareEpisodesByNumber);

  if (scoped.length < 2) return [];

  const indexed: IndexedEpisode[] = scoped.map((ep, index) => {
    const normTitle = normalizeTitleForDuplicate(ep.title);
    const normSecondary = normalizeTitleForDuplicate(ep.secondaryTitle);
    return {
      ep,
      index,
      normTitle,
      normSecondary,
      hasUsablePrimary: !isGenericEpisodeTitle(normTitle),
      hasUsableSecondary: !isGenericEpisodeTitle(normSecondary),
      air: (ep.air || '').trim(),
    };
  });

  // Build candidate buckets (exact titles, air dates, and tokens) to avoid O(n^2) scans
  const buckets = new Map<string, number[]>();
  const addToBucket = (key: string, idx: number) => {
    const list = buckets.get(key);
    if (list) list.push(idx);
    else buckets.set(key, [idx]);
  };

  for (const item of indexed) {
    if (item.hasUsablePrimary) {
      addToBucket(`t:${item.normTitle}`, item.index);
      for (const token of new Set(extractIndexTokens(item.normTitle))) {
        addToBucket(`w:${token}`, item.index);
      }
    }
    if (item.hasUsableSecondary) {
      addToBucket(`s:${item.normSecondary}`, item.index);
      for (const token of new Set(extractIndexTokens(item.normSecondary))) {
        addToBucket(`sw:${token}`, item.index);
      }
    }
    if (item.air) {
      addToBucket(`d:${item.air}`, item.index);
    }
  }

  // Disjoint set (Union-Find) to group chains of duplicates together
  const parent = indexed.map(item => item.index);
  const find = (x: number): number => {
    let cur = x;
    while (parent[cur] !== cur) {
      parent[cur] = parent[parent[cur]];
      cur = parent[cur];
    }
    return cur;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    if (ra < rb) parent[rb] = ra;
    else parent[ra] = rb;
  };

  const bestMatchByPair = new Map<string, { reason: DuplicateReason; similarity: number }>();
  const evaluatedPairs = new Set<string>();

  for (const bucket of buckets.values()) {
    if (bucket.length < 2) continue;
    if (bucket.length > 200) continue;

    for (let i = 0; i < bucket.length; i += 1) {
      for (let j = i + 1; j < bucket.length; j += 1) {
        const aIdx = bucket[i] < bucket[j] ? bucket[i] : bucket[j];
        const bIdx = bucket[i] < bucket[j] ? bucket[j] : bucket[i];
        const pairKey = `${aIdx}:${bIdx}`;
        if (evaluatedPairs.has(pairKey)) continue;
        evaluatedPairs.add(pairKey);

        const match = evaluateDuplicateEpisodeMatch(indexed[aIdx], indexed[bIdx]);
        if (!match) continue;
        union(aIdx, bIdx);
        bestMatchByPair.set(pairKey, match);
      }
    }
  }

  const components = new Map<number, number[]>();
  for (const item of indexed) {
    const root = find(item.index);
    const members = components.get(root);
    if (members) members.push(item.index);
    else components.set(root, [item.index]);
  }

  const groups: DuplicateEpisodeGroup[] = [];

  for (const members of components.values()) {
    if (members.length < 2) continue;
    members.sort((a, b) => a - b);
    const primaryIdx = members[0];
    const primary = indexed[primaryIdx].ep;
    const duplicates: DuplicateMatchEntry[] = [];
    let strongestReason: DuplicateReason = 'similar_title';

    for (let i = 1; i < members.length; i += 1) {
      const dupIdx = members[i];
      let bestForDup: { reason: DuplicateReason; similarity: number } | null = null;
      for (let k = 0; k < i; k += 1) {
        const prevIdx = members[k];
        const key = `${prevIdx}:${dupIdx}`;
        const candidate = bestMatchByPair.get(key);
        if (!candidate) continue;
        if (
          !bestForDup ||
          REASON_PRIORITY[candidate.reason] > REASON_PRIORITY[bestForDup.reason] ||
          (REASON_PRIORITY[candidate.reason] === REASON_PRIORITY[bestForDup.reason] &&
            candidate.similarity > bestForDup.similarity)
        ) {
          bestForDup = candidate;
        }
      }

      const reason = bestForDup?.reason ?? 'similar_title';
      const similarity = bestForDup?.similarity ?? 0.85;
      if (REASON_PRIORITY[reason] > REASON_PRIORITY[strongestReason]) {
        strongestReason = reason;
      }

      duplicates.push({
        episode: indexed[dupIdx].ep,
        reason,
        similarity,
      });
    }

    groups.push({
      id: `${source}:${getEpisodeIdentityKey(primary, primaryIdx)}`,
      source,
      primary,
      duplicates,
      strongestReason,
    });
  }

  return groups.sort((a, b) => compareEpisodesByNumber(a.primary, b.primary));
}

export function detectDuplicatesAcrossSources(
  sources: EpisodeSource[],
  episodesBySource: Partial<Record<EpisodeSource, ClassifiedEpisode[]>>,
  options: DetectDuplicatesOptions
): Record<EpisodeSource, DuplicateEpisodeGroup[]> {
  const result: Record<EpisodeSource, DuplicateEpisodeGroup[]> = {
    tmdb: [],
    tvdb: [],
    imdb: [],
  };
  for (const source of sources) {
    const list = episodesBySource[source];
    if (!list || list.length < 2) continue;
    result[source] = detectDuplicateEpisodesInSource(source, list, options);
  }
  return result;
}
