// Checks the built site (after `astro build`). Errors → exit 1; warnings do not fail.
//
//   node scripts/check-dist.mjs [dir]          checks one build (default: dist)
//   node scripts/check-dist.mjs --same A B     two builds of the same source must be byte-identical
//
// One build:
//   - every local file a page, script or stylesheet refers to exists (src/href/srcset/poster in HTML, imports and
//     preload lists in _astro/*.js, url() in _astro/*.css). A missing one is a broken page for readers.
//   - inside each page: no id twice, and aria-controls / aria-describedby / aria-labelledby / for point to an id
//     that is there (the Deeper, Primer and Term ids, src/lib/page-uid.ts).
//   - offline-manifest.json lists exactly the files on disk, with their sizes (the installed copy, src/lib/offline.ts).
// --same: a build must not differ from itself. Anything random in the output (ids, timestamps) changes those pages
//   on every deploy, and every installed copy re-downloads them.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE = '/physics/';
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

function walk(dir, root = dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(abs, root, out);
    else out.push(path.relative(root, abs).split(path.sep).join('/'));
  }
  return out;
}

function finish(tag) {
  for (const m of warnings.slice(0, 50)) console.warn(`  warn  ${m}`);
  if (warnings.length > 50) console.warn(`  warn  … ${warnings.length - 50} more`);
  for (const m of errors.slice(0, 100)) console.error(`  ERROR ${m}`);
  if (errors.length > 100) console.error(`  ERROR … ${errors.length - 100} more`);
  console.log(`[check-dist] ${tag}: ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(errors.length ? 1 : 0);
}

// ---- --same A B ------------------------------------------------------------------------------------------
if (process.argv[2] === '--same') {
  const [a, b] = process.argv.slice(3);
  if (!a || !b) {
    console.error('usage: node scripts/check-dist.mjs --same <buildA> <buildB>');
    process.exit(2);
  }
  // The manifest's own "built" time differs by design; compare the files themselves.
  const skip = (rel) => rel === 'offline-manifest.json' || rel === 'offline-version.json';
  const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const fa = new Set(walk(a).filter((r) => !skip(r)));
  const fb = new Set(walk(b).filter((r) => !skip(r)));
  for (const r of fa) if (!fb.has(r)) err(`only in ${a}: ${r}`);
  for (const r of fb) if (!fa.has(r)) err(`only in ${b}: ${r}`);
  for (const r of fa) {
    if (!fb.has(r) || hash(path.join(a, r)) === hash(path.join(b, r))) continue;
    const x = fs.readFileSync(path.join(a, r), 'utf8');
    const y = fs.readFileSync(path.join(b, r), 'utf8');
    let i = 0;
    while (i < x.length && x[i] === y[i]) i++;
    err(`differs: ${r} — first at char ${i}: …${JSON.stringify(x.slice(Math.max(0, i - 40), i + 40))}`);
  }
  finish(`${a} vs ${b}`);
}

// ---- one build -------------------------------------------------------------------------------------------
const dir = process.argv[2] ?? 'dist';
if (!fs.existsSync(dir)) {
  console.error(`[check-dist] no build at ${dir}`);
  process.exit(2);
}
const files = walk(dir);
const onDisk = new Set(files);

/** Site path ("/physics/en/x/", "./a.js" from a file) → file in the build, or null when it is not ours to check. */
function target(ref, fromRel) {
  if (!ref || /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(ref)) return null; // https:, mailto:, data:, #anchor, //host
  let p = ref.split('#')[0].split('?')[0];
  if (!p) return null;
  try {
    p = decodeURIComponent(p);
  } catch {
    /* keep as is */
  }
  if (p.startsWith('/')) {
    if (!p.startsWith(BASE)) return null; // another site on the same origin (e.g. /LabelLoom)
    p = p.slice(BASE.length);
  } else {
    p = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), p));
  }
  if (p === '' || p === '.' || p.endsWith('/')) return `${p === '.' ? '' : p}index.html`;
  return p;
}
const exists = (rel) => onDisk.has(rel) || onDisk.has(`${rel}/index.html`);

const html = files.filter((f) => f.endsWith('.html'));
const ATTR = /\s(src|href|poster|srcset|data-src)="([^"]*)"/g;
const ID_REFS = /\s(aria-controls|aria-describedby|aria-labelledby|for)="([^"]*)"/g;
let refs = 0;
for (const rel of html) {
  const text = fs.readFileSync(path.join(dir, rel), 'utf8');
  // Only real markup: drop inline scripts, styles and comments (their text is not attributes).
  const markup = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => m.slice(0, m.indexOf('>') + 1)).replace(/<!--[\s\S]*?-->/g, '');
  for (const [, attr, value] of markup.matchAll(ATTR)) {
    const list = attr === 'srcset' ? value.split(',').map((s) => s.trim().split(/\s+/)[0]) : [value];
    for (const ref of list) {
      const t = target(ref.replace(/&amp;/g, '&'), rel);
      if (!t) continue;
      refs++;
      if (!exists(t)) err(`${rel}: ${attr}="${ref}" → missing ${t}`);
    }
  }
  const ids = new Map();
  for (const [, id] of markup.matchAll(/\sid="([^"]*)"/g)) ids.set(id, (ids.get(id) ?? 0) + 1);
  for (const [id, n] of ids) if (n > 1) err(`${rel}: id "${id}" used ${n} times`);
  for (const [, attr, value] of markup.matchAll(ID_REFS)) {
    for (const id of value.split(/\s+/).filter(Boolean)) if (!ids.has(id)) err(`${rel}: ${attr}="${id}" points to no element`);
  }
}

// Scripts and stylesheets: their own references to other build files.
const JS_REF = /["'`]((?:\.\.?\/|\/physics\/|_astro\/)[^"'`\s]+?\.(?:js|mjs|css|wasm|woff2?|png|jpe?g|webp|avif|svg|glb|bin|ktx2))["'`]/g;
const CSS_REF = /url\(\s*["']?([^"')]+)["']?\s*\)/g;
for (const rel of files) {
  const isJs = /\.m?js$/.test(rel);
  if (!isJs && !rel.endsWith('.css')) continue;
  if (rel === 'sw.js') continue;
  const text = fs.readFileSync(path.join(dir, rel), 'utf8');
  for (const [, ref] of text.matchAll(isJs ? JS_REF : CSS_REF)) {
    // Vite's preload lists name files from the site root ("_astro/x.js"), imports from the file itself ("./x.js").
    const t = ref.startsWith('_astro/') ? ref : target(ref, rel);
    if (!t) continue;
    refs++;
    if (!exists(t)) err(`${rel}: refers to missing ${t}`);
  }
}

// The installed copy downloads what the manifest lists; it must match the build.
const manifestFile = path.join(dir, 'offline-manifest.json');
if (fs.existsSync(manifestFile)) {
  const m = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const listed = new Set();
  for (const [rel, , size] of m.files) {
    listed.add(rel);
    if (!onDisk.has(rel)) err(`offline-manifest.json lists missing ${rel}`);
    else if (fs.statSync(path.join(dir, rel)).size !== size) err(`offline-manifest.json: size of ${rel} differs`);
  }
  const notSaved = files.filter((r) => !listed.has(r) && /\.(html|js|css|woff2|svg|png|webmanifest)$/.test(r) && r !== 'sw.js');
  for (const r of notSaved) warn(`not in offline-manifest.json (not available offline): ${r}`);
} else {
  warn('no offline-manifest.json (the offline-manifest integration did not run)');
}

finish(`${dir}: ${html.length} pages, ${refs} references`);
