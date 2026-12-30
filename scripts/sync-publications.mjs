import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { siteConfig } from '../site.config.mjs';
import { syncResearchMapData } from './research-map/classify.mjs';

const syncConfig = siteConfig.publications?.sync ?? {};
const ORCID = String(syncConfig.orcid ?? '').trim();
const OPENALEX_AUTHOR_ID = String(syncConfig.openAlexAuthorId ?? '').trim();
const MAILTO = String(syncConfig.mailto ?? '').trim();
const PREPRINT_PREFIXES = Array.isArray(syncConfig.preprintPrefixes)
  ? syncConfig.preprintPrefixes
      .map((prefix) => String(prefix ?? '').trim().toLowerCase())
      .filter(Boolean)
  : [];

function getSiteHost() {
  for (const raw of [siteConfig.urls?.cloudflarePages, siteConfig.urls?.githubPages]) {
    const candidate = String(raw ?? '').trim();
    if (!candidate) continue;
    try {
      const { host } = new URL(candidate);
      if (host) return host;
    } catch {
      // Ignore invalid URL and try the next candidate.
    }
  }
  return 'publications-sync';
}

const SITE_HOST = getSiteHost();
const USER_AGENT = MAILTO ? `${SITE_HOST} (mailto:${MAILTO})` : SITE_HOST;
const BIB_PATH = path.resolve(process.cwd(), 'src/data/publications.bib');
const MAP_PATH = path.resolve(process.cwd(), 'src/data/research-map.json');
const DRY_RUN = process.argv.includes('--dry-run');

function normalizeDoi(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim()
    .toLowerCase();
}

function isPreprintDoi(doi) {
  return PREPRINT_PREFIXES.some((prefix) => doi.startsWith(prefix));
}

