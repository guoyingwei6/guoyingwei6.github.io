import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Cite } from '@citation-js/core';
import '@citation-js/plugin-bibtex';

export const THEME_PALETTE = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#e11d48', '#4f46e5'];

const MAX_THEMES = 6;
const MATCH_THRESHOLD = 0.055;
const ALSO_ABS_THRESHOLD = 0.12;
const ALSO_REL_RATIO = 0.75;
const OPENALEX_DELAY_MS = 150;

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

const SPECIES_WORDS = new Set([
  'cattle',
  'bovine',
  'indicine',
  'taurine',
  'sheep',
  'ovine',
  'ovis',
  'goat',
  'caprine',
  'chicken',
  'avian',
  'poultry',
  'pig',
  'porcine',
  'swine',
  'horse',
  'equine',
  'livestock',
  'animal',
  'animals',
  'domestic',
  'wild',
  'indigenous',
  'chinese',
  'breed',
  'breeds',
  'tibetan',
]);

const CLAUSE_BOUNDARY_RE =
  /[:?;,]|\b(?:of|in|for|by|with|from|across|using|via|through|under|between|into|on|at|toward|towards|provides|provide|reveals|reveal|identifies|identify|enables|enable|accelerates|accelerate|deciphering|developing|design|characterization|insights|insight|origin)\b/gi;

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

function stemWord(raw) {
  let w = String(raw ?? '').toLowerCase();
  if (w.length < 4) return w;

  if (w.includes('-')) {
    const parts = w.split('-');
    if (parts.length > 1) {
      parts[parts.length - 1] = stemWord(parts[parts.length - 1]);
      return parts.join('-');
    }
  }

  // Step 1: Plurals
  if (w.endsWith('ies') && w.length > 4) {
    w = `${w.slice(0, -3)}y`;
  } else if (/(ches|shes|xes|zes|sses)$/.test(w) && w.length > 5) {
    w = w.slice(0, -2);
  } else if (w.endsWith('s') && !/(ss|us|is|os)$/.test(w) && w.length > 3) {
    w = w.slice(0, -1);
  }

  // Step 2: Derivational / inflectional academic suffixes
  const rules = [
    ['ational', 'at'],
    ['ization', 'iz'],
    ['ation', ''],
    ['ssion', 'ss'],
    ['tion', 't'],
    ['sion', 's'],
    ['ment', ''],
    ['ness', ''],
    ['ical', ''],
    ['ity', ''],
    ['ous', ''],
    ['ive', ''],
    ['ing', ''],
    ['ed', ''],
  ];

  for (const [suffix, replacement] of rules) {
    if (w.endsWith(suffix)) {
      const stem = w.slice(0, -suffix.length) + replacement;
      if (stem.length >= 3) {
        w = stem;
        break;
      }
    }
  }

  // Step 3: Secondary normalization (e.g., genomic/transcriptomic/domestic -> genom/transcriptom/domest)
  if (w.endsWith('ic') && w.length >= 6) {
    w = w.slice(0, -2);
  } else if (w.endsWith('al') && w.length >= 6) {
    w = w.slice(0, -2);
  }

  // Step 4: Trailing silent e / consonant-y (assembly -> assembl, genome -> genom)
  if (w.endsWith('y') && w.length >= 6 && !/[aeiou]y$/.test(w)) {
    w = w.slice(0, -1);
  } else if (w.endsWith('e') && w.length >= 5) {
    w = w.slice(0, -1);
  }

  return w;
}

