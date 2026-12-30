import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..");
const NOTES_ROOT = path.join(REPO_ROOT, "src/content/notes");
const OUTPUT_PATH = path.join(REPO_ROOT, "src/data/image-dimensions.json");

const CONCURRENCY = 6;
const RANGE_BYTES = 65536;
const MAX_FULL_BYTES = 10 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 10000;
const MAX_RETRIES = 2;
const USER_AGENT = "academic-homepage-image-probe";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
  0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function listMarkdownFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) listMarkdownFiles(full, out);
    else if (ent.isFile() && /\.md$/i.test(ent.name)) out.push(full);
  }
  return out;
}

function isUnpublished(raw) {
  const normalized = raw.startsWith("\uFEFF") ? raw.slice(1) : raw;
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(normalized);
  if (!match) return false;
  const fm = match[1];
  const line = /^[ \t]*site_publish[ \t]*:[ \t]*(.*)$/m.exec(fm);
  if (!line) return false;
  let value = line[1].trim();
  if (
    (value.startsWith('"') && value.includes('"', 1)) ||
    (value.startsWith("'") && value.includes("'", 1))
  ) {
    const quote = value[0];
    const endIdx = value.indexOf(quote, 1);
    value = value.slice(1, endIdx).trim();
  } else {
    value = value.replace(/[ \t]+#.*$/, "").trim();
  }
  return value.toLowerCase() === "false";
}

function stripFrontmatter(raw) {
  const normalized = raw.startsWith("\uFEFF") ? raw.slice(1) : raw;
  const match = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(normalized);
  return match ? normalized.slice(match[0].length) : normalized;
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/gi, "&")
    .replace(/&#38;/g, "&")
    .replace(/&#x26;/gi, "&");
}

function extractMarkdownImageUrls(text, out) {
  let i = 0;
  while (i < text.length) {
    const marker = text.indexOf("![", i);
    if (marker === -1) break;

    // Parse alt text allowing escaped chars and balanced brackets
    let j = marker + 2;
    let altDepth = 1;
    while (j < text.length && altDepth > 0) {
      if (text[j] === "\\" && j + 1 < text.length) {
        j += 2;
        continue;
      }
      if (text[j] === "[") altDepth++;
      else if (text[j] === "]") altDepth--;
      j++;
    }
    if (altDepth !== 0 || text[j] !== "(") {
      i = marker + 2;
      continue;
    }

    j++; // skip '('
    while (j < text.length && (text[j] === " " || text[j] === "\t" || text[j] === "\r" || text[j] === "\n")) {
      j++;
    }

    let url = "";
    if (text[j] === "<") {
      const endAngle = text.indexOf(">", j + 1);
      if (endAngle !== -1) {
        url = text.slice(j + 1, endAngle).trim();
        j = endAngle + 1;
      }
    } else {
      const start = j;
      let parenDepth = 0;
      while (j < text.length) {
        const ch = text[j];
        if (ch === "\\" && j + 1 < text.length) {
          j += 2;
          continue;
        }
        if (ch === "(") {
          parenDepth++;
        } else if (ch === ")") {
          if (parenDepth === 0) break;
          parenDepth--;
        } else if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
          break;
        }
        j++;
      }
      url = text.slice(start, j).trim();
    }

    if (/^https?:\/\//i.test(url)) {
      out.add(url);
    }
    i = Math.max(j, marker + 2);
  }
}

function extractHtmlImageUrls(text, out) {
  const imgTagRe = /<img\b[^>]*>/gi;
  const srcAttrRe = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
  let tagMatch;
  while ((tagMatch = imgTagRe.exec(text)) !== null) {
    const srcMatch = srcAttrRe.exec(tagMatch[0]);
    if (!srcMatch) continue;
    const rawUrl = (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? "").trim();
    const url = decodeHtmlEntities(rawUrl);
    if (/^https?:\/\//i.test(url)) {
      out.add(url);
    }
  }
}

function stripFencedCodeBlocks(body) {
  const lines = body.split(/\r?\n/);
  const out = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  for (const line of lines) {
    const stripped = line.replace(/^[ \t]*(?:>[ \t]*)*/, "");
    if (inFence) {
      if (new RegExp(`^${fenceChar}{${fenceLen},}[ \\t]*$`).test(stripped)) {
        inFence = false;
      }
      continue;
    }
    const open = /^(`{3,}|~{3,})(.*)$/.exec(stripped);
    if (open && !(open[1][0] === "`" && open[2].includes("`"))) {
      inFence = true;
      fenceChar = open[1][0];
      fenceLen = open[1].length;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

function collectNoteImageUrls() {
  const files = listMarkdownFiles(NOTES_ROOT).sort();
  const urls = new Set();
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    if (isUnpublished(raw)) continue;
    const body = stripFencedCodeBlocks(stripFrontmatter(raw));
    extractMarkdownImageUrls(body, urls);
    extractHtmlImageUrls(body, urls);
  }
  return [...urls].sort();
}

function isValidDims(w, h) {
  return Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0;
}

function parseImageDimensions(buf) {
  if (!buf || buf.length < 10) return { dims: null, needMore: true };

  // PNG
  if (buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    if (buf.length < 24) return { dims: null, needMore: true };
    if (buf.toString("ascii", 12, 16) !== "IHDR") return { dims: null, needMore: false };
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    return { dims: isValidDims(w, h) ? { w, h } : null, needMore: false };
  }

  // GIF
  const gifHeader = buf.toString("ascii", 0, 6);
  if (gifHeader === "GIF87a" || gifHeader === "GIF89a") {
    const w = buf.readUInt16LE(6);
    const h = buf.readUInt16LE(8);
    return { dims: isValidDims(w, h) ? { w, h } : null, needMore: false };
  }

  // WebP
  if (
    buf.length >= 16 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    const chunkType = buf.toString("ascii", 12, 16);
    if (chunkType === "VP8 ") {
      if (buf.length < 30) return { dims: null, needMore: true };
      if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) {
        return { dims: null, needMore: false };
      }
      const w = buf.readUInt16LE(26) & 0x3fff;
      const h = buf.readUInt16LE(28) & 0x3fff;
      return { dims: isValidDims(w, h) ? { w, h } : null, needMore: false };
    }
    if (chunkType === "VP8L") {
      if (buf.length < 25) return { dims: null, needMore: true };
      if (buf[20] !== 0x2f) return { dims: null, needMore: false };
      const bits = buf.readUInt32LE(21);
      const w = (bits & 0x3fff) + 1;
      const h = ((bits >>> 14) & 0x3fff) + 1;
      return { dims: isValidDims(w, h) ? { w, h } : null, needMore: false };
    }
    if (chunkType === "VP8X") {
      if (buf.length < 30) return { dims: null, needMore: true };
      const w = buf.readUIntLE(24, 3) + 1;
      const h = buf.readUIntLE(27, 3) + 1;
      return { dims: isValidDims(w, h) ? { w, h } : null, needMore: false };
    }
    return { dims: null, needMore: false };
  }

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let pos = 2;
    while (pos < buf.length) {
      while (pos < buf.length && buf[pos] !== 0xff) pos++;
      while (pos + 1 < buf.length && buf[pos + 1] === 0xff) pos++;
      if (pos + 1 >= buf.length) return { dims: null, needMore: true };

      const marker = buf[pos + 1];
      // Standalone markers without a length field (and stuffed 0x00 bytes)
      if (
        marker === 0x00 ||
        marker === 0x01 ||
        marker === 0xd8 ||
        (marker >= 0xd0 && marker <= 0xd7)
      ) {
        pos += 2;
        continue;
      }
      // EOI or SOS before SOF means no dimensions are available in headers
      if (marker === 0xd9 || marker === 0xda) {
        return { dims: null, needMore: false };
      }

      if (JPEG_SOF_MARKERS.has(marker)) {
        if (pos + 9 > buf.length) return { dims: null, needMore: true };
        const h = buf.readUInt16BE(pos + 5);
        const w = buf.readUInt16BE(pos + 7);
        return { dims: isValidDims(w, h) ? { w, h } : null, needMore: false };
      }

      if (pos + 4 > buf.length) return { dims: null, needMore: true };
      const segLen = buf.readUInt16BE(pos + 2);
      if (segLen < 2) return { dims: null, needMore: false };
      pos += 2 + segLen;
    }
    return { dims: null, needMore: true };
  }

  // Unknown format; if very short, wait for more bytes only if likely RIFF/WebP
  if (buf.length < 16 && buf.toString("ascii", 0, 4) === "RIFF") {
    return { dims: null, needMore: true };
  }
  return { dims: null, needMore: false };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, headers) {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const res = await fetch(url, {
      headers,
      redirect: "follow",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
      await res.body?.cancel().catch(() => {});
      if (attempt < MAX_RETRIES) {
        const retryAfter = res.headers.get("retry-after");
        const parsedSec = retryAfter && /^\d+$/.test(retryAfter.trim()) ? Number(retryAfter.trim()) : null;
        const delayMs = parsedSec !== null
          ? Math.min(Math.max(parsedSec * 1000, 250), 5000)
          : 400 * 2 ** attempt;
        await sleep(delayMs);
        continue;
      }
    }
    return res;
  }
  throw new Error("Exhausted retries");
}

async function readUpToBytes(res, maxBytes, tryParseEarly = false) {
  if (!res.body) {
    const arr = new Uint8Array(await res.arrayBuffer());
    const sliced = arr.byteLength > maxBytes ? arr.subarray(0, maxBytes) : arr;
    return { buffer: Buffer.from(sliced), truncated: arr.byteLength > maxBytes, earlyDims: null };
  }

  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;
  let nextParseAt = RANGE_BYTES;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const remaining = maxBytes - total;
      if (value.byteLength >= remaining) {
        chunks.push(Buffer.from(value.buffer, value.byteOffset, remaining));
        total += remaining;
        truncated = value.byteLength > remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      total += value.byteLength;

      if (tryParseEarly && total >= nextParseAt) {
        const combined = Buffer.concat(chunks, total);
        const parsed = parseImageDimensions(combined);
        if (parsed.dims) {
          await reader.cancel().catch(() => {});
          return { buffer: combined, truncated: true, earlyDims: parsed.dims };
        }
        if (!parsed.needMore) {
          await reader.cancel().catch(() => {});
          return { buffer: combined, truncated: true, earlyDims: null };
        }
        nextParseAt = total + RANGE_BYTES;
      }
    }
  } finally {
    reader.releaseLock();
  }

  return { buffer: Buffer.concat(chunks, total), truncated, earlyDims: null };
}

async function probeImageDimensions(url) {
  const rangeRes = await fetchWithRetry(url, {
    Range: `bytes=0-${RANGE_BYTES - 1}`,
    "User-Agent": USER_AGENT,
  });

  if (!rangeRes.ok) {
    await rangeRes.body?.cancel().catch(() => {});
    throw new Error(`HTTP ${rangeRes.status}`);
  }

  const { buffer: headBuf, truncated: headTruncated } = await readUpToBytes(rangeRes, RANGE_BYTES, false);
  const firstPass = parseImageDimensions(headBuf);
  if (firstPass.dims) return firstPass.dims;

  const isJpeg = headBuf.length >= 2 && headBuf[0] === 0xff && headBuf[1] === 0xd8;
  const moreAvailable = rangeRes.status === 206 || headTruncated;
  if (!isJpeg || !firstPass.needMore || !moreAvailable) {
    return null;
  }

  // Fallback once to a full GET (capped at 10 MB) when JPEG SOF sits past 64 KB
  const fullRes = await fetchWithRetry(url, { "User-Agent": USER_AGENT });
  if (!fullRes.ok) {
    await fullRes.body?.cancel().catch(() => {});
    throw new Error(`Full GET HTTP ${fullRes.status}`);
  }

  const { buffer: fullBuf, earlyDims } = await readUpToBytes(fullRes, MAX_FULL_BYTES, true);
  if (earlyDims) return earlyDims;
  return parseImageDimensions(fullBuf).dims;
}

function loadExistingDimensions() {
  if (!fs.existsSync(OUTPUT_PATH)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(OUTPUT_PATH, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out = {};
    for (const [url, dims] of Object.entries(parsed)) {
      if (dims && typeof dims === "object" && isValidDims(dims.w, dims.h)) {
        out[url] = { w: dims.w, h: dims.h };
      }
    }
    return out;
  } catch (err) {
    console.warn(`[sync-image-dimensions] Ignoring invalid ${OUTPUT_PATH}: ${err.message}`);
    return {};
  }
}

function writeSortedDimensions(dimsMap) {
  const sorted = {};
  for (const key of Object.keys(dimsMap).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    sorted[key] = dimsMap[key];
  }
  const nextJson = JSON.stringify(sorted, null, 2) + "\n";
  const prevJson = fs.existsSync(OUTPUT_PATH) ? fs.readFileSync(OUTPUT_PATH, "utf8") : null;
  if (prevJson === nextJson) return false;
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, nextJson, "utf8");
  return true;
}

async function main() {
  const dims = loadExistingDimensions();
  const discoveredUrls = collectNoteImageUrls();
  const pending = discoveredUrls.filter((url) => !(url in dims));

  let fetchedCount = 0;
  let warnCount = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < pending.length) {
      const idx = cursor++;
      const url = pending[idx];
      try {
        const result = await probeImageDimensions(url);
        if (result) {
          dims[url] = result;
          fetchedCount++;
        } else {
          warnCount++;
          console.warn(`[sync-image-dimensions] Could not parse dimensions for ${url}`);
        }
      } catch (err) {
        warnCount++;
        console.warn(`[sync-image-dimensions] Failed to probe ${url}: ${err?.message ?? err}`);
      }
    }
  }

  if (pending.length > 0) {
    const workerCount = Math.min(CONCURRENCY, pending.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  const changed = writeSortedDimensions(dims);
  const indexedCount = Object.keys(dims).length;
  console.log(
    `[sync-image-dimensions] discovered=${discoveredUrls.length} pending=${pending.length} fetched=${fetchedCount} warnings=${warnCount} total_indexed=${indexedCount} updated=${changed}`,
  );
}

main().catch((err) => {
  console.warn(`[sync-image-dimensions] Unexpected error: ${err?.message ?? err}`);
});
