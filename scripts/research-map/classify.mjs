import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Cite } from '@citation-js/core';
import '@citation-js/plugin-bibtex';

export const THEME_PALETTE = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#e11d48', '#4f46e5'];

const MAX_THEMES = 6;
const MATCH_THRESHOLD = 0.08;
const ALSO_ABS_THRESHOLD = 0.14;
const ALSO_REL_RATIO = 0.75;
const OPENALEX_DELAY_MS = 150;
const GITHUB_MODELS_ENDPOINT = 'https://models.github.ai/inference/chat/completions';

// English stopwords matching vendor_build.py (BSD-3-Clause scikit-learn list + academic terms)
const STOPWORDS = new Set(
  `a about above across after afterwards again against all almost alone along already also although
  always am among amongst amoungst amount an and another any anyhow anyone anything anyway anywhere
  are around as at back be became because become becomes becoming been before beforehand behind being
  below beside besides between beyond bill both bottom but by call can cannot cant co con could
  couldnt cry de describe detail do done down due during each eg eight either eleven else elsewhere
  empty enough etc even ever every everyone everything everywhere except few fifteen fifty fill find
  fire first five for former formerly forty found four from front full further get give go had has
  hasnt have he hence her here hereafter hereby herein hereupon hers herself him himself his how
  however hundred i ie if in inc indeed interest into is it its itself keep last latter latterly least
  less ltd made many may me meanwhile might mill mine more moreover most mostly move much must my
  myself name namely neither never nevertheless next nine no nobody none noone nor not nothing now
  nowhere of off often on once one only onto or other others otherwise our ours ourselves out over own
  part per perhaps please put rather re same see seem seemed seeming seems serious several she should
  show side since sincere six sixty so some somehow someone something sometime sometimes somewhere
  still such system take ten than that the their them themselves then thence there thereafter thereby
  therefore therein thereupon these they thick thin third this those though three through throughout
  thru thus to together too top toward towards twelve twenty two un under until up upon us very via
  was we well were what whatever when whence whenever where whereafter whereas whereby wherein
  whereupon wherever whether which while whither who whoever whole whom whose why will with within
  without would yet you your yours yourself yourselves
  paper papers study studies findings results using use used approach new propose article provide
  provides provided based research evidence insight insights novel reveal reveals revealed`.split(
    /\s+/,
  ),
);

const TITLE_FILLER = new Set([
  'deciphering',
  'developing',
  'design',
  'characterization',
  'identifying',
  'investigating',
  'exploring',
  'understanding',
  'unraveling',
  'evaluating',
  'analysis',
  'analyses',
  'comprehensive',
  'large',
  'scale',
  'high',
  'low',
  'resolution',
  'whole',
  'long',
  'short',
  'distinct',
  'role',
  'roles',
  'effect',
  'effects',
  'associated',
  'association',
  'characteristics',
  'phenomenon',
  'undetectable',
  'differences',
  'difference',
  'accelerate',
  'origin',
  'signatures',
  'data',
  'de',
  'novo',
  'toward',
  'towards',
  'multiple',
  'thousand',
  'thousands',
]);

const SPECIES_PATTERNS = [
  { tag: 'Cattle', regex: /\b(cattle|bovine|bos indicus|bos taurus)\b/i },
  { tag: 'Sheep & Goat', regex: /\b(sheep|ovis|mouflon|urial|argali|goat|capra|ovine|caprine)\b/i },
  { tag: 'Chicken', regex: /\b(chicken|gallus|avian|poultry)\b/i },
  { tag: 'Pig', regex: /\b(pig|porcine|sus scrofa|swine)\b/i },
  { tag: 'Horse', regex: /\b(horse|equine|equus)\b/i },
];

const KNOWN_ACRONYMS = new Set([
  'SNP',
  'SNPS',
  'GWAS',
  'QTL',
  'RNA',
  'DNA',
  'WGS',
  'GBC',
  'ASE',
  'SV',
  'CNV',
  'LD',
  'ATAC',
  'CHIP',
  'MRNA',
  'NCRNA',
  'LNCRNA',
  'EQTL',
  'SQTL',
  'PCR',
  'NGS',
  'HIFI',
  'ONT',
  'GBS',
  'CRISPR',
]);

const TOKEN_RE = /\b[^\W\d_](?:[^\W\d_]|-)+\b/gu;

