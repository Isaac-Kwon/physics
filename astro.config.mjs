// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import svelte from '@astrojs/svelte';
import sitemap from '@astrojs/sitemap';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkDisplayMath from './src/lib/remark-display-math.mjs';
import remarkMemoAnchors from './src/lib/remark-memo-anchors.mjs';
import offlineManifest from './scripts/offline-manifest.mjs';

// Pages that only forward an old address (src/components/ui/Moved.astro, PLAN §10 B21): /<lang>/explanations/ and
// /<lang>/<topic>/<slug>/. The only other two-segment pages are /<lang>/contents/<slug>/.
/** Stylesheets: fixed name (see `build` below). Fonts and other files: name + content hash, as Astro does. */
const assetFileNames = (/** @type {{ names?: string[] }} */ a) => {
  const name = a.names?.[0] ?? '';
  if (!name.endsWith('.css')) return '_astro/[name].[hash][extname]';
  return `_astro/${name.split('@_@')[0].replace(/\.css$/, '')}.css`; // "@_@astro": Astro's internal page-name marker
};

const MOVED =/\/(?:ko|en|it)\/(?:explanations\/|(?!contents\/)[^/]+\/[^/]+\/)$/;

export default defineConfig({
  site: 'https://isaac-kwon.github.io',
  base: '/physics',
  trailingSlash: 'always',
  output: 'static',
  // Small updates for the installed copy (src/lib/offline.ts re-downloads every file whose bytes changed):
  //  - CSS always in shared files, never copied into each page (inlining repeated ~6 kB per page, 3 MB in all);
  //  - the files pages point to (entry scripts, stylesheets) keep a fixed name. With content hashes in those names,
  //    one changed line in a shared module renamed them and so changed all ~600 pages. Chunks they import keep their
  //    hash. Freshness: GitHub Pages serves everything with max-age=600 and an ETag, hashed or not.
  //    Astro's own naming (node_modules/astro/dist/core/build/vite-build-config.js) is replaced in both places CSS and
  //    entries are written: page CSS in the prerender build (top-level options), scripts and island CSS in the client.
  build: { inlineStylesheets: 'never' },
  vite: {
    build: { rolldownOptions: { output: { assetFileNames } } },
    environments: { client: { build: { rolldownOptions: { output: { entryFileNames: '_astro/[name].js', assetFileNames } } } } },
  },
  i18n: {
    locales: ['ko', 'en', 'it'],
    defaultLocale: 'en', // PLAN §8 D1
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false },
  },
  markdown: {
    remarkPlugins: [remarkMath, remarkDisplayMath, remarkMemoAnchors],
    rehypePlugins: [rehypeKatex],
  },
  integrations: [
    mdx(),
    svelte(),
    sitemap({ filter: (page) => !page.endsWith('/memo/') && !MOVED.test(page), i18n: { defaultLocale: 'en', locales: { ko: 'ko-KR', en: 'en-US', it: 'it-IT' } } }),
    offlineManifest(), // last: hashes the finished dist/ (PWA offline copy)
  ],
});
