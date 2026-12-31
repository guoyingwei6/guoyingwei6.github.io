import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(MODULE_DIR, "../..");
const NOTES_ROOT = path.join(REPO_ROOT, "src/content/notes");
const SRC_ASSETS_ROOT = path.join(REPO_ROOT, "src/assets");
const PUBLIC_ROOT = path.join(REPO_ROOT, "public");
const LOCAL_IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "avif", "gif", "svg", "tiff"]);
const PUBLIC_SKIP_DIRS = new Set(["katex", "pagefind"]);

const DATE_FIELDS = ["date", "mp_publish_date", "created", "updated"];
const SHANGHAI_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

let cachedAstroReq = null;
function getAstroRequire() {
  if (cachedAstroReq) return cachedAstroReq;
  cachedAstroReq = createRequire(
    pathToFileURL(fs.realpathSync(path.join(REPO_ROOT, "node_modules/astro/package.json"))),
  );
  return cachedAstroReq;
}

let cachedJsYaml = null;
function getJsYaml() {
  if (cachedJsYaml) return cachedJsYaml;
  cachedJsYaml = getAstroRequire()("js-yaml");
  return cachedJsYaml;
}

let cachedGithubSlugger = null;
function getGithubSlugger() {
  if (cachedGithubSlugger) return cachedGithubSlugger;
  try {
    const mdRemarkPath = getAstroRequire().resolve("@astrojs/markdown-remark");
    const reqMd = createRequire(pathToFileURL(mdRemarkPath));
    cachedGithubSlugger = reqMd("github-slugger").default;
  } catch {
    cachedGithubSlugger = class FallbackSlugger {
      constructor() {
        this.counts = new Map();
      }
      slug(value) {
        const base = String(value)
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s-]/gu, "")
          .replace(/\s+/g, "-");
        const count = this.counts.get(base) ?? 0;
        this.counts.set(base, count + 1);
        return count === 0 ? base : `${base}-${count}`;
      }
    };
  }
  return cachedGithubSlugger;
}

const SKIP_MDAST_TYPES = new Set([
  "code",
  "inlineCode",
  "math",
  "inlineMath",
  "yaml",
  "toml",
  "html",
  "mermaidBlock",
]);

const HIGHLIGHT_CONTAINER_TYPES = new Set([
  "paragraph",
  "heading",
  "tableCell",
  "emphasis",
  "strong",
  "delete",
]);

const CALLOUT_FAMILY = {
  note: "note",
  info: "note",
  todo: "note",
  abstract: "abstract",
  summary: "abstract",
  tldr: "abstract",
  tip: "tip",
  hint: "tip",
  important: "tip",
  success: "success",
  check: "success",
  done: "success",
  question: "question",
  help: "question",
  faq: "question",
  warning: "warning",
  caution: "warning",
  attention: "warning",
  failure: "danger",
  fail: "danger",
  missing: "danger",
  danger: "danger",
  error: "danger",
  bug: "danger",
  example: "example",
  quote: "quote",
  cite: "quote",
};

const CALLOUT_DEFAULT_TITLES = {
  tldr: "TL;DR",
  faq: "FAQ",
};

const CALLOUT_HEAD_RE = /^\[!([a-zA-Z0-9_-]+)\]([+-])?(?=[ \t\n]|$)[ \t]*/;
const WIKI_TOKEN_RE = /(!?)\[\[([^\[\]\n]+)\]\]/g;
const BLOCK_ID_ONLY_RE = /^\^([a-zA-Z0-9-]+)$/;
const BLOCK_ID_END_RE = /(?:[ \t]+|\r?\n[ \t]*)\^([a-zA-Z0-9-]+)$/;
const IMG_SIZE_WITH_ALT_RE = /^(.*?)\|\s*(\d+)(?:x(\d+))?\s*$/;
const IMG_SIZE_ONLY_RE = /^\s*(\d+)(?:x(\d+))?\s*$/;
const TABLE_SEP_RE = /^\s*(?:\|(?:\s*:?-{1,}:?\s*\|)+|\s*:?-{1,}:?\s*\|(?:\s*:?-{1,}:?\s*\|)*\s*:?-{1,}:?\s*)\s*$/;
const DANGEROUS_ELEMENTS = new Set(["script", "object", "embed"]);
const URL_ATTRS = new Set(["href", "src", "xlinkHref", "xlink:href", "action", "formAction"]);
const UNSAFE_URL_RE = /^(?:javascript|vbscript|data\s*:\s*text\/html)/i;

const HIGHLIGHT_COLOR_PREFIXES = [
  ["🔴", "mark-red"],
  ["🟥", "mark-red"],
  ["🟠", "mark-orange"],
  ["🟧", "mark-orange"],
  ["🟡", "mark-yellow"],
  ["🟨", "mark-yellow"],
  ["🟢", "mark-green"],
  ["🟩", "mark-green"],
  ["🔵", "mark-blue"],
  ["🟦", "mark-blue"],
  ["🟣", "mark-purple"],
  ["🟪", "mark-purple"],
];

const SAFE_HTML_TAGS = new Set([
  "a", "abbr", "b", "blockquote", "br", "caption", "cite", "code", "col", "colgroup",
  "del", "details", "dfn", "div", "dl", "dt", "dd", "em", "figcaption", "figure",
  "hr", "h1", "h2", "h3", "h4", "h5", "h6", "i", "iframe", "img", "input", "ins",
  "kbd", "li", "mark", "ol", "p", "picture", "pre", "q", "rp", "rt", "ruby", "s",
  "samp", "section", "small", "source", "span", "strong", "sub", "summary", "sup",
  "svg", "path", "circle", "rect", "line", "polyline", "polygon", "g", "defs",
  "text", "tspan", "table", "tbody", "td", "tfoot", "th", "thead", "time", "tr",
  "u", "ul", "var", "video", "audio", "wbr",
]);

function fnv1a6(input) {
  const bytes = new TextEncoder().encode(input.normalize("NFC"));
  let hash = 0x811c9dc5;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(6, "0").slice(-6);
}

function isValidCalendarDate(yStr, mStr, dStr) {
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

function formatShanghaiYyyymmdd(date) {
  const parts = SHANGHAI_FORMATTER.formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const d = parts.find((p) => p.type === "day")?.value;
  return y && m && d ? `${y}${m}${d}` : null;
}

function parseDateToYyyymmdd(value) {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : formatShanghaiYyyymmdd(value);
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return isValidCalendarDate(y, m, d) ? `${y}${m}${d}` : null;
  }
  const dateTime = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/.exec(trimmed);
  if (!dateTime) return null;
  const [, dPart, tPart, tzPart] = dateTime;
  const [y, m, d] = dPart.split("-");
  if (!isValidCalendarDate(y, m, d)) return null;
  const parsed = new Date(`${dPart}T${tPart}${tzPart ?? "+08:00"}`);
  return Number.isNaN(parsed.getTime()) ? null : formatShanghaiYyyymmdd(parsed);
}

function parseFrontmatterWithJsYaml(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw);
  if (!m) return {};
  try {
    const loaded = getJsYaml().load(m[1]);
    return loaded && typeof loaded === "object" && !Array.isArray(loaded) ? loaded : {};
  } catch {
    return {};
  }
}

function listMarkdownFiles(dir, rootDir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) listMarkdownFiles(full, rootDir, out);
    else if (ent.isFile() && /\.md$/i.test(ent.name)) {
      const stat = fs.statSync(full);
      const rel = path.relative(rootDir, full).split(path.sep).join("/");
      out.push({ full, rel, mtimeMs: stat.mtimeMs });
    }
  }
  return out;
}

