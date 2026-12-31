# Academic Homepage & Technical Notes

Minimalist static academic homepage and technical notes site built with Astro.

## Features

- **Static & Fast**: Built with [Astro 6](https://astro.build), [Tailwind CSS v4](https://tailwindcss.com), and TypeScript.
- **Full-Text Search**: Client-side search powered by [Pagefind](https://pagefind.app) (`/` or `Cmd/Ctrl + K`), lazy-loaded on demand.
- **Obsidian-Compatible Markdown**: Supports KaTeX math, dual-theme Shiki syntax highlighting, callouts, wikilinks, local image embeds (`![[image.png]]`), highlights, and on-demand Mermaid diagrams.
- **Automated Publications Sync**: Parses BibTeX (`src/data/publications.bib`) at build time and syncs new DOIs monthly from OpenAlex, ORCID, and CrossRef via GitHub Actions.
- **Interactive Research Map**: Lazy-loaded `List / Map` toggle on Publications with adaptive layouts, linked timeline, species filters, and fully local auto-evolving topic clustering.
- **Typography & Theming**: Self-hosted variable fonts (`DM Sans`, `Lilex`) with native system CJK fallback, plus light and dark mode support.

## Project Structure

```text
.
├── astro.config.mjs                 # Astro, Markdown, and site URL config
├── site.config.mjs                  # Single config source for URLs, profile, SEO, footer links, author aliases, and publications sync
├── docs/performance.md              # Performance, caching, and stability architecture notes
├── public/_headers                  # Cache-Control and security headers (Cloudflare Pages)
├── scripts/
│   ├── build-research-map.mjs       # Build-time research map bundle generator
│   ├── prepare-avatar.mjs           # Crop, compress, and strip EXIF for avatar images
│   ├── prepare-katex.mjs            # Copy woff2-only KaTeX CSS and fonts into public/katex/
│   ├── research-map/                # Theme classification, layout, and renderer modules
│   ├── sync-image-dimensions.mjs    # Probe external note image dimensions into src/data/
│   └── sync-publications.mjs        # OpenAlex + ORCID -> CrossRef BibTeX sync
├── .github/workflows/
│   ├── deploy.yml                   # GitHub Pages deployment
│   └── sync-publications.yml        # Monthly publications and research map sync workflow
└── src/
    ├── content/notes/               # Markdown notes (published via Obsidian Enveloppe)
    ├── data/                        # publications.bib, research-map.json, and image-dimensions.json
    ├── lib/                         # Typed site config, notes routing, BibTeX parser, Obsidian Markdown plugins
    └── pages/                       # Home, Publications, and Notes routes
```

## Local Development

Requires **Node.js `>= 22.22.1`**, **pnpm `10.6.5`**, and **Python 3** (standard library only; no pip packages required).

```bash
corepack enable
pnpm install --frozen-lockfile

pnpm dev      # Start local dev server (without Pagefind index)
pnpm build    # Build static site and generate Pagefind search index
pnpm preview  # Preview the production build locally (with search)
pnpm map      # Rebuild the research map bundle
```

## Customization

- Edit `site.config.mjs` for site URLs, profile, SEO descriptions, footer links, author aliases, and OpenAlex/ORCID sync IDs.
- Configure the Research Map under `publications.researchMap` in `site.config.mjs` (enabled, layout, timeline, and filter label). Set `locked: true` in `src/data/research-map.json` to protect manual theme edits.
- Run `pnpm avatar <path-to-image>` to crop, compress, and strip EXIF into `src/assets/avatar.jpg` (or place `avatar.{jpg,jpeg,png,webp,avif}` in `src/assets/`, or set `profile.showAvatar: false` / delete `src/assets/avatar.*` to hide it), and replace `public/favicon.svg`.
- Replace `src/data/publications.bib` and Markdown notes under `src/content/notes/`.

## Research Map

- **Lazy UI**: `/publications/` loads the chronological `List` view by default with zero extra JavaScript; clicking `Map` (or visiting `/publications/#map`) lazy-loads `/research-map.js` with a linked timeline, species filter pills, and light/dark theme support.
- **Adaptive Layout**: With `layout: "auto"`, `scripts/build-research-map.mjs` selects `bubbles` for 1 theme, `overlap` for 2–3 themes, and switches to `network` at `>= 4` themes (paired with `timeline: "beside"`).
- **Offline Auto-Evolving Themes**: Monthly syncs fetch abstracts from OpenAlex into `src/data/research-map.json` and classify new papers locally via stemmed TF-IDF similarity and academic keyphrase extraction—automatically growing new themes (up to 6) for new research directions with no external AI APIs or keys that can expire.

## Content & Deployment

- **Profile & Publications**: Edit `site.config.mjs` and `src/data/publications.bib` (or run `node scripts/sync-publications.mjs --dry-run` to check for new DOIs).
- **Notes**: Add Markdown files under `src/content/notes/` with a valid date (`date`, `mp_publish_date`, `created`, or `updated`). Notes with `site_publish: false` are excluded at build time. Both external image URLs and local image attachments under `src/content/notes/` (`![[image.png]]` or relative paths, auto-optimized to WebP by Astro) are supported.
- **Deployment**: Supports static deployment via Cloudflare Pages (`pnpm build` -> `dist`) and GitHub Pages (`.github/workflows/deploy.yml`).
- **Performance & Caching**: See [docs/performance.md](docs/performance.md) for optimization architecture, benchmarks, and recommended CDN settings.

## License

Source code is licensed under the [MIT License](LICENSE); the vendored Research Map layout and renderer in `scripts/research-map/` is adapted from [xuyiqing/research-map](https://github.com/xuyiqing/research-map) (MIT). Publication metadata and written content belong to their respective authors and publishers.
