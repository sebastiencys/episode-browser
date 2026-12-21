import { foldSearchText } from './episodeSearch';

const MS_PER_DAY = 86_400_000;

export function parseIsoDateUtcMs(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

export function computeDateDeltaDays(
  referenceAir: string | null | undefined,
  targetAir: string | null | undefined
): number | null {
  const refMs = parseIsoDateUtcMs(referenceAir);
  const targetMs = parseIsoDateUtcMs(targetAir);
  if (refMs === null || targetMs === null) return null;
  return Math.round((targetMs - refMs) / MS_PER_DAY);
}

export function formatDateDeltaLabel(deltaDays: number | null): string {
  if (deltaDays === null || deltaDays === 0) return '';
  return deltaDays > 0 ? `+${deltaDays} j` : `${deltaDays} j`;
}

function normalizeTokenForDiff(raw: string): string {
  const folded = foldSearchText(raw)
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/^0+(?=\d)/, '');
  return folded;
}

export interface TitleDiffSegment {
  text: string;
  diff: boolean;
}

export function computeTitleDiffSegments(
  title: string,
  referenceTitle: string
): TitleDiffSegment[] {
  if (!title) return [];
  if (!referenceTitle) return [{ text: title, diff: false }];

  const refTokens = new Set(
    referenceTitle
      .split(/(\s+|['’\-–—:;,./()[\]!?«»"•]+)/)
      .map(normalizeTokenForDiff)
      .filter(Boolean)
  );

  const parts = title.split(/(\s+)/);
  const rawSegments: TitleDiffSegment[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      rawSegments.push({ text: part, diff: false });
      continue;
    }

    // Split internal punctuation while preserving exact original text
    const subParts = part.split(/(['’\-–—:;,./()[\]!?«»"•]+)/);
    for (const sub of subParts) {
      if (!sub) continue;
      const norm = normalizeTokenForDiff(sub);
      if (!norm) {
        rawSegments.push({ text: sub, diff: false });
      } else {
        rawSegments.push({ text: sub, diff: !refTokens.has(norm) });
      }
    }
  }

  // Merge adjacent segments with identical diff flag
  const merged: TitleDiffSegment[] = [];
  for (const seg of rawSegments) {
    const prev = merged[merged.length - 1];
    if (prev && prev.diff === seg.diff) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged;
}
