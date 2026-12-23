import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  remarkObsidianCompat,
  remarkMathCompat,
  rehypeExternalImages,
} from "./src/lib/obsidian-markdown.mjs";

export default defineConfig({
  site: process.env.CF_PAGES ? "https://academic.guoyingwei.top" : "https://guoyingwei6.github.io",
  output: "static",
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    smartypants: false,
    shikiConfig: {
      themes: {
        light: "github-light",
        dark: "github-dark",
      },
      wrap: false,
    },
    remarkPlugins: [remarkObsidianCompat, remarkMath, remarkMathCompat],
    rehypePlugins: [[rehypeKatex, { strict: false }], rehypeExternalImages],
  },
});
