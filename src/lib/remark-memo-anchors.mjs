/**
 * Memo anchors: `{/* @m:k3x9 *\/}` on its own line before a block of a topic / explainer MDX gives that block a
 * permanent id, rendered as `data-m="k3x9"` on the block's element. Memos (src/lib/memo.ts) are saved against it, so
 * a memo stays with its block when the text is rewritten, content is added before it, or slides regroup on another
 * screen. The ids are random, not derived from the text; scripts/memo-ids.mjs adds them to blocks that have none,
 * and scripts/check-content.mjs reports missing or repeated ones.
 *
 * Markdown blocks get the attribute directly; components (Step, Figure, Scene, …) receive a `data-m` prop and put it
 * on their root element.
 */
export const MARKER = /^\s*\/\*\s*@m:([a-z0-9]+)\s*\*\/\s*$/;

export default function remarkMemoAnchors() {
  return (tree) => {
    const walk = (node) => {
      const kids = node.children;
      if (!kids) return;
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        const m = k.type === 'mdxFlowExpression' ? MARKER.exec(k.value) : null;
        if (!m) continue;
        const next = kids[i + 1];
        kids.splice(i, 1);
        i--;
        if (!next) continue;
        // `<Step>text</Step>` on one line: an inline element alone in a paragraph (MDX drops that paragraph)
        const inner = next.type === 'paragraph' ? next.children.filter((c) => !(c.type === 'text' && !c.value.trim())) : [];
        const el = next.type === 'mdxJsxFlowElement' ? next : inner.length === 1 && inner[0].type === 'mdxJsxTextElement' ? inner[0] : null;
        if (el) el.attributes.push({ type: 'mdxJsxAttribute', name: 'data-m', value: m[1] });
        else {
          next.data ??= {};
          next.data.hProperties = { ...next.data.hProperties, 'data-m': m[1] };
        }
      }
      kids.forEach(walk);
    };
    walk(tree);
  };
}
