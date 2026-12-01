// Validates content consistency before build (PLAN §2.5, §4.2). Errors → exit 1; warnings/info do not fail.
import { existsSync } from 'node:fs';
import { parse } from 'yaml';
import { scanAnchors } from './lib/memo-anchors.mjs';
import { mdxFiles } from './memo-ids.mjs';
import { p, read, listDirs, listFiles, loadTopicRegistry, loadSceneIds, loadConnections, splitFrontmatter, scanComponents } from './lib/registry.mjs';

const errors = [];
const warnings = [];
const infos = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const info = (m) => infos.push(m);

const { LANGS, PRIMER_IDS, TOPICS } = loadTopicRegistry();
const sceneIds = loadSceneIds();
const conn = loadConnections();
const links = conn.links ?? [];
const linkIds = new Set(links.map((l) => l.id));
const rel = (f) => f.replace(/\\/g, '/');

// ---- glossary ------------------------------------------------------------------------------
const glossaryIds = new Set();
const gdir = p('src/content/glossary');
for (const file of listFiles(gdir, '.yaml')) {
  const where = `glossary/${file}`;
  let doc;
  try {
    doc = parse(read(`${gdir}/${file}`));
  } catch (e) {
    err(`${where}: invalid YAML (${e.message.split('\n')[0]})`);
    continue;
  }
  const stem = file.replace(/\.yaml$/, '');
  glossaryIds.add(stem);
  if (!doc || doc.id !== stem) err(`${where}: id "${doc?.id}" must equal filename "${stem}"`);
  for (const l of LANGS) {
    if (!doc?.[l]?.term) err(`${where}: missing ${l}.term`);
    if (!doc?.[l]?.definition) err(`${where}: missing ${l}.definition`);
  }
}

// ---- connections.yaml ----------------------------------------------------------------------
const seenLink = new Set();
const checkAnchor = (a, where) => {
  const m = /^([a-z0-9-]+)#([a-z0-9-]+)$/.exec(String(a));
  if (!m) return err(`connections.yaml: ${where}: bad anchor "${a}" (expected topic#layer)`);
  const t = TOPICS[m[1]];
  if (!t) return err(`connections.yaml: ${where}: unknown topic "${m[1]}" in "${a}"`);
  if (!t.layers.includes(m[2])) err(`connections.yaml: ${where}: topic "${m[1]}" has no layer "${m[2]}" (layers: ${t.layers.join(', ')})`);
};
for (const l of links) {
  const w = `link "${l.id}"`;
  if (seenLink.has(l.id)) err(`connections.yaml: duplicate link id "${l.id}"`);
  seenLink.add(l.id);
  checkAnchor(l.from, `${w} from`);
  checkAnchor(l.to, `${w} to`);
  for (const lang of LANGS) if (!l.reason?.[lang]?.trim()) err(`connections.yaml: ${w}: missing reason.${lang}`);
  const dest = TOPICS[String(l.to).split('#')[0]];
  if (dest && !dest.released) info(`link "${l.id}" points to unreleased topic "${dest.id}" (renders as coming soon)`);
}
const seenPrimer = new Set();
for (const pr of conn.primers ?? []) {
  if (!PRIMER_IDS.includes(pr.id)) err(`connections.yaml: primer "${pr.id}" is not in PRIMER_IDS`);
  if (seenPrimer.has(pr.id)) err(`connections.yaml: duplicate primer "${pr.id}"`);
  seenPrimer.add(pr.id);
  if (pr.origin) checkAnchor(pr.origin, `primer "${pr.id}" origin`);
  for (const u of pr.usedBy ?? []) checkAnchor(u, `primer "${pr.id}" usedBy`);
}

