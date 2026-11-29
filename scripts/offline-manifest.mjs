// Astro integration: after `astro build`, write dist/offline-manifest.json — the list of files an installed
// copy (PWA) downloads, with a content hash per file and one version id for the whole build.
// The page compares this file with the copy saved on the device (src/lib/offline.ts); nothing updates by itself.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MANIFEST_NAME = 'offline-manifest.json';
// A few bytes ({version, built, bytes}): what every page fetches, now and then, to tell whether an update exists.
export const VERSION_NAME = 'offline-version.json';
// Not saved offline: the service worker itself, these two files, sitemaps, and the .ttf/.woff font fallbacks
// (every browser that runs a service worker uses the .woff2 files listed first in each @font-face).
const SKIP = (rel) => rel === 'sw.js' || rel === MANIFEST_NAME || rel === VERSION_NAME || /\.(xml|map|ttf|woff)$/i.test(rel);

async function walk(dir, root = dir, out = []) {
  for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) await walk(abs, root, out);
    else out.push(path.relative(root, abs).split(path.sep).join('/'));
  }
  return out;
}

export async function writeOfflineManifest(outDir) {
  const rels = (await walk(outDir)).filter((r) => !SKIP(r)).sort();
  const files = [];
  let bytes = 0;
  for (const rel of rels) {
    const buf = await fs.readFile(path.join(outDir, rel));
    files.push([rel, createHash('sha256').update(buf).digest('hex').slice(0, 16), buf.length]);
    bytes += buf.length;
  }
  const version = createHash('sha256')
    .update(files.map((f) => f.join(' ')).join('\n'))
    .digest('hex')
    .slice(0, 12);
  const manifest = { version, built: new Date().toISOString(), bytes, files };
  await fs.writeFile(path.join(outDir, MANIFEST_NAME), JSON.stringify(manifest));
  await fs.writeFile(path.join(outDir, VERSION_NAME), JSON.stringify({ version, built: manifest.built, bytes }));
  return manifest;
}

export default function offlineManifest() {
  return {
    name: 'offline-manifest',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const m = await writeOfflineManifest(fileURLToPath(dir));
        logger.info(`${MANIFEST_NAME}: version ${m.version}, ${m.files.length} files, ${(m.bytes / 1e6).toFixed(1)} MB`);
      },
    },
  };
}
