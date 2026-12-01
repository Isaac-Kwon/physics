// Adds a permanent memo anchor `{/* @m:<id> */}` before every block of the topic and explainer MDX that has none
// (scripts/lib/memo-anchors.mjs, src/lib/remark-memo-anchors.mjs). Existing markers are never changed: they are what
// saved memos point to. Run it after adding new blocks; check-content fails while a block has no marker.
//
//   node scripts/memo-ids.mjs           list what is missing
//   node scripts/memo-ids.mjs --write   add the missing markers
import fs from 'node:fs';
import path from 'node:path';
import { addAnchors, scanAnchors } from './lib/memo-anchors.mjs';

export const MDX_DIRS = ['src/content/topics', 'src/content/explainers'];
export function mdxFiles() {
  const out = [];
  for (const d of MDX_DIRS)
    for (const sub of fs.readdirSync(d, { withFileTypes: true }))
      if (sub.isDirectory() || !sub.isFile())
        for (const f of fs.readdirSync(path.join(d, sub.name)))
          if (f.endsWith('.mdx')) out.push(path.posix.join(d, sub.name, f));
  return out;
}

if (path.basename(process.argv[1] ?? '') === 'memo-ids.mjs') {
  const write = process.argv.includes('--write');
  let total = 0;
  // every id in use anywhere: new ones must differ from all of them (a topic page embeds its explainers)
  const taken = new Set(mdxFiles().flatMap((f) => scanAnchors(fs.readFileSync(f, 'utf8')).ids));
  for (const f of mdxFiles()) {
    const src = fs.readFileSync(f, 'utf8');
    const { missing } = scanAnchors(src);
    if (!missing.length) continue;
    total += missing.length;
    if (write) {
      const r = addAnchors(src, taken);
      fs.writeFileSync(f, r.src);
      const left = scanAnchors(r.src).missing.length;
      console.log(`${f}: +${r.added}${left ? `  (${left} still missing!)` : ''}`);
    } else console.log(`${f}: ${missing.length} without a marker (${missing.slice(0, 3).map((m) => `${m.what}@${m.line}`).join(', ')}…)`);
  }
  console.log(`${total} block(s) ${write ? 'marked' : 'without a marker'}`);
}
