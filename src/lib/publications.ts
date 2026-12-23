import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Cite } from '@citation-js/core';
import '@citation-js/plugin-bibtex';
import { AUTHOR_ALIASES, SELECTED_KEYS } from '../data/publications.meta';

export interface Publication {
  key: string;
  title: string;
  authors: string[];
  venue: string;
  year: number;
  month: number;
  doi?: string;
  url?: string;
  volume?: string;
  pages?: string;
  rawBibtex: string;
}

export interface YearGroup {
  year: number;
  publications: Publication[];
}

interface CslAuthor {
  given?: string;
  family?: string;
  literal?: string;
  'dropping-particle'?: string;
  'non-dropping-particle'?: string;
}

interface CslEntry {
  id?: string;
  title?: string | string[];
  author?: CslAuthor[];
  'container-title'?: string | string[];
  issued?: { 'date-parts'?: Array<Array<number | string>> };
  DOI?: string;
  URL?: string;
  volume?: string | number;
  page?: string;
}

function splitRawBibtexEntries(bibContent: string): {
  entries: Array<{ key: string; raw: string }>;
  stringDefs: string[];
} {
  const entries: Array<{ key: string; raw: string }> = [];
  const stringDefs: string[] = [];
  const len = bibContent.length;
  let i = 0;

  while (i < len) {
    const atIndex = bibContent.indexOf('@', i);
    if (atIndex === -1) break;

    let cursor = atIndex + 1;
    while (cursor < len && /[a-zA-Z]/.test(bibContent[cursor])) {
      cursor += 1;
    }
    const entryType = bibContent.slice(atIndex + 1, cursor).toLowerCase();
    while (cursor < len && /\s/.test(bibContent[cursor])) {
      cursor += 1;
    }
    const openChar = bibContent[cursor];
    if (!entryType || (openChar !== '{' && openChar !== '(')) {
      i = atIndex + 1;
      continue;
    }
    const closeChar = openChar === '{' ? '}' : ')';

    const openIndex = cursor;
    let depth = 0;
    let inQuotes = false;

    while (cursor < len) {
      const ch = bibContent[cursor];
      if (ch === '\\') {
        cursor += 2;
        continue;
      }
      if (ch === '"' && depth === 1) {
        inQuotes = !inQuotes;
      } else if (!inQuotes) {
        if (ch === openChar) {
          depth += 1;
        } else if (ch === closeChar) {
          depth -= 1;
          if (depth === 0) {
            const raw = bibContent.slice(atIndex, cursor + 1).trim();
            if (entryType === 'string') {
              stringDefs.push(raw);
            } else if (entryType !== 'comment' && entryType !== 'preamble') {
              const commaIndex = bibContent.indexOf(',', openIndex + 1);
              const key =
                commaIndex !== -1 && commaIndex < cursor
                  ? bibContent.slice(openIndex + 1, commaIndex).trim()
                  : '';
              if (!key) {
                throw new Error(`BibTeX entry missing citation key near offset ${atIndex}`);
              }
              entries.push({ key, raw });
            }
            i = cursor + 1;
            break;
          }
        }
      }
      cursor += 1;
    }

    if (depth !== 0) {
      throw new Error(`Unbalanced delimiters in BibTeX entry starting at offset ${atIndex}`);
    }
  }

  return { entries, stringDefs };
}

function safeHttpUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function formatAuthor(author: CslAuthor): string {
  if (author.literal) {
    return decodeBasicEntities(author.literal.trim());
  }
  return [
    author.given,
    author['dropping-particle'],
    author['non-dropping-particle'],
    author.family,
  ]
    .filter((part): part is string => Boolean(part && part.trim()))
    .map((part) => decodeBasicEntities(part.trim()))
    .join(' ');
}

function firstString(value: string | string[] | undefined): string {
  if (!value) return '';
  const text = Array.isArray(value) ? value[0] ?? '' : value;
  return decodeBasicEntities(text.replace(/\s+/g, ' ').trim());
}

function parsePublications(): Publication[] {
  const bibPath = path.resolve(process.cwd(), 'src/data/publications.bib');
  const content = readFileSync(bibPath, 'utf-8');
  const { entries: rawEntries, stringDefs } = splitRawBibtexEntries(content);
  const stringPrefix = stringDefs.length > 0 ? `${stringDefs.join('\n')}\n` : '';

  const seenKeys = new Set<string>();
  const publications: Publication[] = [];

  for (const { key, raw } of rawEntries) {
    if (seenKeys.has(key)) {
      throw new Error(`Duplicate BibTeX citation key detected: "${key}"`);
    }
    seenKeys.add(key);

    const parsed = new Cite(`${stringPrefix}${raw}`).data as CslEntry[];
    if (parsed.length !== 1) {
      throw new Error(`Expected exactly 1 parsed entry for "${key}", got ${parsed.length}`);
    }
    const entry = parsed[0];
    const dateParts = entry.issued?.['date-parts']?.[0] ?? [];
    const year = Number(dateParts[0]);
    if (!Number.isInteger(year) || year <= 0) {
      throw new Error(`Invalid or missing year for BibTeX entry "${key}"`);
    }
    const month = Number(dateParts[1]) || 0;
    const title = firstString(entry.title);
    if (!title) {
      throw new Error(`Missing title for BibTeX entry "${key}"`);
    }
    const authors = (entry.author ?? []).map(formatAuthor).filter(Boolean);
    if (authors.length === 0) {
      throw new Error(`Missing authors for BibTeX entry "${key}"`);
    }
    const doi = entry.DOI?.trim() || undefined;
    const url = doi ? `https://doi.org/${doi}` : safeHttpUrl(entry.URL);

    publications.push({
      key,
      title,
      authors,
      venue: firstString(entry['container-title']),
      year,
      month,
      doi,
      url,
      volume: entry.volume !== undefined ? String(entry.volume).trim() : undefined,
      pages: entry.page?.trim() || undefined,
      rawBibtex: raw,
    });
  }

  for (const selectedKey of SELECTED_KEYS) {
    if (!seenKeys.has(selectedKey)) {
      throw new Error(`Selected publication key "${selectedKey}" not found in publications.bib`);
    }
  }

  return publications.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    if (b.month !== a.month) return b.month - a.month;
    return a.key.localeCompare(b.key);
  });
}

let cachedPublications: Publication[] | undefined;

export function getAllPublications(): Publication[] {
  if (!cachedPublications) {
    cachedPublications = parsePublications();
  }
  return cachedPublications;
}

export function getSelectedPublications(): Publication[] {
  const byKey = new Map(getAllPublications().map((pub) => [pub.key, pub]));
  return SELECTED_KEYS.map((key) => {
    const pub = byKey.get(key);
    if (!pub) {
      throw new Error(`Selected publication key "${key}" not found in publications.bib`);
    }
    return pub;
  });
}

export function isHighlightedAuthor(authorName: string): boolean {
  const normalized = authorName.trim().toLowerCase();
  return AUTHOR_ALIASES.some((alias) => alias.trim().toLowerCase() === normalized);
}

export function groupByYear(pubs: Publication[]): YearGroup[] {
  const groups = new Map<number, Publication[]>();
  for (const pub of pubs) {
    const list = groups.get(pub.year);
    if (list) {
      list.push(pub);
    } else {
      groups.set(pub.year, [pub]);
    }
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, publications]) => ({ year, publications }));
}
