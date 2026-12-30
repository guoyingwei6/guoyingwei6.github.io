import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const katexDistDir = path.join(rootDir, "node_modules", "katex", "dist");
const katexCssPath = path.join(katexDistDir, "katex-swap.min.css");
const katexFontsDir = path.join(katexDistDir, "fonts");

const outDir = path.join(rootDir, "public", "katex");
const outCssPath = path.join(outDir, "katex.min.css");
const outFontsDir = path.join(outDir, "fonts");

function main() {
  const rawCss = readFileSync(katexCssPath, "utf-8");

  const css = rawCss
    .replace(/,url\(fonts\/[^)]+\.woff\)\s*format\("woff"\)/g, "")
    .replace(/,url\(fonts\/[^)]+\.ttf\)\s*format\("truetype"\)/g, "");

  if (
    /format\("woff"\)/.test(css) ||
    /format\("truetype"\)/.test(css) ||
    /\.woff(?!2)/.test(css) ||
    /\.ttf\b/.test(css)
  ) {
    throw new Error(
      "[prepare-katex] Unexpected stray .woff or .ttf reference remained in CSS.",
    );
  }
  if (/src:\s*,/.test(css) || /,,/.test(css)) {
    throw new Error("[prepare-katex] Malformed @font-face src comma detected.");
  }

  rmSync(outFontsDir, { recursive: true, force: true });
  mkdirSync(outFontsDir, { recursive: true });

  const woff2Files = readdirSync(katexFontsDir)
    .filter((name) => name.endsWith(".woff2"))
    .sort();

  for (const file of woff2Files) {
    copyFileSync(path.join(katexFontsDir, file), path.join(outFontsDir, file));
  }

  writeFileSync(outCssPath, css, "utf-8");

  console.log(
    `[prepare-katex] wrote ${path.relative(rootDir, outCssPath)} (${css.length} bytes) and ${woff2Files.length} woff2 fonts`,
  );
}

main();