const FRONTMATTER_READ_BYTES = 8192;
const IMAGE_DIMENSIONS_PATH = path.join(REPO_ROOT, "src/data/image-dimensions.json");

function readFrontmatterSlice(filePath) {
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.allocUnsafe(FRONTMATTER_READ_BYTES);
    const bytesRead = fs.readSync(fd, buf, 0, FRONTMATTER_READ_BYTES, 0);
    return buf.toString("utf8", 0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

let cachedImageDims = { mtimeMs: -1, size: -1, map: new Map() };
function getImageDimensionsMap() {
  try {
    const stat = fs.statSync(IMAGE_DIMENSIONS_PATH);
    if (stat.mtimeMs === cachedImageDims.mtimeMs && stat.size === cachedImageDims.size) {
      return cachedImageDims.map;
    }
    const parsed = JSON.parse(fs.readFileSync(IMAGE_DIMENSIONS_PATH, "utf8"));
    const map = new Map();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [url, dims] of Object.entries(parsed)) {
        if (
          dims &&
          typeof dims === "object" &&
          typeof dims.w === "number" &&
          typeof dims.h === "number" &&
          Number.isFinite(dims.w) &&
          Number.isFinite(dims.h) &&
          dims.w > 0 &&
          dims.h > 0
        ) {
          map.set(url, { w: dims.w, h: dims.h });
        }
      }
    }
    cachedImageDims = { mtimeMs: stat.mtimeMs, size: stat.size, map };
    return map;
  } catch {
    cachedImageDims = { mtimeMs: -1, size: -1, map: new Map() };
    return cachedImageDims.map;
  }
}

let cachedNotesIndex = { expiresAt: 0, sig: "", byRelPath: new Map(), byBaseName: new Map() };
function getPublishedNotesIndex() {
  const now = Date.now();
  if (now < cachedNotesIndex.expiresAt) return cachedNotesIndex;

  const files = listMarkdownFiles(NOTES_ROOT, NOTES_ROOT).sort((a, b) => a.rel.localeCompare(b.rel));
  const sig = files.map((f) => `${f.rel}:${f.mtimeMs}`).join("|");
  if (cachedNotesIndex.sig === sig) {
    cachedNotesIndex.expiresAt = now + 2000;
    return cachedNotesIndex;
  }

  const byRelPath = new Map();
  const byBaseName = new Map();
  const seenSlugs = new Set();

  for (const f of files) {
    const id = f.rel.replace(/\.md$/i, "");
    const raw = readFrontmatterSlice(f.full);
    const data = parseFrontmatterWithJsYaml(raw);
    if (
      data.site_publish === false ||
      (typeof data.site_publish === "string" && data.site_publish.trim().toLowerCase() === "false")
    ) {
      continue;
    }

    let yyyymmdd = null;
    for (const field of DATE_FIELDS) {
      yyyymmdd = parseDateToYyyymmdd(data[field]);
      if (yyyymmdd) break;
    }
    if (!yyyymmdd) continue;

    const baseName = id.split("/").pop() ?? id;
    let slug = null;
    let isCustom = false;
    if (typeof data.slug === "string") {
      const candidate = data.slug.trim();
      if (candidate.length > 0) {
        if (candidate === "." || candidate.includes("..") || !/^[a-zA-Z0-9._-]+$/.test(candidate)) {
          continue;
        }
        slug = candidate;
        isCustom = true;
      }
    }
    if (!slug) slug = `${yyyymmdd}-${fnv1a6(baseName)}`;
    if (!isCustom && seenSlugs.has(slug)) slug = `${yyyymmdd}-${fnv1a6(id)}`;
    if (seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);

    const idNfc = id.normalize("NFC");
    const baseNfc = baseName.normalize("NFC");
    byRelPath.set(idNfc, slug);
    byRelPath.set(idNfc.toLowerCase(), slug);
    if (byBaseName.has(baseNfc)) {
      byBaseName.set(baseNfc, null);
    } else {
      byBaseName.set(baseNfc, slug);
    }
    const baseLower = baseNfc.toLowerCase();
    if (byBaseName.has(baseLower) && byBaseName.get(baseLower) !== slug) {
      byBaseName.set(baseLower, null);
    } else if (!byBaseName.has(baseLower)) {
      byBaseName.set(baseLower, slug);
    }
  }

  cachedNotesIndex = { expiresAt: now + 2000, sig, byRelPath, byBaseName };
  return cachedNotesIndex;
}

