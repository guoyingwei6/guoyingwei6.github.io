# Performance & Stability Notes

**Date:** 2026-12-30  
**Commit:** `cbe6b68`

Summary of the full-site performance, caching, accessibility, and sync-resilience optimization pass.

## Measured Impact (Before vs. After)

| Metric | Before | After |
| :--- | :--- | :--- |
| Homepage LCP (CDN) | `498 ms` (`418 ms` render delay) | `224 ms` (`157 ms` render delay; `116 ms` local preview) |
| Global render-blocking CSS | `537.3 KB` raw (`104.6 KB` br / `214.2 KB` gz) | `33.6 KB` raw (`7.9 KB` br / `7.7 KB` gz) |
| Build output (`dist/`) | `31 MB` / `1,332` files | `4.89 MB` / `317` files |
| Complex note initial requests | `101` (54 CJK font slices + 36 eager Mermaid chunks) | `15` (0 CJK font slices, 0 eager Mermaid chunks) |
| Main-thread forced reflows (`ForcedReflow`) | `66–80 ms` | `0 ms` |
| Homepage avatar payload | `31.5 KB` single JPG | `1.1–2.2 KB` responsive AVIF (`96w` / `192w`) |
| Research Map bundle | `73.0 KB` raw (`22.4 KB` br) | `47.7 KB` raw (`16.7 KB` br) with content-hash `?v=<hash>` |
| Static asset cache TTL (`/_astro/*`, `/katex/*`) | `4 h` | `1 year immutable` |
| Mobile Lighthouse (Homepage & math/Mermaid note) | Accessibility `99` / Agentic Browsing `0` | `100 / 100 / 100 / 100` |

## Architecture & Implemented Optimizations

### Fonts & Critical CSS
- Removed bundled `@fontsource/noto-sans-sc` (404 `@font-face` blocks and `12.6 MB` of legacy `.woff` files) in favor of native OS CJK UI fonts (`PingFang SC`, `Hiragino Sans GB`, `Microsoft YaHei UI`, `Microsoft YaHei`, `Noto Sans CJK SC`). This also eliminated the accidental CJK font slice download triggered by the right arrow glyph (`→`, `U+2192`) on English-only pages.
- Kept variable fonts `DM Sans` and `Lilex` (`woff2` only) and preloaded the Latin `DM Sans Variable` `.woff2` in `src/layouts/BaseLayout.astro` to flatten the CSS-to-font waterfall.
- Extracted `.woff2`-only `katex-swap.min.css` and its 20 font files into `public/katex/` via `scripts/prepare-katex.mjs`, loading it only on notes that actually render math formulas.

### Scalable Images & Zero CLS
- Kept external image hosting decoupled from `dist/` (`0 MB` added to static deploys) so the site scales to 100k+ images without hitting static host size or file-count limits.
- Added zero-dependency `scripts/sync-image-dimensions.mjs`, which scans published notes and probes newly added external image URLs using HTTP `Range: bytes=0-65535` header reads (parsing PNG, GIF, WebP, and JPEG headers with a safe fallback for oversized JPEG headers). Results are cached in `src/data/image-dimensions.json`, requiring `0` network requests for known URLs.
- Injected explicit `width` and `height` attributes and non-CORS `<link rel="preconnect">` hints (up to 2 origins per note) in `src/lib/obsidian-markdown.mjs`.
- Added automatic local image attachment resolution in `src/lib/obsidian-markdown.mjs` and `src/content.config.ts` for Obsidian embeds (`![[image.png]]`) and relative Markdown links under `src/content/notes/` (or `src/assets/`), routing them through Astro's WebP optimization with natural `width`/`height` preserved and gracefully skipping missing embeds—leaving external `https://` image URLs untouched.
- Switched the homepage avatar in `src/pages/index.astro` to Astro `<Picture>` generating responsive `avif` and `webp` sources (`96w`, `192w`, `288w`).
- Removed an outlier note that embedded `324 KB` of inline Base64 JPEG data inside Markdown (`358.8 KB` single HTML document).