function parseExistingBib(content) {
  const keys = new Set();
  const dois = new Set();

  for (const match of content.matchAll(/@[a-zA-Z]+\s*[{(]\s*([^,\s]+)\s*,/g)) {
    keys.add(match[1].trim());
  }
  for (const match of content.matchAll(/\bdoi\s*=\s*[{"]([^}"]+)[}"]/gi)) {
    const doi = normalizeDoi(match[1]);
    if (doi) dois.add(doi);
  }
  return { keys, dois };
}

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRY_DELAY_MS = 15000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

async function fetchWithRetry(url, options = {}, { maxRetries = 3, baseDelayMs = 800 } = {}) {
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    let res;
    try {
      res = await fetch(url, {
        ...options,
        signal: options.signal ?? AbortSignal.timeout(20000),
      });
    } catch (err) {
      if (attempt >= maxRetries) throw err;
      await sleep(Math.min(baseDelayMs * 2 ** attempt, MAX_RETRY_DELAY_MS));
      continue;
    }

    if (RETRYABLE_STATUSES.has(res.status) && attempt < maxRetries) {
      const delayMs = getRetryDelayMs(res, attempt, baseDelayMs);
      await res.body?.cancel?.().catch(() => {});
      await sleep(delayMs);
      continue;
    }

    return res;
  }
}

async function fetchJson(url, headers = {}) {
  const res = await fetchWithRetry(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

async function fetchOpenAlexDois(filter) {
  const mailtoParam = MAILTO ? `&mailto=${encodeURIComponent(MAILTO)}` : '';
  const url = `https://api.openalex.org/works?filter=${encodeURIComponent(filter)}&per-page=200&select=doi,type,title,publication_year${mailtoParam}`;
  const data = await fetchJson(url);
  const dois = new Set();
  for (const work of data.results ?? []) {
    if (!['article', 'review'].includes(work.type)) continue;
    const doi = normalizeDoi(work.doi);
    if (!doi || isPreprintDoi(doi)) continue;
    dois.add(doi);
  }
  return dois;
}

async function fetchOrcidDois() {
  const url = `https://pub.orcid.org/v3.0/${ORCID}/works`;
  const data = await fetchJson(url);
  const dois = new Set();
  for (const group of data.group ?? []) {
    for (const summary of group['work-summary'] ?? []) {
      const workType = String(summary.type ?? '').toLowerCase();
      if (workType === 'preprint' || workType === 'data-set') continue;
      for (const ext of summary['external-ids']?.['external-id'] ?? []) {
        if (String(ext['external-id-type'] ?? '').toLowerCase() !== 'doi') continue;
        const doi = normalizeDoi(ext['external-id-value']);
        if (!doi || isPreprintDoi(doi)) continue;
        dois.add(doi);
      }
    }
  }
  return dois;
}

async function fetchCrossrefBibtex(doi) {
  const url = `https://api.crossref.org/works/${encodeURIComponent(doi)}/transform/application/x-bibtex`;
  const res = await fetchWithRetry(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/x-bibtex' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching BibTeX for DOI ${doi}`);
  }
  return (await res.text()).trim();
}

function makeUniqueBibEntry(rawBib, seenKeys) {
  const match = /^(@[a-zA-Z]+\s*[{(]\s*)([^,\s]+)(\s*,)/.exec(rawBib);
  if (!match) {
    throw new Error(`Unexpected BibTeX header: ${rawBib.slice(0, 80)}`);
  }
  const baseKey = match[2].trim();
  let finalKey = baseKey;
  let suffix = 2;
  while (seenKeys.has(finalKey)) {
    finalKey = `${baseKey}_${suffix}`;
    suffix += 1;
  }
  seenKeys.add(finalKey);
  if (finalKey === baseKey) return { key: finalKey, entry: rawBib };
  return {
    key: finalKey,
    entry: `${match[1]}${finalKey}${match[3]}${rawBib.slice(match[0].length)}`,
  };
}

function writeOutput(addedCount) {
  if (!process.env.GITHUB_OUTPUT) return;
  appendFileSync(process.env.GITHUB_OUTPUT, `added=${addedCount}\n`, 'utf-8');
}

if (!ORCID && !OPENALEX_AUTHOR_ID) {
  console.log('No ORCID or OpenAlex author ID configured in site.config.mjs; skipping publications sync.');
  writeOutput(0);
  process.exit(0);
}

const existingContent = readFileSync(BIB_PATH, 'utf-8');
const { keys: seenKeys, dois: existingDois } = parseExistingBib(existingContent);

const sources = [];
if (OPENALEX_AUTHOR_ID) {
  sources.push({ name: 'OpenAlex(id)', promise: fetchOpenAlexDois(`author.id:${OPENALEX_AUTHOR_ID}`) });
}
if (ORCID) {
  sources.push({ name: 'OpenAlex(orcid)', promise: fetchOpenAlexDois(`author.orcid:${ORCID}`) });
  sources.push({ name: 'ORCID', promise: fetchOrcidDois() });
}

const sourceResults = await Promise.allSettled(sources.map((source) => source.promise));
const sourceCounts = {
  'OpenAlex(id)': 0,
  'OpenAlex(orcid)': 0,
  ORCID: 0,
};
const discoveredDois = new Set();
const sourceFailures = [];

for (let i = 0; i < sourceResults.length; i += 1) {
  const result = sourceResults[i];
  const { name } = sources[i];
  if (result.status === 'fulfilled') {
    sourceCounts[name] = result.value.size;
    for (const doi of result.value) discoveredDois.add(doi);
  } else {
    const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
    console.warn(`Warning: ${name} discovery failed: ${reason}`);
    sourceCounts[name] = 'failed';
    sourceFailures.push(`${name}: ${reason}`);
  }
}

if (sourceFailures.length === sources.length) {
  throw new Error(`All configured discovery sources failed (${sourceFailures.join('; ')})`);
}

const newDois = [...discoveredDois].filter((doi) => !existingDois.has(doi)).sort();

console.log(
  `Existing: ${existingDois.size} | OpenAlex(id): ${sourceCounts['OpenAlex(id)']} | OpenAlex(orcid): ${sourceCounts['OpenAlex(orcid)']} | ORCID: ${sourceCounts.ORCID} | New: ${newDois.length}`,
);

const addedEntries = [];
for (let i = 0; i < newDois.length; i += 1) {
  const doi = newDois[i];
  if (i > 0) {
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  const rawBib = await fetchCrossrefBibtex(doi);
  const { key, entry } = makeUniqueBibEntry(rawBib, seenKeys);
  console.log(`Fetched ${doi} -> ${key}`);
  addedEntries.push(entry);
}

if (addedEntries.length > 0) {
  if (!DRY_RUN) {
    const updated = `${addedEntries.join('\n\n')}\n\n${existingContent.trimStart()}`;
    writeFileSync(BIB_PATH, updated, 'utf-8');
  } else {
    console.log('Dry-run mode: publications.bib was not modified.');
  }
}

let mapResult = { changed: false, classifiedCount: 0 };
if (siteConfig.publications?.researchMap?.enabled !== false) {
  mapResult = await syncResearchMapData({
    bibPath: BIB_PATH,
    mapJsonPath: MAP_PATH,
    userAgent: USER_AGENT,
    mailto: MAILTO,
    dryRun: DRY_RUN,
  });
  console.log(`Research map: changed=${mapResult.changed}, classified=${mapResult.classifiedCount}`);
}

const totalChanged = addedEntries.length + (mapResult.changed ? 1 : 0);
writeOutput(totalChanged);