// ---- explainers (PLAN §10 B1) ----------------------------------------------------------------
// src/content/explainers/<slug>/<lang>.mdx = one 3D experiment/detector block, rendered in its topic page by
// <Explainer id="slug" /> and on its own page (/<lang>/contents/<slug>/). Without `layer` it is index-only (PLAN §10
// B21): own page and index only, and it must not appear in any topic page. For the topic checks below, each
// <Explainer> is replaced by the body of the explainer in the same language, so the en/ko/it scene/step comparison
// still covers every step.
const xdir = p('src/content/explainers');
const explainers = {}; // slug → lang → { data, body }
for (const dir of listDirs(xdir)) {
  for (const file of listFiles(`${xdir}/${dir}`, '.mdx')) {
    const lang = file.replace(/\.mdx$/, '');
    const where = `explainers/${dir}/${file}`;
    if (!LANGS.includes(lang)) {
      err(`${where}: "${lang}" is not a supported language (${LANGS.join(', ')})`);
      continue;
    }
    const { data, body } = splitFrontmatter(read(`${xdir}/${dir}/${file}`));
    if (!data) {
      err(`${where}: missing or malformed frontmatter`);
      continue;
    }
    if (data.explainer !== dir) err(`${where}: frontmatter explainer "${data.explainer}" != folder "${dir}"`);
    if (data.lang !== lang) err(`${where}: frontmatter lang "${data.lang}" != "${lang}"`);
    if (!TOPICS[data.topic]) err(`${where}: unknown topic "${data.topic}"`);
    else if (data.layer !== undefined && !TOPICS[data.topic].layers.includes(data.layer)) err(`${where}: topic "${data.topic}" has no layer "${data.layer}"`);
    if (data.layer === undefined && data.leading) err(`${where}: "leading" needs a layer (an index-only explainer has no place in a topic page)`);
    for (const k of ['title', 'summary']) if (!String(data[k] ?? '').trim()) err(`${where}: missing ${k}`);
    const blocks = scanComponents(body).filter((u) => u.comp === 'Scene' || u.comp === 'Walkthrough');
    if (blocks.length !== 1) err(`${where}: must hold exactly one <Walkthrough> or <Scene> block (found ${blocks.length})`);
    else if (blocks[0].value !== data.scene) err(`${where}: frontmatter scene "${data.scene}" != block scene "${blocks[0].value}"`);
    if (/<(Layer|Explainer)\b/.test(body)) err(`${where}: an explainer cannot contain <Layer> or <Explainer>`);
    (explainers[dir] ??= {})[lang] = { data, body, where };
  }
  for (const l of LANGS) if (!explainers[dir]?.[l]) (l === 'en' ? err : warn)(`explainers/${dir}: no ${l}.mdx`);
  const en = explainers[dir]?.en?.data;
  if (en) for (const l of LANGS) {
    const x = explainers[dir]?.[l]?.data;
    if (x && (x.topic !== en.topic || x.layer !== en.layer || x.scene !== en.scene || !!x.leading !== !!en.leading))
      err(`explainers/${dir}/${l}.mdx: topic/layer/scene/leading differ from en.mdx`);
  }
}
const explainerUse = {}; // "slug/lang" → [{ topic, layer }]
/** Replace <Explainer id="x" /> by the explainer body of that language (en fallback); record where it is used. */
function expandExplainers(body, lang, topic, where) {
  let layer = null;
  return body.replace(/<Layer id="([^"]+)"|<Explainer\b([^>]*?)\/>/g, (m, layerId, attrs) => {
    if (layerId) {
      layer = layerId;
      return m;
    }
    const id = /\bid="([^"]+)"/.exec(attrs)?.[1];
    const x = id && (explainers[id]?.[lang] ?? explainers[id]?.en);
    if (!x) {
      err(`${where}: <Explainer id="${id}"> has no src/content/explainers/${id}/${lang}.mdx`);
      return '';
    }
    (explainerUse[`${id}/${lang}`] ??= []).push({ topic, layer });
    return x.body;
  });
}

