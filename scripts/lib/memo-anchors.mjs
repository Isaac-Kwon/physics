// Memo anchors in topic / explainer MDX (src/lib/remark-memo-anchors.mjs): which blocks need one, which have one.
//
// A block needs a marker `{/* @m:<id> */}` on the line before it when it can be (part of) a slide:
//   - every block directly in the page or directly in a <Layer> (paragraphs, headings, lists, figures, scenes, …);
//   - every <Step> and <GalleryItem>, wherever it is.
// Layers themselves are not marked (their id is already permanent).
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import remarkMath from 'remark-math';
import { MARKER } from '../../src/lib/remark-memo-anchors.mjs';

const SKIP = new Set(['mdxjsEsm', 'thematicBreak', 'yaml', 'html', 'definition']);
const ALWAYS = new Set(['Step', 'GalleryItem']);

/** Offset where the MDX body starts (after the frontmatter). */
export function bodyStart(src) {
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(src);
  return m ? m[0].length : 0;
}

/**
 * @returns {{ ids: string[], missing: { offset: number, line: number, what: string }[] }}
 *   ids: marker ids in order (repeats included); missing: blocks without a marker (offset = start of their line).
 */
export function scanAnchors(src) {
  const start = bodyStart(src);
  const body = src.slice(start);
  const tree = unified().use(remarkParse).use(remarkMdx).use(remarkMath).parse(body);
  const ids = [];
  const missing = [];
  const need = (node, prev) => {
    const m = prev?.type === 'mdxFlowExpression' ? MARKER.exec(prev.value) : null;
    if (m) return;
    const off = node.position.start.offset;
    const lineStart = body.lastIndexOf('\n', off - 1) + 1;
    const what = node.type.startsWith('mdxJsx') ? `<${node.name}>` : node.type;
    missing.push({ offset: start + lineStart, line: node.position.start.line + src.slice(0, start).split('\n').length - 1, what });
  };
  const walk = (node, direct, wrapperPrev) => {
    const kids = node.children ?? [];
    // `<Step>text</Step>` on one line is an inline element in a paragraph of its own: the marker is the paragraph's
    // previous sibling (src/lib/remark-memo-anchors.mjs looks through the same wrapper)
    const alone = node.type === 'paragraph' && kids.filter((k) => !(k.type === 'text' && !k.value.trim())).length === 1;
    kids.forEach((k, i) => {
      if (k.type === 'mdxFlowExpression') {
        const m = MARKER.exec(k.value);
        if (m) ids.push(m[1]);
        return;
      }
      if (SKIP.has(k.type)) return;
      const isLayer = k.type === 'mdxJsxFlowElement' && k.name === 'Layer';
      const prev = alone ? wrapperPrev : kids[i - 1];
      if (!isLayer && (direct || (k.type.startsWith('mdxJsx') && ALWAYS.has(k.name)))) need(k, prev);
      walk(k, isLayer, kids[i - 1]);
    });
  };
  walk(tree, true);
  return { ids, missing };
}

const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
export function newId(taken) {
  for (;;) {
    let id = '';
    for (let i = 0; i < 5; i++) id += CHARS[Math.floor(Math.random() * CHARS.length)];
    if (!taken.has(id)) {
      taken.add(id);
      return id;
    }
  }
}

/**
 * Source with a marker added before every block that has none: on its own line, indented like the block, with a
 * blank line before and after (so it can never join a paragraph above or below it).
 */
export function addAnchors(src, taken = new Set()) {
  const { ids, missing } = scanAnchors(src);
  for (const id of ids) taken.add(id); // ids must be unique across all files: a topic page embeds its explainers
  let out = src;
  for (const { offset } of [...missing].sort((a, b) => b.offset - a.offset)) {
    const indent = /^[ \t]*/.exec(out.slice(offset))[0];
    const prevLine = out.slice(out.lastIndexOf('\n', offset - 2) + 1, offset - 1);
    const before = offset > 0 && prevLine.trim() ? '\n' : '';
    out = `${out.slice(0, offset)}${before}${indent}{/* @m:${newId(taken)} */}\n\n${out.slice(offset)}`;
  }
  return { src: out, added: missing.length };
}
