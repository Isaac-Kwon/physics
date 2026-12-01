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
const MOVED = /\/(?:ko|en|it)\/(?:explanations\/|(?!contents\/)[^/]+\/[^/]+\/)$/;

export default defineConfig({
  site: 'https://isaac-kwon.github.io',
  base: '/physics',
  trailingSlash: 'always',
  output: 'static',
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
