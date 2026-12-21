import type {
  ClassifiedEpisode,
  GenreSection,
  RecentShowEntry,
  TitleLanguage,
  TmdbShowSummary,
} from '../types/tmdb';

export const GENRE_MAP: Record<number, string> = {
  10759: 'Action & Aventure',
  16: 'Animation',
  35: 'Comédie',
  80: 'Crime',
  99: 'Documentaire',
  18: 'Drame',
  10751: 'Familial',
  10762: 'Kids',
  9648: 'Mystère',
  10763: 'News',
  10764: 'Réalité',
  10765: 'Sci-Fi & Fantastique',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'Guerre & Politique',
  37: 'Western',
};

export interface EpisodeFilterOptions {
  query: string;
  season: string;
  onlyFinales: boolean;
}

const FULL_FRENCH_MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export function episodeMatchesDate(airDate: string, rawQuery: string): boolean {
  if (!airDate) return false;
  const query = rawQuery.trim().toLowerCase();
  if (!query) return false;

  const isoParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(airDate.trim());
  if (!isoParts) {
    return airDate.toLowerCase().includes(query);
  }

  const [, y, m, d] = isoParts;

  // 4-digit year (or 3-digit prefix while typing e.g. "201")
  if (/^\d{3,4}$/.test(query)) {
    return y.startsWith(query);
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const dmyMatch = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(query);
  if (dmyMatch) {
    const qDay = dmyMatch[1].padStart(2, '0');
    const qMonth = dmyMatch[2].padStart(2, '0');
    const qYear = dmyMatch[3];
    return qYear === y && qMonth === m && qDay === d;
  }

  // YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  const ymdMatch = /^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/.exec(query);
  if (ymdMatch) {
    const qYear = ymdMatch[1];
    const qMonth = ymdMatch[2].padStart(2, '0');
    const qDay = ymdMatch[3].padStart(2, '0');
    return qYear === y && qMonth === m && qDay === d;
  }

  // YYYY-MM or YYYY/MM
  const ymMatch = /^(\d{4})[\/.-](\d{1,2})$/.exec(query);
  if (ymMatch) {
    const qYear = ymMatch[1];
    const qMonth = ymMatch[2].padStart(2, '0');
    return qYear === y && qMonth === m;
  }

  // MM/YYYY or MM-YYYY
  const myMatch = /^(\d{1,2})[\/.-](\d{4})$/.exec(query);
  if (myMatch) {
    const qMonth = myMatch[1].padStart(2, '0');
    const qYear = myMatch[2];
    return qYear === y && qMonth === m;
  }

  // DD/MM or DD-MM
  const dmMatch = /^(\d{1,2})[\/.-](\d{1,2})$/.exec(query);
  if (dmMatch) {
    const qDay = dmMatch[1].padStart(2, '0');
    const qMonth = dmMatch[2].padStart(2, '0');
    return qMonth === m && qDay === d;
  }

  // Textual French date (e.g. "29 sep 2013", "septembre 2013")
  if (/[a-zà-ÿ]/i.test(query)) {
    const shortFormatted = formatFrenchDate(airDate).toLowerCase();
    const fullMonth = FULL_FRENCH_MONTHS[Number(m) - 1] || '';
    const fullFormatted = `${Number(d)} ${fullMonth} ${y}`;
    return shortFormatted.includes(query) || fullFormatted.includes(query);
  }

  return false;
}

export function formatDisplaySecondaryTitle(
  primaryTitle: string,
  secondaryTitle?: string,
  primaryLanguage?: TitleLanguage,
  secondaryLanguage?: TitleLanguage
): string | null {
  const cleanSec = (secondaryTitle || '').trim();
  if (!cleanSec) return null;
  if (
    primaryLanguage &&
    secondaryLanguage &&
    primaryLanguage.split(/[-_]/)[0].toLowerCase() ===
      secondaryLanguage.split(/[-_]/)[0].toLowerCase()
  ) {
    return null;
  }
  if (cleanSec.toLowerCase() === primaryTitle.trim().toLowerCase()) return null;
  return cleanSec;
}

function foldChar(ch: string): string {
  if (ch === 'œ' || ch === 'Œ') return 'oe';
  if (ch === 'æ' || ch === 'Æ') return 'ae';
  if (ch === '’' || ch === '‘' || ch === 'ʼ') return "'";
  if (ch === '–' || ch === '—') return '-';
  return ch
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function foldSearchText(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    out += foldChar(text[i]);
  }
  return out;
}

export function textMatchesSearch(text: string | null | undefined, rawQuery: string): boolean {
  if (!text) return false;
  const query = foldSearchText(rawQuery.trim());
  if (!query) return false;
  return foldSearchText(text).includes(query);
}

export function episodeMatchesQuery(ep: ClassifiedEpisode, rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;
  const query = foldSearchText(trimmed);

  const compactCode = `s${ep.s}e${ep.e}`;
  const paddedCode = ep.code.toLowerCase();
  const matchable = foldSearchText(
    `${paddedCode} ${compactCode} ${ep.title} ${ep.secondaryTitle || ''} ${ep.overview}`
  );

  if (matchable.includes(query)) return true;

  if (/^s?\d+e\d+/i.test(query)) {
    const normalizedQuery = query.replace(/\s+/g, '').replace(/^s?0*(\d+)e0*(\d+)/i, 's$1e$2');
    if (compactCode.includes(normalizedQuery) || paddedCode.includes(query.replace(/\s+/g, ''))) {
      return true;
    }
  }

  return episodeMatchesDate(ep.air, trimmed);
}

export function filterEpisodes(
  episodes: ClassifiedEpisode[],
  options: EpisodeFilterOptions
): {
  seasonScopedCount: number;
  filtered: ClassifiedEpisode[];
  groupedBySeason: Array<{ season: number; episodes: ClassifiedEpisode[] }>;
} {
  const seasonScoped =
    options.season === 'all'
      ? episodes
      : episodes.filter(ep => String(ep.s) === String(options.season));

  const filtered = seasonScoped.filter(ep => {
    if (options.onlyFinales && !ep.isFinalEpisode) return false;
    return episodeMatchesQuery(ep, options.query);
  });

  const groupMap = new Map<number, ClassifiedEpisode[]>();
  for (const ep of filtered) {
    const list = groupMap.get(ep.s);
    if (list) {
      list.push(ep);
    } else {
      groupMap.set(ep.s, [ep]);
    }
  }

  const groupedBySeason = Array.from(groupMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([season, eps]) => ({ season, episodes: eps }));

  return {
    seasonScopedCount: seasonScoped.length,
    filtered,
    groupedBySeason,
  };
}

export function splitHighlightSegments(
  text: string,
  rawQuery: string
): Array<{ text: string; match: boolean }> {
  const query = foldSearchText(rawQuery.trim());
  if (!query || !text) return [{ text, match: false }];

  // Build folded string alongside original character start/end offsets
  let folded = '';
  const origStartForFolded: number[] = [];
  const origEndForFolded: number[] = [];

  for (let i = 0; i < text.length; i += 1) {
    const f = foldChar(text[i]);
    for (let j = 0; j < f.length; j += 1) {
      folded += f[j];
      origStartForFolded.push(i);
      origEndForFolded.push(i + 1);
    }
  }

  const segments: Array<{ text: string; match: boolean }> = [];
  let origCursor = 0;
  let searchPos = 0;

  while (searchPos <= folded.length - query.length) {
    const matchIdx = folded.indexOf(query, searchPos);
    if (matchIdx === -1) break;

    const matchOrigStart = origStartForFolded[matchIdx];
    const matchOrigEnd = origEndForFolded[matchIdx + query.length - 1];

    if (matchOrigStart > origCursor) {
      segments.push({ text: text.slice(origCursor, matchOrigStart), match: false });
    }
    if (matchOrigEnd > matchOrigStart) {
      segments.push({ text: text.slice(matchOrigStart, matchOrigEnd), match: true });
    }
    origCursor = matchOrigEnd;
    searchPos = matchIdx + query.length;
  }

  if (origCursor < text.length) {
    segments.push({ text: text.slice(origCursor), match: false });
  }

  return segments.length > 0 ? segments : [{ text, match: false }];
}

export function formatFrenchDate(dateStr: string): string {
  if (!dateStr) return 'Date inconnue';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [y, m, day] = parts;
  const months = [
    'jan',
    'fév',
    'mar',
    'avr',
    'mai',
    'juin',
    'juil',
    'août',
    'sep',
    'oct',
    'nov',
    'déc',
  ];
  const monthIdx = Number(m) - 1;
  const dayNum = Number(day);
  if (!Number.isFinite(monthIdx) || monthIdx < 0 || monthIdx > 11 || !Number.isFinite(dayNum)) {
    return dateStr;
  }
  return `${dayNum} ${months[monthIdx]} ${y}`;
}

export function normalizeGenres(show?: Pick<TmdbShowSummary, 'genres' | 'genre_ids'> | null): string[] {
  if (!show) return [];
  if (Array.isArray(show.genres) && show.genres.length) {
    return show.genres
      .map(g => (typeof g === 'string' ? g.trim() : (g?.name || '').trim()))
      .filter(Boolean);
  }
  if (Array.isArray(show.genre_ids) && show.genre_ids.length) {
    return show.genre_ids.map(id => GENRE_MAP[id]).filter(Boolean);
  }
  return [];
}

export function buildExclusiveGenreSections(
  shows: RecentShowEntry[],
  pinnedShowIds: number[],
  pinnedGenres: string[]
): GenreSection[] {
  const pinnedShowIdsSet = new Set(pinnedShowIds);
  const allGenreNames = new Set<string>();

  shows.forEach(show => {
    const genres = show.genres && show.genres.length ? show.genres : ['Autres'];
    genres.forEach(g => allGenreNames.add(g));
  });

  const sortedGenres = Array.from(allGenreNames).sort((a, b) => {
    if (a === 'Autres') return 1;
    if (b === 'Autres') return -1;

    const pinA = pinnedGenres.indexOf(a);
    const pinB = pinnedGenres.indexOf(b);

    if (pinA !== -1 && pinB !== -1) return pinA - pinB;
    if (pinA !== -1) return -1;
    if (pinB !== -1) return 1;

    return a.localeCompare(b, 'fr');
  });

  const pinnedGenreNames = new Set(
    sortedGenres.filter(g => g !== 'Autres' && pinnedGenres.includes(g))
  );
  const claimedByPinnedGenreIds = new Set<number>();
  const sections: GenreSection[] = [];

  sortedGenres.forEach(genre => {
    const isPinnedGenre = genre !== 'Autres' && pinnedGenreNames.has(genre);
    const matchingShows = shows.filter(show => {
      if (pinnedShowIdsSet.has(show.id)) return false;
      const showGenres = show.genres && show.genres.length ? show.genres : ['Autres'];
      if (!showGenres.includes(genre)) return false;
      if (isPinnedGenre) return true;
      return !claimedByPinnedGenreIds.has(show.id);
    });

    if (isPinnedGenre) {
      matchingShows.forEach(s => claimedByPinnedGenreIds.add(s.id));
    }

    if (matchingShows.length > 0) {
      sections.push({
        genre,
        shows: matchingShows,
        isPinnedGenre,
      });
    }
  });

  return sections;
}