// ---- topic MDX -----------------------------------------------------------------------------
const topicsDir = p('src/content/topics');
const unknownScenes = new Set();
for (const topicDir of listDirs(topicsDir)) {
  const def = TOPICS[topicDir];
  if (!def) {
    err(`content/topics/${topicDir}/: unknown topic (not in src/data/topics.ts)`);
    continue;
  }
  const sigs = {}; // lang → [tokens]
  for (const file of listFiles(`${topicsDir}/${topicDir}`, '.mdx')) {
    const lang = file.replace(/\.mdx$/, '');
    const where = `topics/${topicDir}/${file}`;
    if (!LANGS.includes(lang)) {
      err(`${where}: "${lang}" is not a supported language (${LANGS.join(', ')})`);
      continue;
    }
    const { data, body: rawBody } = splitFrontmatter(read(`${topicsDir}/${topicDir}/${file}`));
    if (!data) {
      err(`${where}: missing or malformed frontmatter`);
      continue;
    }
    const body = expandExplainers(rawBody, lang, topicDir, where);
    if (data.topic !== topicDir) err(`${where}: frontmatter topic "${data.topic}" != path topic "${topicDir}"`);
    if (data.lang !== lang) err(`${where}: frontmatter lang "${data.lang}" != path lang "${lang}"`);
    const fmLayers = (data.layers ?? []).map((x) => x.id);
    if (fmLayers.join() !== def.layers.join()) err(`${where}: frontmatter layers [${fmLayers.join(', ')}] != registry [${def.layers.join(', ')}]`);

    const used = scanComponents(body);
    const bodyLayers = used.filter((u) => u.comp === 'Layer').map((u) => u.value);
    for (const id of bodyLayers) if (!def.layers.includes(id)) err(`${where}: <Layer id="${id}"> is not a layer of ${topicDir}`);
    const order = bodyLayers.filter((id) => def.layers.includes(id));
    const expected = def.layers.filter((id) => order.includes(id));
    if (order.join() !== expected.join()) err(`${where}: <Layer> order [${order.join(', ')}] differs from registry order [${expected.join(', ')}]`);
    const dupes = bodyLayers.filter((id, i) => bodyLayers.indexOf(id) !== i);
    if (dupes.length) err(`${where}: duplicate <Layer id> ${[...new Set(dupes)].join(', ')}`);
    const missing = def.layers.filter((id) => !bodyLayers.includes(id));
    if (missing.length) (data.draft === false ? err : warn)(`${where}: layers without <Layer> section: ${missing.join(', ')}`);

    for (const u of used) {
      if (u.value == null) {
        if (u.comp !== 'Step' && u.comp !== 'Term') warn(`${where}: <${u.comp}> without its id attribute`);
        continue;
      }
      if (u.comp === 'Bridge' && !linkIds.has(u.value)) err(`${where}: <Bridge id="${u.value}"> not found in connections.yaml`);
      if (u.comp === 'Primer' && !PRIMER_IDS.includes(u.value)) err(`${where}: <Primer id="${u.value}"> is not a known primer id`);
      if ((u.comp === 'Scene' || u.comp === 'Walkthrough') && !sceneIds.has(u.value)) unknownScenes.add(`${u.value} (${where})`);
      if (u.comp === 'Term' && !glossaryIds.has(u.value)) warn(`${where}: <Term id="${u.value}"> has no glossary entry`);
    }
    sigs[lang] = used.filter((u) => ['Layer', 'Scene', 'Walkthrough', 'Step', 'Widget'].includes(u.comp)).map((u) => `${u.comp}:${u.value ?? ''}`);
  }

  // cross-language consistency (PLAN §4.2)
  const present = Object.keys(sigs);
  for (const l of LANGS) if (!present.includes(l)) warn(`topics/${topicDir}: no ${l}.mdx yet`);
  const master = present.includes('en') ? 'en' : present[0];
  for (const l of present) {
    if (l === master) continue;
    const a = sigs[master];
    const b = sigs[l];
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (a[i] !== b[i]) {
        err(`topics/${topicDir}: ${l}.mdx scene/step sequence differs from ${master}.mdx at item ${i + 1}: ${master}=${a[i] ?? '(end)'} vs ${l}=${b[i] ?? '(end)'}`);
        break;
      }
    }
  }
}
for (const [slug, byLang] of Object.entries(explainers)) {
  for (const [lang, x] of Object.entries(byLang)) {
    const uses = explainerUse[`${slug}/${lang}`] ?? [];
    if (x.data.layer === undefined) {
      for (const u of uses) err(`${x.where}: index-only (no layer), but used in ${u.topic}#${u.layer} — add layer: ${u.layer} to the frontmatter of every language, or remove the <Explainer>`);
      continue;
    }
    if (uses.length !== 1) err(`${x.where}: used ${uses.length} times in topics/${x.data.topic}/${lang}.mdx (must be exactly once)`);
    for (const u of uses) if (u.topic !== x.data.topic || u.layer !== x.data.layer) err(`${x.where}: used in ${u.topic}#${u.layer}, but frontmatter says ${x.data.topic}#${x.data.layer}`);
  }
}
for (const s of unknownScenes) warn(`scene not registered in src/scenes/registry.ts: ${s}`);

// ---- primers -------------------------------------------------------------------------------
const pdir = p('src/content/primers');
for (const dir of listDirs(pdir)) {
  if (!PRIMER_IDS.includes(dir)) err(`content/primers/${dir}/: not a known primer id`);
  for (const file of listFiles(`${pdir}/${dir}`, '.mdx')) {
    const lang = file.replace(/\.mdx$/, '');
    const where = `primers/${dir}/${file}`;
    const { data } = splitFrontmatter(read(`${pdir}/${dir}/${file}`));
    if (!data) err(`${where}: missing or malformed frontmatter`);
    else {
      if (data.primer !== dir) err(`${where}: frontmatter primer "${data.primer}" != "${dir}"`);
      if (data.lang !== lang) err(`${where}: frontmatter lang "${data.lang}" != "${lang}"`);
    }
  }
  if (!existsSync(`${pdir}/${dir}/en.mdx`) && listFiles(`${pdir}/${dir}`, '.mdx').length) warn(`primers/${dir}: has no en.mdx (en is the fallback)`);
}
for (const id of PRIMER_IDS) if (!existsSync(`${pdir}/${id}/en.mdx`)) info(`primer "${id}" has no en.mdx yet (renders a placeholder)`);

// ---- memo anchors (src/lib/remark-memo-anchors.mjs) -----------------------------------------
// Saved memos point to these ids: every slide block needs one, and an id may appear only once in all files (a topic
// page embeds its explainers). A copied block keeps its marker: delete the copy's marker and run the script.
const anchorAt = new Map();
for (const f of mdxFiles()) {
  const { ids, missing } = scanAnchors(read(f));
  if (missing.length)
    err(`${f}: ${missing.length} block(s) without a memo anchor (first: ${missing[0].what} at line ${missing[0].line}) — run node scripts/memo-ids.mjs --write`);
  for (const id of ids) {
    if (anchorAt.has(id)) err(`${f}: memo anchor @m:${id} is also in ${anchorAt.get(id)} — delete the copy's marker and run node scripts/memo-ids.mjs --write`);
    else anchorAt.set(id, f);
  }
}

// ---- report --------------------------------------------------------------------------------
for (const m of infos) console.log(`  info  ${m}`);
for (const m of warnings) console.warn(`  warn  ${m}`);
for (const m of errors) console.error(`  ERROR ${m}`);
console.log(`[check-content] ${errors.length} error(s), ${warnings.length} warning(s), ${infos.length} info`);
process.exit(errors.length ? 1 : 0);