function tokenize(text) {
  const matches = String(text ?? '')
    .toLowerCase()
    .match(TOKEN_RE);
  if (!matches) return [];
  return matches.filter((w) => !STOPWORDS.has(w) && w.length >= 2).map(stemWord);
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
  const cleanClauseTokens = (segment, dropSpecies) =>
    segment
      .split(/\s+/)
      .map((t) => t.replace(/^[^a-zA-Z0-9-]+|[^a-zA-Z0-9-]+$/g, ''))
      .filter((tok) => {
        if (!tok) return false;
        const lower = tok.toLowerCase();
        if (lower.length < 2) return false;
        if (STOPWORDS.has(lower) || TITLE_FILLER.has(lower)) return false;
        if (dropSpecies && SPECIES_WORDS.has(lower)) return false;
        return true;
      });

  const clauses = String(title ?? '')
    .split(CLAUSE_BOUNDARY_RE)
    .map((s) => s.trim())
    .filter(Boolean);

  // Prefer the first rich non-species technical clause (2–4 content words)
  let chosen = [];
  for (const clause of clauses) {
    const tokens = cleanClauseTokens(clause, true);
    if (tokens.length >= 2) {
      chosen = tokens.slice(0, 4);
      break;
    }
  }
  if (chosen.length === 0) {
    const fallbackNoSpecies = cleanClauseTokens(String(title ?? ''), true);
    if (fallbackNoSpecies.length >= 2) {
      chosen = fallbackNoSpecies.slice(0, 3);
    }
  }
  if (chosen.length === 0) {
    const withSpecies = cleanClauseTokens(String(title ?? ''), false);
    chosen = withSpecies.slice(0, 3);
  }
  if (chosen.length === 0) {
    chosen = ['Research', 'Topic'];
  }

  let words = chosen.map((w, idx) => formatTokenWord(w, idx)).filter(Boolean);
  let name = words.join(' ');
  // Trim leading modifiers while preserving the final head noun (up to 3 words / 38 chars)
  while (words.length > 3 || (name.length > 38 && words.length > 2)) {
    words = words.slice(1);
    name = words.join(' ');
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

      const maxSimByTheme = new Map(themes.map((t) => [t.id, 0]));
      const sumSimByTheme = new Map(themes.map((t) => [t.id, 0]));
      const countByTheme = new Map(themes.map((t) => [t.id, 0]));
      for (let i = 0; i < existingKeys.length; i += 1) {
        const sim = cosineSim(targetVec, vecs[i]);
        const tid = paperMeta[i];
        sumSimByTheme.set(tid, (sumSimByTheme.get(tid) ?? 0) + sim);
        countByTheme.set(tid, (countByTheme.get(tid) ?? 0) + 1);
        if (sim > (maxSimByTheme.get(tid) ?? 0)) {
          maxSimByTheme.set(tid, sim);
        }
      }
      const themeScoreByTheme = new Map();
      for (let i = 0; i < themes.length; i += 1) {
        const tid = themes[i].id;
        const maxMemberSim = maxSimByTheme.get(tid) ?? 0;
        const cnt = countByTheme.get(tid) ?? 0;
        const avgMemberSim = cnt > 0 ? (sumSimByTheme.get(tid) ?? 0) / cnt : 0;
        const themeNameSim = cosineSim(targetVec, vecs[themeStart + i]);
        const score = Math.max(
          0.65 * maxMemberSim + 0.35 * avgMemberSim,
          0.85 * themeNameSim,
          maxMemberSim * 0.9,
        );
        themeScoreByTheme.set(tid, score);
      }

      const ranked = [...themeScoreByTheme.entries()].sort((a, b) => b[1] - a[1]);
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

const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRY_DELAY_MS = 15000;

function getRetryDelayMs(res, attempt, baseDelayMs) {
  const retryAfter = res?.headers?.get('retry-after')?.trim();
  if (retryAfter && /^\d+(?:\.\d+)?$/.test(retryAfter)) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
    }
  }
  return Math.min(baseDelayMs * 2 ** attempt, MAX_RETRY_DELAY_MS);
}

async function fetchOpenAlexAbstract(doi, userAgent, { maxRetries = 3, baseDelayMs = 800 } = {}) {
  const url = `https://api.openalex.org/works/https://doi.org/${doi}`;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let res;
    try {
      res = await fetch(url, {
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(20000),
      });
    } catch (err) {
      if (attempt >= maxRetries) throw err;
      await sleep(Math.min(baseDelayMs * 2 ** attempt, MAX_RETRY_DELAY_MS));
      continue;
    }

    if (RETRYABLE_HTTP_STATUSES.has(res.status) && attempt < maxRetries) {
      const delayMs = getRetryDelayMs(res, attempt, baseDelayMs);
      await res.body?.cancel?.().catch(() => {});
      await sleep(delayMs);
      continue;
    }

    if (res.status === 404) {
      return { checked: true, abstract: '' };
    }
    if (res.status === 200) {
      const data = await res.json();
      return { checked: true, abstract: reconstructAbstract(data?.abstract_inverted_index) };
    }
    throw new Error(`OpenAlex returned HTTP ${res.status} for ${doi}`);
  }
}

export async function syncResearchMapData({
  bibPath,
  mapJsonPath,
  userAgent,
  mailto,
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

  // Classify any unassigned papers locally (and normalize ordering/pruning)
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