### Navigation, Rendering & UX
- Enabled Astro `prefetch: { prefetchAll: true, defaultStrategy: "hover" }` in `astro.config.mjs` for near-instant internal navigation.
- Replaced synchronous `window.scrollY` checks and `scroll` listeners in `src/components/Header.astro` with a zero-reflow `IntersectionObserver` sentinel at the document start, and enlarged mobile header icon tap targets to `36×36 px`.
- Throttled table-of-contents scroll tracking in `src/pages/notes/[slug].astro` via `requestAnimationFrame`.
- Deferred Mermaid initialization in `src/pages/notes/[slug].astro` behind an `IntersectionObserver` (`rootMargin: "400px 0px"`) and added `role="img"` / `aria-label="Diagram"` to rendered SVGs without an accessible name.
- Moved code-block copy-button enhancement out of `src/layouts/BaseLayout.astro` into `src/pages/notes/[slug].astro` (short-circuiting when no code blocks exist), and fixed `<html lang>` on non-English notes (`zh-CN` vs. `en`).
- Added hover/focus prewarming for Pagefind (`src/components/SearchModal.astro`) and the Research Map bundle (`src/pages/publications.astro`), plus `ArrowDown` / `ArrowUp` / `Enter` keyboard selection in the search modal.
- Added a zero-dependency native `<dialog>` image lightbox in `src/pages/notes/[slug].astro` (`0` extra initial requests, click-outside / `Esc` dismissal, and full-width vertical scrolling for tall figures).
- Minified `public/research-map.js` and its embedded CSS in `scripts/build-research-map.mjs`, and appended a build-time SHA-256 `?v=<hash>` query string for safe cache busting.

### Caching, Security & Sync Resilience
- Added `public/_headers` setting `Cache-Control: public, max-age=31536000, immutable` for `/_astro/*` and `/katex/*`, `stale-while-revalidate` caching for `/pagefind/*` and `/research-map.js`, plus `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`.
- Wrapped `mailto:` links in literal `<!--email_off-->` / `<!--/email_off-->` comments in `src/pages/index.astro` (using a JSX expression `set:html={...}` so Astro preserves raw comments) to prevent Cloudflare from rewriting HTML and injecting blocking `email-decode.min.js`.
- Added exponential backoff retries (`429` / `5xx` and timeouts, honoring numeric `Retry-After` headers capped at `15 s`) and `Promise.allSettled` partial-source fallback in `scripts/sync-publications.mjs` and `scripts/research-map/classify.mjs`.
- Added `git pull --rebase origin main` before `git push` in `.github/workflows/sync-publications.yml`.
- Capped frontmatter manifest reads in `src/content.config.ts` and `src/lib/obsidian-markdown.mjs` to the first `8 KB` of each Markdown file.

## Recommended CDN & Image-Upload Settings

- **Cache Rule for Custom Image Host**: In Cloudflare **Caching -> Cache Rules**, match your image-host hostname, set **Eligible for cache**, set **Edge TTL** to ignore origin and cache for `1 month` (or `1 year` if supported on your plan), and set **Browser TTL** to override origin with `1 year` (safe when uploaded filenames include unique timestamps).
- **Browser Cache TTL**: In Cloudflare **Caching -> Configuration**, set **Browser Cache TTL** to `Respect Existing Headers` so `public/_headers` immutable lifetimes are preserved.
- **Email Address Obfuscation**: In Cloudflare **Security -> Settings** (filter by `Client-side abuse`), turn off **Email Address Obfuscation** to avoid HTML rewriting and `email-decode.min.js` injection across subdomains.
- **Image Uploads**: Convert screenshots and figures to **WebP** before upload at quality `88–90` with resizing disabled to keep scientific plots and small text sharp while reducing file size by roughly `50%–70%` compared to PNG (skip `gif` and `svg`).
