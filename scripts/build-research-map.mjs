import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import siteConfig from '../site.config.mjs';
import { parseBibFile, reconcileInMemory } from './research-map/classify.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const eqIndex = token.indexOf('=');
    if (eqIndex !== -1) {
      const key = token.slice(2, eqIndex);
      args[key] = token.slice(eqIndex + 1);
    } else {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next;
        i += 1;
      } else {
        args[key] = 'true';
      }
    }
  }
  return args;
}

function chooseLayout(requestedLayout, themeCount) {
  const normalized = String(requestedLayout || 'auto').trim().toLowerCase();
  if (normalized === 'auto') {
    if (themeCount <= 1) return 'bubbles';
    if (themeCount <= 3) return 'overlap';
    return 'network';
  }
  if (normalized === 'overlap' && themeCount > 3) {
    return 'network';
  }
  if (normalized === 'bubbles' || normalized === 'overlap' || normalized === 'network') {
    return normalized;
  }
  return themeCount <= 1 ? 'bubbles' : themeCount <= 3 ? 'overlap' : 'network';
}

function resolveEsbuild() {
  const astroPkgPath = realpathSync(path.resolve(__dirname, '../node_modules/astro/package.json'));
  const reqAstro = createRequire(astroPkgPath);
  const vitePkgPath = realpathSync(reqAstro.resolve('vite/package.json'));
  const reqVite = createRequire(vitePkgPath);
  return reqVite('esbuild');
}

function minifyResearchMap(outPath) {
  let source = readFileSync(outPath, 'utf-8');
  const firstNewline = source.indexOf('\n');
  const firstLine = firstNewline === -1 ? '' : source.slice(0, firstNewline).trim();
  const licenseLine = /^\/\/\s*research-map\b.*\(MIT License\)/.test(firstLine)
    ? firstLine
    : '';

  let esbuild = null;
  try {
    esbuild = resolveEsbuild();
  } catch {
    esbuild = null;
  }

  source = source.replace(/,\s*CSS\s*=\s*("(?:\\.|[^"\\])*");/, (match, cssLiteral) => {
    try {
      const rawCss = JSON.parse(cssLiteral);
      let minCss;
      if (esbuild) {
        minCss = esbuild.transformSync(rawCss, { loader: 'css', minify: true }).code.trim();
      } else {
        minCss = rawCss
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\s+/g, ' ')
          .replace(/\s*([{}:;,>+~])\s*/g, '$1')
          .replace(/;}/g, '}')
          .trim();
      }
      return `,CSS=${JSON.stringify(minCss)};`;
    } catch {
      return match;
    }
  });

  if (esbuild) {
    try {
      const { code } = esbuild.transformSync(source, {
        loader: 'js',
        minify: true,
        legalComments: 'none',
      });
      const output = licenseLine ? `${licenseLine}\n${code}` : code;
      writeFileSync(outPath, output, 'utf-8');
      return;
    } catch {
      // Fall back to CSS-minified source if JS minification fails
    }
  }

  writeFileSync(outPath, source, 'utf-8');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const researchMapCfg = {
    enabled: true,
    layout: 'auto',
    timeline: 'beside',
    filterLabel: 'Species:',
    ...(siteConfig.publications?.researchMap || {}),
  };

  const bibPath = path.resolve(process.cwd(), args.bib || 'src/data/publications.bib');
  const mapPath = path.resolve(process.cwd(), args.map || 'src/data/research-map.json');
  const outPath = path.resolve(process.cwd(), args.out || 'public/research-map.js');

  const writePlaceholder = () => {
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, '// research-map disabled or no publications\n', 'utf-8');
  };

  if (researchMapCfg.enabled === false) {
    writePlaceholder();
    console.log(`[research-map] disabled -> ${outPath}`);
    return;
  }

  const bibContent = existsSync(bibPath) ? readFileSync(bibPath, 'utf-8') : '';
  const bibPapers = parseBibFile(bibContent);
  if (bibPapers.length === 0) {
    writePlaceholder();
    console.log(`[research-map] no publications -> ${outPath}`);
    return;
  }

  let rawMapData = { version: 1, themes: [], papers: {} };
  if (existsSync(mapPath)) {
    rawMapData = JSON.parse(readFileSync(mapPath, 'utf-8'));
  }

  const reconciled = reconcileInMemory(bibPapers, rawMapData);

  const primaryByTheme = new Map();
  const alsoByTheme = new Map();
  for (const bibPaper of bibPapers) {
    const meta = reconciled.papers[bibPaper.key];
    if (!meta) continue;
    if (!primaryByTheme.has(meta.theme)) primaryByTheme.set(meta.theme, []);
    primaryByTheme.get(meta.theme).push(bibPaper.key);
    for (const sec of meta.also || []) {
      if (!alsoByTheme.has(sec)) alsoByTheme.set(sec, []);
      alsoByTheme.get(sec).push(bibPaper.key);
    }
  }

  const activeThemes = reconciled.themes.filter((t) => (primaryByTheme.get(t.id) || []).length > 0);
  const effectiveLayout = chooseLayout(args.layout || researchMapCfg.layout, activeThemes.length);
  const activeThemeIds = new Set(activeThemes.map((t) => t.id));

  const papersPayload = bibPapers.map((p) => {
    const meta = reconciled.papers[p.key];
    const where = Array.isArray(meta?.where) ? meta.where : [];
    return {
      key: p.key,
      title: p.title,
      authors: p.authors,
      year: p.year || '',
      venue: p.venue,
      url: p.url || (p.doi ? `https://doi.org/${p.doi}` : ''),
      abstract: meta?.abstract || '',
      label: meta?.label || '',
      where,
    };
  });

  const themesPayload = activeThemes.map((t) => {
    const themeEntry = {
      id: t.id,
      name: t.name,
      color: t.color,
      papers: primaryByTheme.get(t.id) || [],
    };
    if (effectiveLayout !== 'bubbles') {
      const also = (alsoByTheme.get(t.id) || []).filter((k) => {
        const primary = reconciled.papers[k]?.theme;
        return primary && primary !== t.id && activeThemeIds.has(primary);
      });
      if (also.length > 0) {
        themeEntry.also = also;
      }
    }
    return themeEntry;
  });

  const hasAnyWhere = papersPayload.some((p) => p.where.length > 0);
  const tdoc = {
    layout: effectiveLayout,
    timeline: researchMapCfg.timeline || 'beside',
    themes: themesPayload,
    ...(hasAnyWhere ? { where: 'all' } : {}),
  };

  const payload = {
    pdoc: {
      name: siteConfig.profile?.name || '',
      papers: papersPayload,
    },
    tdoc,
    whereLabel: researchMapCfg.filterLabel || 'Species:',
  };

  const vendorScript = path.resolve(__dirname, 'research-map/vendor_build.py');
  const tmpFile = path.join(
    os.tmpdir(),
    `research-map-${process.pid}-${randomBytes(6).toString('hex')}.json`,
  );

  try {
    writeFileSync(tmpFile, JSON.stringify(payload), 'utf-8');
    execFileSync('python3', [vendorScript, '--input-json', tmpFile, '--out-js', outPath], {
      stdio: 'inherit',
    });
    minifyResearchMap(outPath);
  } finally {
    try {
      unlinkSync(tmpFile);
    } catch {
      // Ignore temp cleanup failure
    }
  }
}

main();