function resolveNoteSlug(target) {
  const cleaned = target.replace(/\.md$/i, "").replace(/^\.\//, "").trim().normalize("NFC");
  if (!cleaned) return null;
  const idx = getPublishedNotesIndex();
  if (idx.byRelPath.has(cleaned)) return idx.byRelPath.get(cleaned);
  if (idx.byRelPath.has(cleaned.toLowerCase())) return idx.byRelPath.get(cleaned.toLowerCase());
  const byBase = idx.byBaseName.get(cleaned) ?? idx.byBaseName.get(cleaned.toLowerCase());
  return byBase || null;
}

function hasLocalImageExt(target) {
  const clean = String(target || "").split(/[?#]/)[0].trim();
  const lastDot = clean.lastIndexOf(".");
  if (lastDot === -1) return false;
  return LOCAL_IMAGE_EXTS.has(clean.slice(lastDot + 1).toLowerCase());
}

function safeDecodeURI(value) {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
}

function isWithinDir(candidateAbs, rootAbs) {
  const rel = path.relative(rootAbs, candidateAbs);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function getVFileAbsPath(file) {
  const raw = file?.path;
  if (!raw) return null;
  if (raw instanceof URL) return fileURLToPath(raw);
  if (typeof raw === "string") {
    if (raw.startsWith("file://")) return fileURLToPath(raw);
    return path.isAbsolute(raw) ? raw : path.resolve(REPO_ROOT, raw);
  }
  return null;
}

function listImageFiles(dir, rootDir, skipTopDirs = null, out = []) {
  if (!fs.existsSync(dir)) return out;
  const isRoot = dir === rootDir;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (isRoot && skipTopDirs?.has(ent.name)) continue;
      listImageFiles(full, rootDir, skipTopDirs, out);
    } else if (ent.isFile() && hasLocalImageExt(ent.name)) {
      const stat = fs.statSync(full);
      const rel = path.relative(rootDir, full).split(path.sep).join("/");
      out.push({ abs: full, rel, mtimeMs: stat.mtimeMs, size: stat.size });
    }
  }
  return out;
}

let cachedImagesIndex = {
  expiresAt: 0,
  sig: "",
  notesEntries: [],
  byNotesRel: new Map(),
  byAssetsRel: new Map(),
  byPublicRel: new Map(),
  byRepoRel: new Map(),
  byBaseNotes: new Map(),
  byBaseAssets: new Map(),
  byBasePublic: new Map(),
};

function addBaseEntry(map, key, entry) {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  if (!list.some((item) => item.abs === entry.abs)) {
    list.push(entry);
  }
}

function buildImageBucket(rawFiles, rootKind, byRel, byBase, byRepoRel) {
  const entries = [];
  for (const f of rawFiles) {
    const relNfc = f.rel.normalize("NFC");
    const relFromRepo = path.relative(REPO_ROOT, f.abs).split(path.sep).join("/").normalize("NFC");
    const baseNfc = (relNfc.split("/").pop() ?? relNfc).normalize("NFC");
    const entry = {
      abs: f.abs,
      rootKind,
      relFromRoot: f.rel,
      relFromRepo,
      baseNfc,
      baseLower: baseNfc.toLowerCase(),
    };
    entries.push(entry);
    byRel.set(relNfc, entry);
    byRel.set(relNfc.toLowerCase(), entry);
    if (!byRepoRel.has(relFromRepo)) byRepoRel.set(relFromRepo, entry);
    if (!byRepoRel.has(relFromRepo.toLowerCase())) byRepoRel.set(relFromRepo.toLowerCase(), entry);
    addBaseEntry(byBase, baseNfc, entry);
    addBaseEntry(byBase, entry.baseLower, entry);
  }
  return entries;
}

function getLocalImagesIndex() {
  const now = Date.now();
  if (now < cachedImagesIndex.expiresAt) return cachedImagesIndex;

  const notesRaw = listImageFiles(NOTES_ROOT, NOTES_ROOT).sort((a, b) => a.rel.localeCompare(b.rel));
  const assetsRaw = listImageFiles(SRC_ASSETS_ROOT, SRC_ASSETS_ROOT).sort((a, b) => a.rel.localeCompare(b.rel));
  const publicRaw = listImageFiles(PUBLIC_ROOT, PUBLIC_ROOT, PUBLIC_SKIP_DIRS).sort((a, b) => a.rel.localeCompare(b.rel));
  const sig = [
    ...notesRaw.map((f) => `n:${f.rel}:${f.size}:${f.mtimeMs}`),
    ...assetsRaw.map((f) => `a:${f.rel}:${f.size}:${f.mtimeMs}`),
    ...publicRaw.map((f) => `p:${f.rel}:${f.size}:${f.mtimeMs}`),
  ].join("|");

  if (cachedImagesIndex.sig === sig) {
    cachedImagesIndex.expiresAt = now + 2000;
    return cachedImagesIndex;
  }

  const byNotesRel = new Map();
  const byAssetsRel = new Map();
  const byPublicRel = new Map();
  const byRepoRel = new Map();
  const byBaseNotes = new Map();
  const byBaseAssets = new Map();
  const byBasePublic = new Map();

  const notesEntries = buildImageBucket(notesRaw, "notes", byNotesRel, byBaseNotes, byRepoRel);
  buildImageBucket(assetsRaw, "assets", byAssetsRel, byBaseAssets, byRepoRel);
  buildImageBucket(publicRaw, "public", byPublicRel, byBasePublic, byRepoRel);

  cachedImagesIndex = {
    expiresAt: now + 2000,
    sig,
    notesEntries,
    byNotesRel,
    byAssetsRel,
    byPublicRel,
    byRepoRel,
    byBaseNotes,
    byBaseAssets,
    byBasePublic,
  };
  return cachedImagesIndex;
}

function pickNearestEntry(candidates, currentNoteDir) {
  if (!candidates || candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  let best = candidates[0];
  let bestScore = Infinity;
  for (const entry of candidates) {
    const parts = path.relative(currentNoteDir, entry.abs).split(path.sep);
    let upCount = 0;
    while (upCount < parts.length && parts[upCount] === "..") upCount++;
    const score = upCount * 100 + parts.length;
    if (
      score < bestScore ||
      (score === bestScore && entry.relFromRepo.localeCompare(best.relFromRepo) < 0)
    ) {
      best = entry;
      bestScore = score;
    }
  }
  return best;
}

function formatLocalImageUrl(entry, currentNoteDir) {
  if (entry.rootKind === "public") {
    return "/" + encodeURI(entry.relFromRoot);
  }
  let rel = path.relative(currentNoteDir, entry.abs).split(path.sep).join("/");
  if (!rel.startsWith("./") && !rel.startsWith("../")) {
    rel = "./" + rel;
  }
  return encodeURI(rel);
}

function resolveLocalImage(rawTarget, currentNotePath) {
  const cleanRaw = safeDecodeURI(String(rawTarget || "").split(/[?#]/)[0])
    .replace(/\\/g, "/")
    .trim();
  if (!cleanRaw || !hasLocalImageExt(cleanRaw)) return null;
  if (/^(?:https?:|data:|mailto:|javascript:|\/\/)/i.test(cleanRaw)) return null;

  const idx = getLocalImagesIndex();
  const currentNoteDir = currentNotePath ? path.dirname(currentNotePath) : NOTES_ROOT;
  const stripped = cleanRaw.replace(/^\/+/, "").replace(/^\.\//, "").normalize("NFC");
  const strippedLower = stripped.toLowerCase();

  let matched = null;

  // 1. Relative to current note directory
  if (!cleanRaw.startsWith("/")) {
    const candidateAbs = path.resolve(currentNoteDir, cleanRaw);
    if (isWithinDir(candidateAbs, NOTES_ROOT)) {
      const rel = path.relative(NOTES_ROOT, candidateAbs).split(path.sep).join("/").normalize("NFC");
      matched = idx.byNotesRel.get(rel) ?? idx.byNotesRel.get(rel.toLowerCase()) ?? null;
    } else if (isWithinDir(candidateAbs, SRC_ASSETS_ROOT)) {
      const rel = path.relative(SRC_ASSETS_ROOT, candidateAbs).split(path.sep).join("/").normalize("NFC");
      matched = idx.byAssetsRel.get(rel) ?? idx.byAssetsRel.get(rel.toLowerCase()) ?? null;
    }
  }

  // 2. Exact path in notes root
  if (!matched) {
    matched = idx.byNotesRel.get(stripped) ?? idx.byNotesRel.get(strippedLower) ?? null;
  }

  // 3. Exact repo-relative path
  if (!matched) {
    matched = idx.byRepoRel.get(stripped) ?? idx.byRepoRel.get(strippedLower) ?? null;
  }

  // 4. Exact path in src/assets, then public
  if (!matched) {
    matched =
      idx.byAssetsRel.get(stripped) ??
      idx.byAssetsRel.get(strippedLower) ??
      idx.byPublicRel.get(stripped) ??
      idx.byPublicRel.get(strippedLower) ??
      null;
  }

  // 5. Suffix match within notes root when path contains '/'
  if (!matched && stripped.includes("/")) {
    const exactMatches = idx.notesEntries.filter((e) =>
      e.relFromRoot.normalize("NFC").endsWith("/" + stripped),
    );
    if (exactMatches.length > 0) {
      matched = pickNearestEntry(exactMatches, currentNoteDir);
    } else {
      const ciMatches = idx.notesEntries.filter((e) =>
        e.relFromRoot.normalize("NFC").toLowerCase().endsWith("/" + strippedLower),
      );
      matched = pickNearestEntry(ciMatches, currentNoteDir);
    }
  }

  // 6. Basename shortest-path lookup when target has no '/'
  if (!matched && !stripped.includes("/")) {
    const noteExact = idx.byBaseNotes.get(stripped);
    const noteCi = idx.byBaseNotes.get(strippedLower);
    matched =
      pickNearestEntry(noteExact, currentNoteDir) ??
      pickNearestEntry(noteCi, currentNoteDir) ??
      pickNearestEntry(idx.byBaseAssets.get(stripped), currentNoteDir) ??
      pickNearestEntry(idx.byBaseAssets.get(strippedLower), currentNoteDir) ??
      pickNearestEntry(idx.byBasePublic.get(stripped), currentNoteDir) ??
      pickNearestEntry(idx.byBasePublic.get(strippedLower), currentNoteDir) ??
      null;
  }

  return matched ? formatLocalImageUrl(matched, currentNoteDir) : null;
}

function splitQuotePrefix(line) {
  const m = /^((?:[ \t]*>[ \t]*)*[ \t]*)(.*)$/.exec(line);
  return m ? { prefix: m[1], rest: m[2] } : { prefix: "", rest: line };
}

function countQuoteDepth(prefix) {
  return (prefix.match(/>/g) || []).length;
}

function matchFenceOpen(rest) {
  const withoutList = rest.replace(/^(?:[-*+]|\d+[.)])[ \t]+/, "");
  const m = /^(`{3,}|~{3,})(.*)$/.exec(withoutList);
  if (!m) return null;
  const fence = m[1];
  const info = m[2];
  if (fence[0] === "`" && info.includes("`")) return null;
  return { char: fence[0], len: fence.length };
}

function isFenceClose(rest, char, len) {
  return new RegExp(`^${char}{${len},}[ \\t]*$`).test(rest);
}

function readInlineCodeSpan(text, start) {
  let len = 0;
  while (text[start + len] === "`") len++;
  const close = text.indexOf("`".repeat(len), start + len);
  if (close === -1) return null;
  return close + len;
}

function readInlineDollarMath(text, start) {
  if (text[start] !== "$" || text[start + 1] === "$" || text[start + 1] === " " || text[start + 1] === "\t" || start + 1 >= text.length) {
    return null;
  }
  let j = start + 1;
  while (j < text.length) {
    if (text[j] === "\\" && j + 1 < text.length) {
      j += 2;
      continue;
    }
    if (text[j] === "$") {
      if (text[j - 1] !== " " && text[j - 1] !== "\t" && text[j + 1] !== "$") {
        return j + 1;
      }
      return null;
    }
    j++;
  }
  return null;
}

function stripObsidianComments(lines) {
  const out = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let fenceDepth = 0;
  let inDisplayMath = false;
  let inComment = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const { prefix, rest } = splitQuotePrefix(line);
    const depth = countQuoteDepth(prefix);

    if (inFence) {
      if (depth < fenceDepth) {
        inFence = false;
      } else {
        out.push(line);
        if (isFenceClose(rest, fenceChar, fenceLen)) inFence = false;
        continue;
      }
    }

    if (inDisplayMath) {
      out.push(line);
      if (rest.includes("$$")) inDisplayMath = false;
      continue;
    }

    if (!inComment) {
      const openFence = matchFenceOpen(rest);
      if (openFence) {
        inFence = true;
        fenceChar = openFence.char;
        fenceLen = openFence.len;
        fenceDepth = depth;
        out.push(line);
        continue;
      }
      if (/^\s*\$\$\s*$/.test(rest)) {
        inDisplayMath = true;
        out.push(line);
        continue;
      }
      if (/^\s*\$\$(?!.*\$\$)/.test(rest)) {
        inDisplayMath = true;
        out.push(line);
        continue;
      }
    }

    let result = "";
    let changed = false;
    let i = 0;
    while (i < rest.length) {
      if (inComment) {
        const endIdx = rest.indexOf("%%", i);
        changed = true;
        if (endIdx === -1) {
          i = rest.length;
          break;
        }
        inComment = false;
        i = endIdx + 2;
        continue;
      }
      if (rest[i] === "\\") {
        result += rest.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (rest[i] === "`") {
        const end = readInlineCodeSpan(rest, i);
        if (end !== null) {
          result += rest.slice(i, end);
          i = end;
          continue;
        }
      }
      if (rest[i] === "$" && rest[i + 1] === "$") {
        const close = rest.indexOf("$$", i + 2);
        if (close !== -1) {
          result += rest.slice(i, close + 2);
          i = close + 2;
          continue;
        }
      }
      if (rest[i] === "$") {
        const end = readInlineDollarMath(rest, i);
        if (end !== null) {
          result += rest.slice(i, end);
          i = end;
          continue;
        }
      }
      if (rest[i] === "%" && rest[i + 1] === "%") {
        changed = true;
        const endIdx = rest.indexOf("%%", i + 2);
        if (endIdx === -1) {
          inComment = true;
          i = rest.length;
          break;
        }
        i = endIdx + 2;
        continue;
      }
      result += rest[i];
      i++;
    }

    if (changed && result.trim().length === 0) {
      if (depth > 0) out.push(prefix.replace(/[ \t]+$/, ""));
      continue;
    }
    out.push(changed ? prefix + result : line);
  }
  return out;
}

function isPlaceholderTag(slice) {
  if (slice.startsWith("<!--")) return false;
  if (/^<(?:https?:\/\/|mailto:|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})[^>]*>$/i.test(slice)) {
    return false;
  }
  const m = /^<\/?([a-zA-Z][a-zA-Z0-9._:-]*)(?=[\s/>])/.exec(slice);
  if (!m) return false;
  return !SAFE_HTML_TAGS.has(m[1].toLowerCase());
}

function findTableLineIndices(lines) {
  const tableLines = new Set();
  for (let i = 1; i < lines.length; i++) {
    const sep = splitQuotePrefix(lines[i]);
    const head = splitQuotePrefix(lines[i - 1]);
    const depth = countQuoteDepth(sep.prefix);
    if (countQuoteDepth(head.prefix) !== depth) continue;
    if (!head.rest.includes("|") || !TABLE_SEP_RE.test(sep.rest)) continue;

    tableLines.add(i - 1);
    tableLines.add(i);
    for (let k = i + 1; k < lines.length; k++) {
      const row = splitQuotePrefix(lines[k]);
      if (countQuoteDepth(row.prefix) !== depth || !row.rest.trim() || !row.rest.includes("|")) {
        break;
      }
      tableLines.add(k);
    }
  }
  return tableLines;
}

function escapeTableMathPipes(mathText) {
  return mathText.replace(/(?<!\\)\|/g, (m, offset, str) => {
    const next = str[offset + 1] ?? "";
    return /[A-Za-z]/.test(next) ? "\\vert " : "\\vert";
  });
}

function transformLineInlineTokens(rest, isTableRow) {
  const segments = [];
  let i = 0;
  let plainBuf = "";

  const flushPlain = () => {
    if (plainBuf) {
      segments.push({ kind: "plain", text: plainBuf });
      plainBuf = "";
    }
  };

  while (i < rest.length) {
    if (rest[i] === "\\") {
      if (rest[i + 1] === "(") {
        let j = i + 2;
        let found = -1;
        while (j < rest.length) {
          if (rest[j] === "\\" && rest[j + 1] === ")") {
            found = j;
            break;
          }
          if (rest[j] === "\\" && j + 1 < rest.length) {
            j += 2;
            continue;
          }
          j++;
        }
        if (found !== -1) {
          const inner = rest.slice(i + 2, found).trim();
          if (inner) {
            flushPlain();
            const nextChar = rest[found + 2] ?? "";
            const spaceAfter = /[0-9]/.test(nextChar) ? " " : "";
            segments.push({ kind: "math", text: `$${inner}$${spaceAfter}` });
            i = found + 2;
            continue;
          }
        }
      }
      if (rest[i + 1] === "[") {
        let j = i + 2;
        let found = -1;
        while (j < rest.length) {
          if (rest[j] === "\\" && rest[j + 1] === "]") {
            found = j;
            break;
          }
          if (rest[j] === "\\" && j + 1 < rest.length) {
            j += 2;
            continue;
          }
          j++;
        }
        if (found !== -1) {
          const afterChar = rest[found + 2] ?? "";
          const inner = rest.slice(i + 2, found).trim();
          if (afterChar !== "(" && afterChar !== "[" && inner) {
            flushPlain();
            segments.push({ kind: "displayMathInline", text: inner });
            i = found + 2;
            continue;
          }
        }
      }
      plainBuf += rest.slice(i, i + 2);
      i += 2;
      continue;
    }

    if (rest[i] === "`") {
      const end = readInlineCodeSpan(rest, i);
      if (end !== null) {
        flushPlain();
        segments.push({ kind: "code", text: rest.slice(i, end) });
        i = end;
        continue;
      }
    }

    if (rest[i] === "$" && rest[i + 1] === "$") {
      const close = rest.indexOf("$$", i + 2);
      if (close !== -1) {
        flushPlain();
        segments.push({ kind: "displayMath", text: rest.slice(i, close + 2) });
        i = close + 2;
        continue;
      }
    }

    if (rest[i] === "$") {
      const end = readInlineDollarMath(rest, i);
      if (end !== null) {
        flushPlain();
        segments.push({ kind: "math", text: rest.slice(i, end) });
        i = end;
        continue;
      }
    }

    plainBuf += rest[i];
    i++;
  }
  flushPlain();

  return segments
    .map((seg) => {
      if (seg.kind === "code") return seg.text;
      if (seg.kind === "displayMath") {
        return isTableRow && seg.text.includes("|") ? escapeTableMathPipes(seg.text) : seg.text;
      }
      if (seg.kind === "displayMathInline") {
        const inner = isTableRow && seg.text.includes("|") ? escapeTableMathPipes(seg.text) : seg.text;
        return isTableRow ? `$${inner}$` : `\n$$\n${inner}\n$$\n`;
      }
      if (seg.kind === "math") {
        return isTableRow && seg.text.includes("|") ? escapeTableMathPipes(seg.text) : seg.text;
      }
      return seg.text.replace(/<!--[\s\S]*?-->|(?<!\]\()<[A-Za-z/][^>\n]*>/g, (match) =>
        isPlaceholderTag(match) ? `&lt;${match.slice(1)}` : match,
      );
    })
    .join("");
}

function preprocessObsidianMarkdown(doc) {
  const input = String(doc);
  if (!input) return input;
  const rawLines = input.split(/\r?\n/);
  const bodyLines = stripObsidianComments(rawLines);
  const tableLines = findTableLineIndices(bodyLines);

  const out = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let fenceDepth = 0;
  let inDisplayMath = false;

  for (let i = 0; i < bodyLines.length; i++) {
    const line = bodyLines[i];
    const { prefix, rest } = splitQuotePrefix(line);
    const depth = countQuoteDepth(prefix);

    if (inFence) {
      if (depth < fenceDepth) {
        inFence = false;
      } else {
        out.push(line);
        if (isFenceClose(rest, fenceChar, fenceLen)) inFence = false;
        continue;
      }
    }

    const openFence = !inDisplayMath ? matchFenceOpen(rest) : null;
    if (openFence) {
      inFence = true;
      fenceChar = openFence.char;
      fenceLen = openFence.len;
      fenceDepth = depth;
      out.push(line);
      continue;
    }

    if (inDisplayMath) {
      out.push(line);
      if (rest.includes("$$")) inDisplayMath = false;
      continue;
    }

    if (/^\s*\$\$\s*$/.test(rest)) {
      inDisplayMath = true;
      out.push(line);
      continue;
    }

    const singleLineDisplay = /^\s*\$\$(.+)\$\$\s*$/.exec(rest);
    if (singleLineDisplay && !singleLineDisplay[1].includes("$$")) {
      out.push(`${prefix}$$`);
      out.push(`${prefix}${singleLineDisplay[1].trim()}`);
      out.push(`${prefix}$$`);
      continue;
    }

    // Handle multi-line \[ ... \] inside same quote depth
    if (/^\s*\\\[/.test(rest) && !rest.includes("\\]")) {
      let closeIdx = -1;
      let closePos = -1;
      for (let k = i + 1; k < bodyLines.length; k++) {
        const next = splitQuotePrefix(bodyLines[k]);
        if (countQuoteDepth(next.prefix) < depth || next.rest.trim() === "") break;
        const pos = next.rest.indexOf("\\]");
        if (pos !== -1) {
          closeIdx = k;
          closePos = pos;
          break;
        }
      }
      if (closeIdx !== -1) {
        const closeNext = splitQuotePrefix(bodyLines[closeIdx]);
        const afterChar = closeNext.rest[closePos + 2] ?? "";
        if (afterChar !== "(" && afterChar !== "[") {
          const openPos = rest.indexOf("\\[");
          out.push(`${prefix}$$`);
          const firstInner = rest.slice(openPos + 2).trim();
          if (firstInner) out.push(`${prefix}${firstInner}`);
          for (let k = i + 1; k < closeIdx; k++) {
            out.push(bodyLines[k]);
          }
          const lastInner = closeNext.rest.slice(0, closePos).trim();
          if (lastInner) out.push(`${closeNext.prefix}${lastInner}`);
          out.push(`${prefix}$$`);
          const after = closeNext.rest.slice(closePos + 2).trimStart();
          if (after) out.push(closeNext.prefix + transformLineInlineTokens(after, tableLines.has(closeIdx)));
          i = closeIdx;
          continue;
        }
      }
    }

    const transformed = transformLineInlineTokens(rest, tableLines.has(i));
    if (transformed.includes("\n")) {
      for (const segLine of transformed.split("\n")) {
        if (segLine.length === 0 && depth > 0) out.push(prefix.replace(/[ \t]+$/, ""));
        else out.push(segLine ? prefix + segLine : "");
      }
    } else {
      out.push(prefix + transformed);
    }
  }

  return out.join("\n");
}

function capitalizeTitle(str) {
  const lower = str.toLowerCase();
  if (CALLOUT_DEFAULT_TITLES[lower]) return CALLOUT_DEFAULT_TITLES[lower];
  const spaced = lower.replace(/[-_]+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function splitFirstLine(children) {
  const titleChildren = [];
  const restChildren = [];
  let seenNewline = false;

  for (const child of children) {
    if (seenNewline) {
      restChildren.push(child);
      continue;
    }
    if (child.type === "break") {
      seenNewline = true;
      continue;
    }
    if (child.type === "text" && typeof child.value === "string") {
      const nl = child.value.indexOf("\n");
      if (nl !== -1) {
        const before = child.value.slice(0, nl);
        const after = child.value.slice(nl + 1);
        if (before) titleChildren.push({ ...child, value: before });
        if (after) restChildren.push({ ...child, value: after });
        seenNewline = true;
        continue;
      }
    }
    titleChildren.push(child);
  }

  return { titleChildren, restChildren };
}

function transformCallout(node) {
  if (!Array.isArray(node.children) || node.children.length === 0) return;
  const firstBlock = node.children[0];
  if (
    firstBlock.type !== "paragraph" ||
    !Array.isArray(firstBlock.children) ||
    firstBlock.children.length === 0
  ) {
    return;
  }
  const firstInline = firstBlock.children[0];
  if (firstInline.type !== "text" || typeof firstInline.value !== "string") return;

  const match = firstInline.value.match(CALLOUT_HEAD_RE);
  if (!match) return;

  const rawType = match[1].toLowerCase();
  const family = CALLOUT_FAMILY[rawType] ?? "note";
  const fold = match[2] || "";
  const afterMarker = firstInline.value.slice(match[0].length);

  const inlineCopies = firstBlock.children.slice(1);
  const firstInlineList = afterMarker
    ? [{ ...firstInline, value: afterMarker }, ...inlineCopies]
    : inlineCopies;

  const { titleChildren, restChildren } = splitFirstLine(firstInlineList);
  const hasCustomTitle = titleChildren.some((c) => {
    if (c.type === "text") return c.value.trim().length > 0;
    return true;
  });

  const finalTitleChildren = hasCustomTitle
    ? titleChildren
    : [{ type: "text", value: capitalizeTitle(rawType) }];

  const bodyBlocks = node.children.slice(1);
  if (restChildren.length > 0) {
    bodyBlocks.unshift({
      type: "paragraph",
      children: restChildren,
    });
  }

  const isFoldable = fold === "+" || fold === "-";
  const titleNode = {
    type: "paragraph",
    data: {
      hName: isFoldable ? "summary" : "p",
      hProperties: {
        className: ["callout-title"],
      },
    },
    children: finalTitleChildren,
  };

  node.data = {
    ...(node.data || {}),
    hName: isFoldable ? "details" : "div",
    hProperties: {
      className: ["callout", `callout-${family}`],
      "data-callout": rawType,
      ...(fold === "+" ? { open: true } : {}),
    },
  };
  node.children = [titleNode, ...bodyBlocks];
}

function collectHeadingSlugs(root) {
  const Slugger = getGithubSlugger();
  const slugger = new Slugger();
  const map = new Map();

  const extractText = (node) => {
    if (!node) return "";
    if (node.type === "inlineMath") return node.value || "";
    if (typeof node.value === "string") return node.value;
    if (Array.isArray(node.children)) return node.children.map(extractText).join("");
    return "";
  };

  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "heading") {
      const rawText = extractText(node).trim();
      const slug = slugger.slug(rawText);
      if (rawText && !map.has(rawText)) map.set(rawText, slug);
      if (rawText && !map.has(rawText.toLowerCase())) map.set(rawText.toLowerCase(), slug);
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  };
  walk(root);
  return { map, Slugger };
}

function resolveHeadingAnchor(headingText, headingInfo) {
  const clean = headingText.replace(/^#+/, "").trim();
  if (!clean) return "";
  if (headingInfo.map.has(clean)) return `#${headingInfo.map.get(clean)}`;
  if (headingInfo.map.has(clean.toLowerCase())) return `#${headingInfo.map.get(clean.toLowerCase())}`;
  const slugger = new headingInfo.Slugger();
  return `#${slugger.slug(clean)}`;
}

function buildWikiNodes(rawText, headingInfo, currentNotePath) {
  const nodes = [];
  let lastIndex = 0;
  WIKI_TOKEN_RE.lastIndex = 0;
  let match;

  while ((match = WIKI_TOKEN_RE.exec(rawText)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: "text", value: rawText.slice(lastIndex, match.index) });
    }
    lastIndex = match.index + match[0].length;

    const isEmbed = match[1] === "!";
    const inner = match[2].replace(/\\\|/g, "|");
    const pipeIdx = inner.indexOf("|");
    const rawTarget = (pipeIdx !== -1 ? inner.slice(0, pipeIdx) : inner).trim();
    const rawAlias = pipeIdx !== -1 ? inner.slice(pipeIdx + 1).trim() : "";
    const cleanedAlias = rawAlias.replace(/^\s*>\s*/, "").trim();

    const hashIdx = rawTarget.indexOf("#");
    const notePart = (hashIdx !== -1 ? rawTarget.slice(0, hashIdx) : rawTarget).trim();
    const fragment = hashIdx !== -1 ? rawTarget.slice(hashIdx + 1).trim() : "";

    if (isEmbed) {
      if (notePart) {
        if (hasLocalImageExt(notePart)) {
          const imageUrl = resolveLocalImage(notePart, currentNotePath);
          if (imageUrl) {
            nodes.push({
              type: "image",
              url: imageUrl,
              alt: cleanedAlias,
            });
            continue;
          }
        }
        const slug = resolveNoteSlug(notePart);
        if (slug) {
          let anchor = "";
          if (fragment.startsWith("^")) anchor = `#block-${fragment.slice(1)}`;
          else if (fragment) anchor = `#${new headingInfo.Slugger().slug(fragment.replace(/^#+/, "").trim())}`;
          const label =
            cleanedAlias ||
            (fragment ? `${notePart} / ${fragment.replace(/^#?\^?/, "")}` : notePart.split("/").pop());
          nodes.push({
            type: "link",
            url: `/notes/${slug}/${anchor}`,
            children: [{ type: "text", value: `→ ${label}` }],
          });
        }
      }
      continue;
    }

    if (!notePart && fragment) {
      if (fragment.startsWith("^")) {
        const blockId = fragment.slice(1).trim();
        const label = cleanedAlias || blockId;
        nodes.push({
          type: "link",
          url: `#block-${blockId}`,
          children: [{ type: "text", value: label }],
        });
      } else {
        const headingClean = fragment.replace(/^#+/, "").trim();
        const label = cleanedAlias || headingClean;
        nodes.push({
          type: "link",
          url: resolveHeadingAnchor(headingClean, headingInfo),
          data: { hProperties: { "data-heading-target": headingClean } },
          children: [{ type: "text", value: label }],
        });
      }
      continue;
    }

    const slug = resolveNoteSlug(notePart);
    const defaultLabel = fragment
      ? `${notePart.split("/").pop()} / ${fragment.replace(/^#?\^?/, "")}`
      : notePart.split("/").pop();
    const label = cleanedAlias || defaultLabel;
    if (slug) {
      let anchor = "";
      if (fragment.startsWith("^")) anchor = `#block-${fragment.slice(1).trim()}`;
      else if (fragment) anchor = `#${new headingInfo.Slugger().slug(fragment.replace(/^#+/, "").trim())}`;
      nodes.push({
        type: "link",
        url: `/notes/${slug}/${anchor}`,
        children: [{ type: "text", value: label }],
      });
    } else {
      nodes.push({ type: "text", value: label });
    }
  }

  if (lastIndex < rawText.length) {
    nodes.push({ type: "text", value: rawText.slice(lastIndex) });
  }
  return nodes;
}

function splitHighlightTokens(children) {
  const flat = [];
  for (const child of children) {
    if (child.type === "text" && typeof child.value === "string" && child.value.includes("==")) {
      const parts = child.value.split(/((?<!=)==(?!=))/);
      for (const part of parts) {
        if (!part) continue;
        if (part === "==") flat.push({ marker: true });
        else flat.push({ marker: false, node: { type: "text", value: part } });
      }
    } else {
      flat.push({ marker: false, node: child });
    }
  }

  const getPrevChar = (pos) => {
    const prev = flat[pos - 1];
    if (!prev || prev.marker) return "";
    if (prev.node.type === "text") return prev.node.value.slice(-1);
    return "x";
  };
  const getNextChar = (pos) => {
    const next = flat[pos + 1];
    if (!next || next.marker) return "";
    if (next.node.type === "text") return next.node.value.slice(0, 1);
    return "x";
  };

  const out = [];
  let i = 0;
  while (i < flat.length) {
    const tok = flat[i];
    if (!tok.marker) {
      out.push(tok.node);
      i++;
      continue;
    }
    const nextCh = getNextChar(i);
    const canOpen = nextCh !== "" && !/\s/.test(nextCh);
    if (!canOpen) {
      out.push({ type: "text", value: "==" });
      i++;
      continue;
    }
    let closePos = -1;
    for (let j = i + 1; j < flat.length; j++) {
      if (!flat[j].marker) continue;
      const prevCh = getPrevChar(j);
      const canClose = prevCh !== "" && !/\s/.test(prevCh);
      if (canClose) {
        closePos = j;
        break;
      }
    }
    if (closePos === -1) {
      out.push({ type: "text", value: "==" });
      i++;
      continue;
    }

    const innerNodes = [];
    for (let k = i + 1; k < closePos; k++) {
      innerNodes.push(flat[k].marker ? { type: "text", value: "==" } : flat[k].node);
    }
    if (innerNodes.length > 0) {
      let colorClass = "";
      if (innerNodes[0].type === "text" && typeof innerNodes[0].value === "string") {
        for (const [emoji, cls] of HIGHLIGHT_COLOR_PREFIXES) {
          if (innerNodes[0].value.startsWith(emoji)) {
            colorClass = cls;
            const stripped = innerNodes[0].value.slice(emoji.length);
            if (stripped) innerNodes[0] = { ...innerNodes[0], value: stripped };
            else innerNodes.shift();
            break;
          }
        }
      }
      if (innerNodes.length > 0) {
        out.push({
          type: "obsidianMark",
          data: {
            hName: "mark",
            ...(colorClass ? { hProperties: { className: [colorClass] } } : {}),
          },
          children: innerNodes,
        });
      }
    }
    i = closePos + 1;
  }
  return out;
}

function processBlockIdParagraph(node) {
  if (node.type !== "paragraph" || !Array.isArray(node.children) || node.children.length === 0) {
    return null;
  }
  if (node.children.length === 1 && node.children[0].type === "text") {
    const solo = BLOCK_ID_ONLY_RE.exec(node.children[0].value.trim());
    if (solo) {
      return {
        type: "html",
        value: `<span id="block-${solo[1]}" data-pagefind-ignore=""></span>`,
      };
    }
  }
  const last = node.children[node.children.length - 1];
  if (last.type === "text" && typeof last.value === "string") {
    const tail = BLOCK_ID_END_RE.exec(last.value);
    if (tail) {
      const cleaned = last.value.slice(0, tail.index);
      if (cleaned) last.value = cleaned;
      else node.children.pop();
      node.children.push({
        type: "html",
        value: `<span id="block-${tail[1]}" data-pagefind-ignore=""></span>`,
      });
    }
  }
  return null;
}

function walkMdast(node, headingInfo, currentNotePath) {
  if (!node || typeof node !== "object") return;

  if (node.type === "code" && (node.lang || "").trim().toLowerCase() === "mermaid") {
    node.type = "mermaidBlock";
    node.data = {
      hName: "div",
      hProperties: {
        className: ["mermaid-block"],
        "data-mermaid": "",
        "data-pagefind-ignore": "",
      },
      hChildren: [
        {
          type: "element",
          tagName: "pre",
          properties: { className: ["mermaid-source"] },
          children: [{ type: "text", value: node.value || "" }],
        },
      ],
    };
    delete node.lang;
    delete node.meta;
    return;
  }

  if (node.type === "image" && typeof node.url === "string") {
    const rawUrl = node.url.trim();
    if (
      rawUrl &&
      !/^(?:https?:|data:|mailto:|javascript:|\/\/|#)/i.test(rawUrl) &&
      !rawUrl.startsWith("/")
    ) {
      const resolved = resolveLocalImage(rawUrl, currentNotePath);
      if (resolved) {
        node.url = resolved;
      }
    }
    return;
  }

  if (SKIP_MDAST_TYPES.has(node.type)) return;

  if (node.type === "blockquote") {
    transformCallout(node);
  }

  if (!Array.isArray(node.children)) return;

  const nextChildren = [];
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    const anchorReplacement = processBlockIdParagraph(child);
    if (anchorReplacement) {
      nextChildren.push(anchorReplacement);
      continue;
    }
    if (child.type === "text" && typeof child.value === "string" && child.value.includes("[[")) {
      if (child.value.includes("]]")) {
        nextChildren.push(...buildWikiNodes(child.value, headingInfo, currentNotePath));
        continue;
      }
      // Reassemble wikilinks split by inlineMath (e.g. [[#阈值 $F_{ST}$ 分析]])
      let combined = child.value;
      let endIdx = -1;
      for (let j = i + 1; j < node.children.length; j++) {
        const sib = node.children[j];
        if (sib.type === "text" && typeof sib.value === "string") {
          combined += sib.value;
          if (sib.value.includes("]]")) {
            endIdx = j;
            break;
          }
        } else if (sib.type === "inlineMath") {
          combined += `$${sib.value || ""}$`;
        } else {
          break;
        }
      }
      if (endIdx !== -1) {
        nextChildren.push(...buildWikiNodes(combined, headingInfo, currentNotePath));
        i = endIdx;
        continue;
      }
    }
    walkMdast(child, headingInfo, currentNotePath);
    nextChildren.push(child);
  }
  node.children = nextChildren;

  if (HIGHLIGHT_CONTAINER_TYPES.has(node.type)) {
    node.children = splitHighlightTokens(node.children);
  }
}

export function remarkObsidianCompat() {
  const prevParser = this.parser;
  if (typeof prevParser === "function") {
    this.parser = function obsidianPreParser(doc, file) {
      return prevParser.call(this, preprocessObsidianMarkdown(doc), file);
    };
  }
  return (tree, file) => {
    const headingInfo = collectHeadingSlugs(tree);
    walkMdast(tree, headingInfo, getVFileAbsPath(file));
  };
}

const MATH_ALPHA_RANGES = [
  [0x1d400, 0x1d419, 0x41],
  [0x1d41a, 0x1d433, 0x61],
  [0x1d434, 0x1d44d, 0x41],
  [0x1d44e, 0x1d467, 0x61],
  [0x1d468, 0x1d481, 0x41],
  [0x1d482, 0x1d49b, 0x61],
  [0x1d5a0, 0x1d5b9, 0x41],
  [0x1d5ba, 0x1d5d3, 0x61],
  [0x1d5d4, 0x1d5ed, 0x41],
  [0x1d5ee, 0x1d607, 0x61],
  [0x1d608, 0x1d621, 0x41],
  [0x1d622, 0x1d63b, 0x61],
  [0x1d63c, 0x1d655, 0x41],
  [0x1d656, 0x1d66f, 0x61],
  [0x1d670, 0x1d689, 0x41],
  [0x1d68a, 0x1d6a3, 0x61],
];

function normalizeTex(tex, isInline) {
  let out = String(tex)
    .replace(/\\(begin|end)\{flalign(\*?)\}/g, "\\$1{align$2}")
    .replace(/\\(begin|end)\{eqnarray(\*?)\}/g, "\\$1{align$2}")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/\u2212/g, "-")
    .replace(/\u210e/g, "h");

  if (isInline) {
    out = out
      .replace(/\\(begin|end)\{align\*?\}/g, "\\$1{aligned}")
      .replace(/\\(begin|end)\{gather\*?\}/g, "\\$1{gathered}");
  }

  let mapped = "";
  for (const ch of out) {
    const cp = ch.codePointAt(0);
    let replacement = ch;
    for (const [start, end, asciiStart] of MATH_ALPHA_RANGES) {
      if (cp >= start && cp <= end) {
        replacement = String.fromCharCode(asciiStart + (cp - start));
        break;
      }
    }
    mapped += replacement;
  }
  return mapped;
}

export function remarkMathCompat() {
  return (tree) => {
    const walk = (node) => {
      if (!node || typeof node !== "object") return;
      if (node.type === "math" || node.type === "inlineMath") {
        const next = normalizeTex(node.value || "", node.type === "inlineMath");
        if (next !== node.value) {
          node.value = next;
          const first = node.data?.hChildren?.[0];
          if (first) {
            if (typeof first.value === "string") {
              first.value = next;
            } else if (first.children?.[0] && typeof first.children[0].value === "string") {
              first.children[0].value = next;
            }
          }
        }
        return;
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) walk(child);
      }
    };
    walk(tree);
  };
}

function applyObsidianImageSize(props, { preserveNaturalDimensions = false } = {}) {
  const rawAlt = typeof props.alt === "string" ? props.alt : "";
  if (!rawAlt) return;

  const sizeOnly = IMG_SIZE_ONLY_RE.exec(rawAlt);
  if (sizeOnly) {
    const [, w, h] = sizeOnly;
    props.alt = "";
    if (!preserveNaturalDimensions) {
      props.width = w;
      if (h) props.height = h;
    }
    props.style = `max-width: min(100%, ${w}px); height: auto;`;
    return;
  }

  const withAlt = IMG_SIZE_WITH_ALT_RE.exec(rawAlt);
  if (withAlt) {
    const [, label, w, h] = withAlt;
    props.alt = label.trim();
    if (!preserveNaturalDimensions) {
      props.width = w;
      if (h) props.height = h;
    }
    props.style = `max-width: min(100%, ${w}px); height: auto;`;
  }
}

function sanitizeHastProperties(props) {
  if (!props) return;
  for (const key of Object.keys(props)) {
    if (/^on[a-z]/i.test(key)) {
      delete props[key];
      continue;
    }
    if (URL_ATTRS.has(key) && typeof props[key] === "string") {
      const normalized = props[key].replace(/[\s\u0000-\u001f]+/g, "");
      if (UNSAFE_URL_RE.test(normalized)) {
        delete props[key];
      }
    }
  }
}

function extractHastHeadingTexts(node) {
  const texParts = [];
  const plainParts = [];
  const visit = (n, inMathml, inHtmlMath, inAnnotation) => {
    if (!n) return;
    if (n.type === "text" && typeof n.value === "string") {
      if (!inMathml) plainParts.push(n.value);
      if (inAnnotation || (!inMathml && !inHtmlMath)) texParts.push(n.value);
      return;
    }
    if (n.type !== "element") return;
    const cls = n.properties?.className;
    const hasCls = (name) => (Array.isArray(cls) ? cls.includes(name) : cls === name);
    if (n.tagName === "annotation") {
      const annText = (n.children || []).map((c) => c.value || "").join("");
      texParts.push(`$${annText}$`);
      return;
    }
    const nextMathml = inMathml || hasCls("katex-mathml");
    const nextHtmlMath = inHtmlMath || hasCls("katex-html");
    for (const c of n.children || []) visit(c, nextMathml, nextHtmlMath, inAnnotation);
  };
  visit(node, false, false, false);
  const normalizeKey = (s) => s.replace(/[\s$]+/g, "").toLowerCase();
  return {
    keys: [
      texParts.join("").trim().toLowerCase(),
      plainParts.join("").trim().toLowerCase(),
      normalizeKey(texParts.join("")),
      normalizeKey(plainParts.join("")),
    ].filter(Boolean),
  };
}

function collectActualHeadingIds(tree) {
  const Slugger = getGithubSlugger();
  const slugger = new Slugger();
  const map = new Map();
  const extractAllText = (n) => {
    if (!n) return "";
    if (n.type === "text" && typeof n.value === "string") return n.value;
    if (Array.isArray(n.children)) return n.children.map(extractAllText).join("");
    return "";
  };
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (n.type === "element" && /^h[1-6]$/.test(n.tagName)) {
      const id = n.properties?.id ? String(n.properties.id) : slugger.slug(extractAllText(n));
      const { keys } = extractHastHeadingTexts(n);
      for (const k of keys) {
        if (!map.has(k)) map.set(k, id);
      }
    }
    for (const c of n.children || []) walk(c);
  };
  walk(tree);
  return map;
}

function sanitizeRawHtml(raw) {
  let out = raw
    .replace(/<(script|object|embed)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?(script|object|embed)\b[^>]*>/gi, "");
  // Strip inline event handlers (on*=...) and unsafe URL schemes inside raw HTML opening tags
  out = out.replace(/<([a-zA-Z][a-zA-Z0-9._:-]*)(\s[^>]*?)?>/g, (full, tag, attrs) => {
    if (!attrs) return full;
    let cleaned = attrs.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    cleaned = cleaned.replace(
      /\s+(href|src|xlink:href|action|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
      (m, name, dq, sq, bare) => {
        const val = (dq ?? sq ?? bare ?? "").replace(/[\s\u0000-\u001f]+/g, "");
        return UNSAFE_URL_RE.test(val) ? "" : m;
      },
    );
    return `<${tag}${cleaned}>`;
  });
  return out;
}

function hasHastClass(cls, name) {
  if (Array.isArray(cls)) return cls.includes(name);
  if (typeof cls === "string") return cls.split(/\s+/).includes(name);
  return false;
}

function walkHast(node, headingIdMap, state) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node.children)) {
    node.children = node.children.filter(
      (child) => !(child.type === "element" && DANGEROUS_ELEMENTS.has(child.tagName)),
    );
  }

  if (node.type === "raw" && typeof node.value === "string") {
    node.value = sanitizeRawHtml(node.value);
    return;
  }

  if (node.type === "element") {
    sanitizeHastProperties(node.properties);
    if (node.tagName === "a" && typeof node.properties?.["data-heading-target"] === "string") {
      const rawTarget = node.properties["data-heading-target"].trim().toLowerCase();
      const compactTarget = rawTarget.replace(/[\s$]+/g, "");
      const actualId = headingIdMap.get(rawTarget) || headingIdMap.get(compactTarget);
      if (actualId) node.properties.href = `#${actualId}`;
      delete node.properties["data-heading-target"];
    }
    if (node.tagName === "img") {
      node.properties = node.properties || {};
      node.properties.loading = "lazy";
      node.properties.decoding = "async";

      const src = typeof node.properties.src === "string" ? node.properties.src.trim() : "";
      const isExternal = /^https?:\/\//i.test(src);
      const isLocalAstroImage = Boolean(src) && !isExternal && !src.startsWith("/") && !/^data:/i.test(src);
      applyObsidianImageSize(node.properties, { preserveNaturalDimensions: isLocalAstroImage });

      if (isExternal && state.externalImageOrigins.size < 2) {
        try {
          state.externalImageOrigins.add(new URL(src).origin);
        } catch {
          // Ignore malformed URLs
        }
      }

      const dims = src ? state.imageDimensionsMap.get(src) : undefined;
      if (dims && dims.w > 0 && dims.h > 0) {
        const hasWidth =
          node.properties.width !== undefined &&
          node.properties.width !== null &&
          node.properties.width !== "";
        const hasHeight =
          node.properties.height !== undefined &&
          node.properties.height !== null &&
          node.properties.height !== "";
        if (!hasWidth && !hasHeight) {
          node.properties.width = dims.w;
          node.properties.height = dims.h;
        } else if (hasWidth && !hasHeight) {
          const widthNum = Number(node.properties.width);
          if (Number.isFinite(widthNum) && widthNum > 0) {
            node.properties.height = Math.max(1, Math.round((widthNum * dims.h) / dims.w));
          }
        }
      }
    }
    const cls = node.properties?.className;
    if (
      hasHastClass(cls, "katex") ||
      hasHastClass(cls, "katex-mathml") ||
      hasHastClass(cls, "katex-display")
    ) {
      state.hasKatex = true;
    }
    const isKatexMathml = node.tagName === "span" && hasHastClass(cls, "katex-mathml");
    if (isKatexMathml) {
      node.properties = node.properties || {};
      node.properties["data-pagefind-ignore"] = "";
    }
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      walkHast(child, headingIdMap, state);
    }
  }
}

export function rehypeExternalImages() {
  return (tree, file) => {
    const headingIdMap = collectActualHeadingIds(tree);
    const state = {
      hasKatex: false,
      externalImageOrigins: new Set(),
      imageDimensionsMap: getImageDimensionsMap(),
    };
    walkHast(tree, headingIdMap, state);
    if (file?.data?.astro?.frontmatter) {
      file.data.astro.frontmatter._hasKatex = state.hasKatex;
      file.data.astro.frontmatter._preconnectOrigins = [...state.externalImageOrigins];
    }
  };
}
