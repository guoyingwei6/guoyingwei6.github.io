# Academic Homepage & Technical Notes

Minimalist static academic homepage and technical notes site built with Astro.

## Features

- **Static & Fast**: Built with [Astro 6](https://astro.build), [Tailwind CSS v4](https://tailwindcss.com), and TypeScript.
- **Full-Text Search**: Client-side search powered by [Pagefind](https://pagefind.app) (`/` or `Cmd/Ctrl + K`), lazy-loaded on demand.
- **Obsidian-Compatible Markdown**: Supports KaTeX math, dual-theme Shiki syntax highlighting, callouts, wikilinks, highlights, and on-demand Mermaid diagrams.
- **Automated Publications Sync**: Parses BibTeX (`src/data/publications.bib`) at build time and syncs new DOIs monthly from OpenAlex, ORCID, and CrossRef via GitHub Actions.
- **Interactive Research Map**: Lazy-loaded `List / Map` toggle on Publications with adaptive layouts, linked timeline, species filters, and zero-key auto-evolving themes via GitHub Models with a TF-IDF fallback.
- **Typography & Theming**: Self-hosted fonts (`DM Sans`, `Noto Sans SC`, `Lilex`) with light and dark mode support.

## Project Structure

```text
.
├── astro.config.mjs                 # Astro, Markdown, and site URL config
├── site.config.mjs                  # Single config source for URLs, profile, SEO, footer links, author aliases, and publications sync
├── scripts/
│   ├── build-research-map.mjs       # Build-time research map bundle generator
│   ├── prepare-avatar.mjs           # Crop, compress, and strip EXIF for avatar images
│   ├── research-map/                # Theme classification, layout, and renderer modules
│   └── sync-publications.mjs        # OpenAlex + ORCID -> CrossRef BibTeX sync
├── .github/workflows/
│   ├── deploy.yml                   # GitHub Pages deployment
│   └── sync-publications.yml        # Monthly publications and research map sync workflow
└── src/
    ├── content/notes/               # Markdown notes (published via Obsidian Enveloppe)
    ├── data/                        # publications.bib and research-map.json
    ├── lib/                         # Typed site config, notes routing, BibTeX parser, Obsidian Markdown plugins
    └── pages/                       # Home, Publications, and Notes routes
```

## Local Development

Requires **Node.js `>= 22.22.1`** and **pnpm `10.6.5`**.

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
- Configure the Research Map under `publications.researchMap` in `site.config.mjs` (layout, timeline, filter label, and model). Set `locked: true` in `src/data/research-map.json` to protect manual theme edits from automatic updates.
- Run `pnpm avatar <path-to-image>` to crop, compress, and strip EXIF into `src/assets/avatar.jpg` (or place `avatar.{jpg,jpeg,png,webp,avif}` in `src/assets/`, or set `profile.showAvatar: false` / delete `src/assets/avatar.*` to hide it), and replace `public/favicon.svg`.
- Replace `src/data/publications.bib` and Markdown notes under `src/content/notes/`.

## Content & Deployment

- **Profile & Publications**: Edit `site.config.mjs` and `src/data/publications.bib` (or run `node scripts/sync-publications.mjs --dry-run` to check for new DOIs).
- **Notes**: Add Markdown files under `src/content/notes/` with a valid date (`date`, `mp_publish_date`, `created`, or `updated`). Notes with `site_publish: false` are excluded at build time.
- **Deployment**: Supports static deployment via Cloudflare Pages (`pnpm build` -> `dist`) and GitHub Pages (`.github/workflows/deploy.yml`).

## License

Source code is licensed under the [MIT License](LICENSE). Publication metadata and written content belong to their respective authors and publishers.