function decodeBasicEntities(value) {
  return String(value ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function firstString(value) {
  if (!value) return '';
  const text = Array.isArray(value) ? value[0] ?? '' : value;
  return decodeBasicEntities(String(text).replace(/\s+/g, ' ').trim());
}

function safeHttpUrl(value) {
  if (!value) return undefined;
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

function normalizeDoi(value) {
  if (!value) return undefined;
  const cleaned = String(value)
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
  return cleaned || undefined;
}

function formatAuthor(author) {
  if (author?.literal) {
    return decodeBasicEntities(String(author.literal).trim());
  }
  return [
    author?.given,
    author?.['dropping-particle'],
    author?.['non-dropping-particle'],
    author?.family,
  ]
    .filter((part) => Boolean(part && String(part).trim()))
    .map((part) => decodeBasicEntities(String(part).trim()))
    .join(' ');
}

function splitRawBibtexEntries(bibContent) {
  const entries = [];
  const stringDefs = [];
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

export function parseBibFile(bibContent) {
  if (!bibContent || !String(bibContent).trim()) {
    return [];
  }
  const { entries: rawEntries, stringDefs } = splitRawBibtexEntries(String(bibContent));
  const stringPrefix = stringDefs.length > 0 ? `${stringDefs.join('\n')}\n` : '';
  const seenKeys = new Set();
  const papers = [];

  for (const { key, raw } of rawEntries) {
    if (seenKeys.has(key)) {
      throw new Error(`Duplicate BibTeX citation key detected: "${key}"`);
    }
    seenKeys.add(key);

    const parsed = new Cite(`${stringPrefix}${raw}`).data;
    if (!Array.isArray(parsed) || parsed.length !== 1) {
      throw new Error(`Expected exactly 1 parsed entry for "${key}", got ${parsed?.length ?? 0}`);
    }
    const entry = parsed[0];
    const dateParts = entry.issued?.['date-parts']?.[0] ?? [];
    const parsedYear = Number(dateParts[0]);
    const year = Number.isInteger(parsedYear) && parsedYear > 0 ? parsedYear : 0;
    const title = firstString(entry.title);
    if (!title) {
      throw new Error(`Missing title for BibTeX entry "${key}"`);
    }
    const authors = (entry.author ?? []).map(formatAuthor).filter(Boolean);
    const venue = firstString(entry['container-title']);
    const doi = normalizeDoi(entry.DOI);
    const url = doi ? `https://doi.org/${doi}` : safeHttpUrl(entry.URL);

    const item = { key, title, authors, venue, year };
    if (doi) item.doi = doi;
    if (url) item.url = url;
    papers.push(item);
  }

  return papers;
}

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function tokenize(text) {
  const matches = String(text ?? '')
    .toLowerCase()
    .match(TOKEN_RE);
  if (!matches) return [];
  return matches.filter((w) => !STOPWORDS.has(w) && w.length >= 2);
}

function buildTfidfVectors(docs) {
  const docCounts = docs.map((doc) => {
    const words = tokenize(doc);
    const counts = new Map();
    for (const w of words) {
      counts.set(w, (counts.get(w) || 0) + 1);
    }
    for (let i = 0; i < words.length - 1; i += 1) {
      const bi = `${words[i]} ${words[i + 1]}`;
      counts.set(bi, (counts.get(bi) || 0) + 1);
    }
    return counts;
  });

  const n = docs.length;
  const df = new Map();
  for (const counts of docCounts) {
    for (const term of counts.keys()) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  return docCounts.map((counts) => {
    const vec = new Map();
    let normSq = 0;
    for (const [term, count] of counts.entries()) {
      const idf = Math.log((1 + n) / (1 + (df.get(term) || 1))) + 1;
      const weight = (1 + Math.log(count)) * idf;
      vec.set(term, weight);
      normSq += weight * weight;
    }
    const norm = Math.sqrt(normSq) || 1;
    for (const [term, weight] of vec.entries()) {
      vec.set(term, weight / norm);
    }
    return vec;
  });
}

function cosineSim(a, b) {
  if (!a || !b || a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [term, w] of small.entries()) {
    const lw = large.get(term);
    if (lw !== undefined) dot += w * lw;
  }
  return dot;
}

function formatTokenWord(rawWord, index) {
  const clean = rawWord.replace(/^[^a-zA-Z0-9-]+|[^a-zA-Z0-9-]+$/g, '');
  if (!clean) return '';
  const upper = clean.toUpperCase();
  if (KNOWN_ACRONYMS.has(upper) || (/^[A-Z]{2,6}$/.test(clean) && clean !== 'OF')) {
    return upper;
  }
  if (clean.includes('-')) {
    return clean
      .split('-')
      .map((part) => {
        const pu = part.toUpperCase();
        if (KNOWN_ACRONYMS.has(pu)) return pu;
        return part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : '';
      })
      .join('-');
  }
  if (index === 0) {
    return clean[0].toUpperCase() + clean.slice(1);
  }
  return clean[0].toUpperCase() + clean.slice(1).toLowerCase();
}

function extractThemeName(title, existingIds) {
  const rawTokens = String(title ?? '')
    .split(/\s+/)
    .map((t) => t.replace(/^[^a-zA-Z0-9-]+|[^a-zA-Z0-9-]+$/g, ''))
    .filter(Boolean);

  const candidates = [];
  for (const tok of rawTokens) {
    const lower = tok.toLowerCase();
    if (lower.length < 2) continue;
    if (STOPWORDS.has(lower) || TITLE_FILLER.has(lower)) continue;
    candidates.push(tok);
  }

  let chosen = candidates.slice(0, 3);
  if (chosen.length === 0) {
    chosen = rawTokens.filter((tok) => !STOPWORDS.has(tok.toLowerCase())).slice(0, 3);
  }
  if (chosen.length === 0) {
    chosen = ['Research', 'Topic'];
  }

  // Prefer 2-word theme name if the 3rd word looks long/redundant
  const words = chosen.map((w, idx) => formatTokenWord(w, idx)).filter(Boolean);
  let name = words.slice(0, 3).join(' ');
  if (name.length > 34 && words.length > 2) {
    name = words.slice(0, 2).join(' ');
  }

  const baseId = slugify(name) || `theme-${existingIds.size + 1}`;
  let id = baseId;
  let suffix = 2;
  while (existingIds.has(id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  return { id, name };
}

function generateLabel(title) {
  const rawTokens = String(title ?? '')
    .split(/[:?]/)[0]
    .split(/\s+/)
    .map((t) => t.replace(/^[^a-zA-Z0-9/-]+|[^a-zA-Z0-9/-]+$/g, ''))
    .filter(Boolean);

  const meaningful = [];
  for (const tok of rawTokens) {
    const lower = tok.toLowerCase();
    if (STOPWORDS.has(lower) || TITLE_FILLER.has(lower)) continue;
    if (/^\d+$/.test(tok) && meaningful.length === 0) continue;
    meaningful.push(tok);
    if (meaningful.length === 3) break;
  }

  const picked = meaningful.length > 0 ? meaningful : rawTokens.slice(0, 3);
  if (picked.length === 0) return 'Untitled';

  const formatted = picked.map((tok, idx) => {
    const upper = tok.toUpperCase();
    if (KNOWN_ACRONYMS.has(upper) || /^[A-Z]{2,6}$/.test(tok)) return upper;
    if (idx === 0) return tok[0].toUpperCase() + tok.slice(1);
    return tok.toLowerCase();
  });

  let label = formatted.join(' ');
  if (label.length > 26 && formatted.length > 2) {
    label = formatted.slice(0, 2).join(' ');
  }
  return label;
}

function inferWhere(title, abstract) {
  const text = `${title ?? ''} ${abstract ?? ''}`;
  const tags = [];
  for (const { tag, regex } of SPECIES_PATTERNS) {
    if (regex.test(text)) {
      tags.push(tag);
    }
  }
  return tags;
}

function pickNextColor(themes) {
  const used = new Set(themes.map((t) => String(t.color || '').toLowerCase()));
  for (const color of THEME_PALETTE) {
    if (!used.has(color.toLowerCase())) return color;
  }
  return THEME_PALETTE[themes.length % THEME_PALETTE.length];
}

function normalizeAlso(also, primaryTheme, validThemeIds) {
  if (!Array.isArray(also)) return [];
  const seen = new Set();
  const out = [];
  for (const rawId of also) {
    const id = String(rawId || '').trim();
    if (!id || id === primaryTheme || !validThemeIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function normalizeThemesList(rawThemes) {
  if (!Array.isArray(rawThemes)) return [];
  const seen = new Set();
  const themes = [];
  for (const item of rawThemes) {
    if (!item || typeof item !== 'object') continue;
    const name = String(item.name || '').trim();
    const id = slugify(item.id || name);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const color =
      typeof item.color === 'string' && /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$/.test(item.color.trim())
        ? item.color.trim()
        : pickNextColor(themes);
    const themeObj = { id, name, color };
    if (typeof item.locked === 'boolean') {
      themeObj.locked = item.locked;
    }
    themes.push(themeObj);
  }
  return themes;
}

function paperText(title, abstract) {
  const cleanTitle = String(title ?? '').trim();
  const cleanAbstract = String(abstract ?? '').trim();
  return `${cleanTitle}. ${cleanTitle}. ${cleanAbstract}`.trim();
}

export function reconcileInMemory(bibPapers, mapData) {
  const safeBib = Array.isArray(bibPapers) ? bibPapers : [];
  const rawThemes = mapData?.themes ?? [];
  const rawPapers = mapData?.papers && typeof mapData.papers === 'object' ? mapData.papers : {};

  const themes = normalizeThemesList(rawThemes);
  const themeIds = new Set(themes.map((t) => t.id));
  const bibByKey = new Map(safeBib.map((p) => [p.key, p]));

  const papers = {};
  const unassigned = [];

  for (const bibPaper of safeBib) {
    const existing = rawPapers[bibPaper.key];
    if (existing && typeof existing === 'object' && themeIds.has(existing.theme)) {
      const entry = {
        theme: existing.theme,
        label:
          typeof existing.label === 'string' && existing.label.trim()
            ? existing.label.trim()
            : generateLabel(bibPaper.title),
        where: Array.isArray(existing.where)
          ? [...new Set(existing.where.map((w) => String(w).trim()).filter(Boolean))]
          : inferWhere(bibPaper.title, existing.abstract),
      };
      const also = normalizeAlso(existing.also, existing.theme, themeIds);
      if (also.length > 0) entry.also = also;
      if (typeof existing.abstract === 'string') entry.abstract = existing.abstract;
      if (typeof existing.abstractChecked === 'boolean') {
        entry.abstractChecked = existing.abstractChecked;
      }
      if (typeof existing.locked === 'boolean') entry.locked = existing.locked;
      papers[bibPaper.key] = entry;
    } else {
      unassigned.push({ bibPaper, existing: existing && typeof existing === 'object' ? existing : null });
    }
  }

  // Classify unassigned papers sequentially so newly created themes can attract sibling papers
  for (const { bibPaper, existing } of unassigned) {
    const abstract = typeof existing?.abstract === 'string' ? existing.abstract : '';
    const existingKeys = Object.keys(papers);
    const hasClassifiedPapers = existingKeys.length > 0;

    let assignedTheme = '';
    let also = [];

    if (hasClassifiedPapers && themes.length > 0) {
      const docs = [];
      const paperMeta = [];
      for (const k of existingKeys) {
        const bp = bibByKey.get(k);
        docs.push(paperText(bp?.title || '', papers[k].abstract || ''));
        paperMeta.push(papers[k].theme);
      }
      const themeStart = docs.length;
      for (const t of themes) {
        docs.push(`${t.name}. ${t.name}`);
      }
      const targetIdx = docs.length;
      docs.push(paperText(bibPaper.title, abstract));

      const vecs = buildTfidfVectors(docs);
      const targetVec = vecs[targetIdx];

      const bestScoreByTheme = new Map(themes.map((t) => [t.id, 0]));
      for (let i = 0; i < existingKeys.length; i += 1) {
        const sim = cosineSim(targetVec, vecs[i]);
        const tid = paperMeta[i];
        if (sim > (bestScoreByTheme.get(tid) ?? 0)) {
          bestScoreByTheme.set(tid, sim);
        }
      }
      for (let i = 0; i < themes.length; i += 1) {
        const sim = cosineSim(targetVec, vecs[themeStart + i]);
        const tid = themes[i].id;
        if (sim > (bestScoreByTheme.get(tid) ?? 0)) {
          bestScoreByTheme.set(tid, sim);
        }
      }

      const ranked = [...bestScoreByTheme.entries()].sort((a, b) => b[1] - a[1]);
      const [bestId, bestScore] = ranked[0] || ['', 0];

      if (bestScore >= MATCH_THRESHOLD) {
        assignedTheme = bestId;
        if (ranked.length > 1) {
          const [secondId, secondScore] = ranked[1];
          if (secondScore >= ALSO_ABS_THRESHOLD && secondScore >= ALSO_REL_RATIO * bestScore) {
            also = [secondId];
          }
        }
      } else if (themes.length >= MAX_THEMES) {
        assignedTheme = bestId || themes[0].id;
      }
    }

    if (!assignedTheme) {
      if (themes.length < MAX_THEMES) {
        const { id, name } = extractThemeName(bibPaper.title, themeIds);
        const color = pickNextColor(themes);
        themes.push({ id, name, color, locked: false });
        themeIds.add(id);
        assignedTheme = id;
      } else {
        assignedTheme = themes[0].id;
      }
    }

    const entry = {
      theme: assignedTheme,
      label:
        typeof existing?.label === 'string' && existing.label.trim()
          ? existing.label.trim()
          : generateLabel(bibPaper.title),
      where: Array.isArray(existing?.where)
        ? [...new Set(existing.where.map((w) => String(w).trim()).filter(Boolean))]
        : inferWhere(bibPaper.title, abstract),
    };
    const cleanedAlso = normalizeAlso(also, assignedTheme, themeIds);
    if (cleanedAlso.length > 0) entry.also = cleanedAlso;
    if (typeof existing?.abstract === 'string') entry.abstract = existing.abstract;
    if (typeof existing?.abstractChecked === 'boolean') {
      entry.abstractChecked = existing.abstractChecked;
    }
    if (typeof existing?.locked === 'boolean') entry.locked = existing.locked;
    else entry.locked = false;

    papers[bibPaper.key] = entry;
  }

  // Prune empty unlocked themes (keep any theme that is locked or has >= 1 primary paper)
  const usedPrimary = new Set(Object.values(papers).map((p) => p.theme));
  const finalThemes = themes.filter((t) => t.locked === true || usedPrimary.has(t.id));
  const finalThemeIds = new Set(finalThemes.map((t) => t.id));

  // Normalize paper order to match bibPapers and sanitize `also` against finalThemeIds
  const finalPapers = {};
  for (const bibPaper of safeBib) {
    const p = papers[bibPaper.key];
    if (!p) continue;
    const cleaned = {
      theme: p.theme,
      label: p.label,
      where: p.where,
    };
    const cleanedAlso = normalizeAlso(p.also, p.theme, finalThemeIds);
    if (cleanedAlso.length > 0) cleaned.also = cleanedAlso;
    if (typeof p.abstract === 'string') cleaned.abstract = p.abstract;
    if (typeof p.abstractChecked === 'boolean') cleaned.abstractChecked = p.abstractChecked;
    if (typeof p.locked === 'boolean') cleaned.locked = p.locked;
    finalPapers[bibPaper.key] = cleaned;
  }

  return {
    version: 1,
    themes: finalThemes,
    papers: finalPapers,
  };
}

function reconstructAbstract(invertedIndex) {
  if (!invertedIndex || typeof invertedIndex !== 'object' || Array.isArray(invertedIndex)) {
    return '';
  }
  const byPos = new Map();
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (Number.isInteger(pos) && pos >= 0) {
        byPos.set(pos, String(word));
      }
    }
  }
  if (byPos.size === 0) return '';
  const ordered = [...byPos.keys()].sort((a, b) => a - b);
  return ordered
    .map((pos) => byPos.get(pos))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOpenAlexAbstract(doi, userAgent) {
  const url = `https://api.openalex.org/works/https://doi.org/${doi}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': userAgent,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 404) {
    return { checked: true, abstract: '' };
  }
  if (res.status === 200) {
    const data = await res.json();
    return { checked: true, abstract: reconstructAbstract(data?.abstract_inverted_index) };
  }
  throw new Error(`OpenAlex returned HTTP ${res.status} for ${doi}`);
}

function buildLlmPrompt(themes, assignedSummary, unassignedPayload) {
  const system = [
    'You classify scholarly publications into a researcher\'s topic map.',
    'Respond with a single valid JSON object matching this schema:',
    '{',
    '  "newThemes": [{ "id": "kebab-case-id", "name": "Short Scholarly Name", "color": "#hex" }],',
    '  "assignments": {',
    '    "<bibKey>": { "theme": "<theme-id>", "also": ["<optional-secondary-theme-id>"], "label": "2-3 word label", "where": ["Cattle"] }',
    '  }',
    '}',
    'Rules:',
    '- Preserve all existing themes (do not rename, delete, or recolor them).',
    `- You may create newThemes only when an unassigned paper clearly represents a distinct research area, and total themes (existing + newThemes) must not exceed ${MAX_THEMES}.`,
    `- Pick colors for newThemes from unused entries in: ${THEME_PALETTE.join(', ')}.`,
    '- Every unassigned bibKey must appear in assignments with a valid primary theme ID.',
    '- Include a secondary theme ID in "also" only if the paper strongly spans both themes.',
    '- "label" must be concise (2-3 words, <= 26 chars).',
    '- "where" must contain only clearly studied species tags from ["Cattle", "Sheep & Goat", "Chicken", "Pig", "Horse"], or [] if none apply.',
  ].join('\n');

  const user = JSON.stringify(
    {
      existingThemes: themes.map((t) => ({ id: t.id, name: t.name, color: t.color, locked: Boolean(t.locked) })),
      existingPapers: assignedSummary,
      unassignedPapers: unassignedPayload,
    },
    null,
    2,
  );

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

async function classifyWithGitHubModels({
  githubToken,
  model,
  themes,
  assignedSummary,
  unassignedPapers,
  abstractByKey,
}) {
  const unassignedPayload = unassignedPapers.map((p) => ({
    key: p.key,
    title: p.title,
    venue: p.venue,
    year: p.year,
    abstract: (abstractByKey.get(p.key) || '').slice(0, 1200),
  }));

  const res = await fetch(GITHUB_MODELS_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${githubToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: buildLlmPrompt(themes, assignedSummary, unassignedPayload),
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub Models API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const body = await res.json();
  const content = body?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('GitHub Models API returned empty content');
  }
  const parsed = JSON.parse(content);
  if (!parsed || typeof parsed !== 'object' || !parsed.assignments || typeof parsed.assignments !== 'object') {
    throw new Error('GitHub Models API JSON missing assignments object');
  }
  return parsed;
}

export async function syncResearchMapData({
  bibPath,
  mapJsonPath,
  userAgent,
  mailto,
  model = 'openai/gpt-4.1-mini',
  githubToken = '',
  dryRun = false,
  fetchAbstracts = true,
}) {
  const bibContent = await readFile(bibPath, 'utf-8');
  const bibPapers = parseBibFile(bibContent);

  let rawMapData = { version: 1, themes: [], papers: {} };
  try {
    const existingText = await readFile(mapJsonPath, 'utf-8');
    const parsed = JSON.parse(existingText);
    if (parsed && typeof parsed === 'object') {
      rawMapData = parsed;
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }

  let changed = false;
  let classifiedCount = 0;

  const themes = normalizeThemesList(rawMapData.themes);
  const validThemeIds = new Set(themes.map((t) => t.id));
  const rawPapers =
    rawMapData.papers && typeof rawMapData.papers === 'object' ? rawMapData.papers : {};

  const bibKeys = new Set(bibPapers.map((p) => p.key));
  const workingPapers = {};

  for (const key of Object.keys(rawPapers)) {
    if (!bibKeys.has(key)) {
      changed = true;
    } else if (rawPapers[key] && typeof rawPapers[key] === 'object') {
      workingPapers[key] = structuredClone(rawPapers[key]);
    }
  }

  const ua =
    userAgent ||
    (mailto ? `research-map (mailto:${mailto})` : 'research-map');

  const abstractByKey = new Map();
  let fetchedAny = false;

  for (const bibPaper of bibPapers) {
    const existing = workingPapers[bibPaper.key];
    const currentAbstract = typeof existing?.abstract === 'string' ? existing.abstract : '';
    const alreadyChecked = existing?.abstractChecked === true;
    abstractByKey.set(bibPaper.key, currentAbstract);

    if (fetchAbstracts && bibPaper.doi && !currentAbstract && !alreadyChecked) {
      if (fetchedAny) {
        await sleep(OPENALEX_DELAY_MS);
      }
      fetchedAny = true;
      try {
        const result = await fetchOpenAlexAbstract(bibPaper.doi, ua);
        if (result.checked) {
          abstractByKey.set(bibPaper.key, result.abstract);
          if (existing) {
            existing.abstract = result.abstract;
            existing.abstractChecked = true;
          } else {
            workingPapers[bibPaper.key] = {
              abstract: result.abstract,
              abstractChecked: true,
            };
          }
          changed = true;
        }
      } catch (err) {
        console.warn(`[research-map] Warning: ${err.message}`);
      }
    }
  }

  const unassignedPapers = [];
  for (const bibPaper of bibPapers) {
    const existing = workingPapers[bibPaper.key];
    const hasValidTheme = Boolean(existing?.theme && validThemeIds.has(existing.theme));
    if (!hasValidTheme) {
      if (existing?.locked === true && existing?.theme && validThemeIds.has(existing.theme)) {
        continue;
      }
      unassignedPapers.push(bibPaper);
    }
  }

  if (unassignedPapers.length > 0 && githubToken) {
    try {
      const assignedSummary = bibPapers
        .filter((p) => workingPapers[p.key]?.theme && validThemeIds.has(workingPapers[p.key].theme))
        .map((p) => ({
          key: p.key,
          title: p.title,
          theme: workingPapers[p.key].theme,
        }));

      const llmResult = await classifyWithGitHubModels({
        githubToken,
        model,
        themes,
        assignedSummary,
        unassignedPapers,
        abstractByKey,
      });

      if (Array.isArray(llmResult.newThemes)) {
        for (const nt of llmResult.newThemes) {
          if (themes.length >= MAX_THEMES) break;
          if (!nt || typeof nt !== 'object') continue;
          const name = String(nt.name || '').trim();
          const id = slugify(nt.id || name);
          if (!id || !name || validThemeIds.has(id)) continue;
          const color =
            typeof nt.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(nt.color.trim())
              ? nt.color.trim()
              : pickNextColor(themes);
          themes.push({ id, name, color, locked: false });
          validThemeIds.add(id);
          changed = true;
        }
      }

      for (const bibPaper of unassignedPapers) {
        const assignment = llmResult.assignments[bibPaper.key];
        if (!assignment || typeof assignment !== 'object') continue;
        const themeId = slugify(assignment.theme || '');
        if (!validThemeIds.has(themeId)) continue;

        const existing = workingPapers[bibPaper.key] || {};
        const label =
          typeof assignment.label === 'string' && assignment.label.trim()
            ? assignment.label.trim().slice(0, 32)
            : generateLabel(bibPaper.title);
        const where = Array.isArray(assignment.where)
          ? [...new Set(assignment.where.map((w) => String(w).trim()).filter(Boolean))]
          : inferWhere(bibPaper.title, abstractByKey.get(bibPaper.key) || '');
        const also = normalizeAlso(assignment.also, themeId, validThemeIds);

        const nextEntry = {
          theme: themeId,
          ...(also.length > 0 ? { also } : {}),
          label,
          where,
          ...(typeof existing.abstract === 'string' ? { abstract: existing.abstract } : {}),
          ...(typeof existing.abstractChecked === 'boolean'
            ? { abstractChecked: existing.abstractChecked }
            : {}),
          locked: false,
        };
        workingPapers[bibPaper.key] = nextEntry;
        classifiedCount += 1;
        changed = true;
      }
    } catch (err) {
      console.warn(`[research-map] GitHub Models classification failed, falling back to TF-IDF: ${err.message}`);
    }
  }

  // Reconcile any remaining unassigned papers offline (and normalize ordering/pruning)
  const stillUnassignedCount = bibPapers.filter((p) => {
    const wp = workingPapers[p.key];
    return !wp?.theme || !validThemeIds.has(wp.theme);
  }).length;

  const finalMapData = reconcileInMemory(bibPapers, {
    version: 1,
    themes,
    papers: workingPapers,
  });

  if (stillUnassignedCount > 0) {
    classifiedCount += stillUnassignedCount;
    changed = true;
  }

  // Detect theme pruning or schema normalization changes compared to disk
  if (!changed) {
    const prevJson = JSON.stringify(rawMapData);
    const nextJson = JSON.stringify(finalMapData);
    if (prevJson !== nextJson && stillUnassignedCount > 0) {
      changed = true;
    }
  }

  if (changed && !dryRun) {
    await mkdir(path.dirname(mapJsonPath), { recursive: true });
    await writeFile(mapJsonPath, `${JSON.stringify(finalMapData, null, 2)}\n`, 'utf-8');
  }

  return { changed, classifiedCount, mapData: finalMapData };
}
