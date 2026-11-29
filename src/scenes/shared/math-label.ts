/**
 * Canvas2D renderer for a small TeX subset, drawn in KaTeX's fonts (the topic pages load katex.min.css, so the faces
 * KaTeX_Main / KaTeX_Math / KaTeX_AMS exist). Used for math in figure labels (feedback O16).
 *
 *   drawMath(g, '\\sqrt{s_{NN}} = 5.36\\,\\mathrm{TeV}', x, y, { size: 13, align: 'center', baseline: 'middle' });
 *   drawRichLabel(g, 'Collision energy $\\sqrt{s_{NN}}$ (TeV)', x, y, opts);   // plain text + $math$ in one label
 *   await mathFontsReady();   // in async mount() so the first frame already has the KaTeX faces
 *
 * Supported: Latin letters (italic), digits/operators (upright), Greek (\alpha … \omega, \Delta \Lambda \Sigma …),
 * `_x _{…} ^x ^{…}` (nested), `{}^{100}\mathrm{Mo}` prescripts, \mathrm{} \text{} \mathit{}, \sqrt{}, \bar{} \overline{},
 * \frac{}{}, \sim \approx \times \cdot \pm \rightarrow \to \gtrsim \lesssim \le \ge \ne \infty \partial \circ \%,
 * spaces \, \: \; \  \quad. Unknown commands render as their name in upright text (never throws).
 * Colour defaults to the context's current fillStyle; globalAlpha is respected.
 */

// Declares the KaTeX @font-face rules (Vite dedups this with the topic layout's import); fonts are fetched lazily on use.
import 'katex/dist/katex.min.css';

export const SANS_FAMILY = "'Pretendard Variable', 'Inter Variable', system-ui, sans-serif";

export interface MathOpts {
  /** Font size in CSS px (default 12). */
  size?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  baseline?: 'alphabetic' | 'middle' | 'top' | 'bottom';
  /** drawRichLabel only: CSS font-family for the plain-text parts (default FONT_SANS family). */
  family?: string;
  /** drawRichLabel only: CSS font-weight for the plain-text parts. */
  weight?: string | number;
}

export interface MathMetrics {
  width: number;
  height: number;
}

// ---------------------------------------------------------------- fonts

const FALLBACK = ", 'Times New Roman', Times, serif";
let fontsPromise: Promise<void> | null = null;

/** Resolves once the KaTeX faces are loaded (or loading failed / no document). Safe to call repeatedly. */
export function mathFontsReady(): Promise<void> {
  if (fontsPromise) return fontsPromise;
  if (typeof document === 'undefined' || !document.fonts) return (fontsPromise = Promise.resolve());
  const specs = ['16px KaTeX_Main', 'italic 16px KaTeX_Math', '16px KaTeX_AMS'];
  fontsPromise = Promise.all(specs.map((s) => document.fonts.load(s, 'x1α≈≳').catch(() => [])))
    .then(() => undefined)
    .catch(() => undefined);
  return fontsPromise;
}
// Start loading as soon as the module is imported in a browser.
if (typeof document !== 'undefined') void mathFontsReady();

type FontKind = 'main' | 'math' | 'ams';
const fontOf = (k: FontKind, px: number) =>
  k === 'math' ? `italic ${px}px KaTeX_Math${FALLBACK}` : k === 'ams' ? `${px}px KaTeX_AMS${FALLBACK}` : `${px}px KaTeX_Main${FALLBACK}`;

// ---------------------------------------------------------------- AST

type Cls = 'ord' | 'bin' | 'rel';
type Node =
  | { t: 'glyph'; ch: string; font: FontKind; cls: Cls; italic?: boolean }
  | { t: 'row'; items: Node[] }
  | { t: 'script'; base: Node; sup?: Node; sub?: Node }
  | { t: 'space'; em: number }
  | { t: 'sqrt'; body: Node }
  | { t: 'bar'; body: Node }
  | { t: 'frac'; num: Node; den: Node };

const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ',
  phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
};
const GREEK_UP: Record<string, string> = {
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};
const SYMBOLS: Record<string, { ch: string; font: FontKind; cls: Cls }> = {
  sim: { ch: '∼', font: 'main', cls: 'rel' },
  approx: { ch: '≈', font: 'main', cls: 'rel' },
  times: { ch: '×', font: 'main', cls: 'bin' },
  cdot: { ch: '⋅', font: 'main', cls: 'bin' },
  pm: { ch: '±', font: 'main', cls: 'bin' },
  mp: { ch: '∓', font: 'main', cls: 'bin' },
  rightarrow: { ch: '→', font: 'main', cls: 'rel' },
  to: { ch: '→', font: 'main', cls: 'rel' },
  leftarrow: { ch: '←', font: 'main', cls: 'rel' },
  gtrsim: { ch: '≳', font: 'ams', cls: 'rel' },
  lesssim: { ch: '≲', font: 'ams', cls: 'rel' },
  lsim: { ch: '≲', font: 'ams', cls: 'rel' },
  le: { ch: '≤', font: 'main', cls: 'rel' },
  leq: { ch: '≤', font: 'main', cls: 'rel' },
  ge: { ch: '≥', font: 'main', cls: 'rel' },
  geq: { ch: '≥', font: 'main', cls: 'rel' },
  ne: { ch: '≠', font: 'main', cls: 'rel' },
  neq: { ch: '≠', font: 'main', cls: 'rel' },
  infty: { ch: '∞', font: 'main', cls: 'ord' },
  circ: { ch: '∘', font: 'main', cls: 'ord' },
  degree: { ch: '°', font: 'main', cls: 'ord' },
  partial: { ch: '∂', font: 'main', cls: 'ord' },
  propto: { ch: '∝', font: 'main', cls: 'rel' },
  oplus: { ch: '⊕', font: 'main', cls: 'bin' },
  langle: { ch: '⟨', font: 'main', cls: 'ord' },
  rangle: { ch: '⟩', font: 'main', cls: 'ord' },
  prime: { ch: '′', font: 'main', cls: 'ord' },
  ell: { ch: 'ℓ', font: 'math', cls: 'ord' },
  hbar: { ch: 'ℏ', font: 'main', cls: 'ord' },
  '%': { ch: '%', font: 'main', cls: 'ord' },
  '{': { ch: '{', font: 'main', cls: 'ord' },
  '}': { ch: '}', font: 'main', cls: 'ord' },
  '&': { ch: '&', font: 'main', cls: 'ord' },
  '#': { ch: '#', font: 'main', cls: 'ord' },
  _: { ch: '_', font: 'main', cls: 'ord' },
  $: { ch: '$', font: 'main', cls: 'ord' },
};
const OPNAMES = new Set(['sin', 'cos', 'tan', 'ln', 'log', 'exp', 'min', 'max', 'det', 'lim']);
const SPACES: Record<string, number> = { ',': 0.167, ':': 0.222, ';': 0.278, ' ': 0.25, quad: 1, qquad: 2, '!': -0.167 };

type Mode = 'math' | 'rm' | 'text';

function parse(src: string): Node {
  let i = 0;

  const glyphFor = (ch: string, mode: Mode): Node => {
    if (mode !== 'math') return { t: 'glyph', ch, font: 'main', cls: 'ord' };
    if (/[A-Za-z]/.test(ch)) return { t: 'glyph', ch, font: 'math', cls: 'ord', italic: true };
    if (ch === '-') return { t: 'glyph', ch: '−', font: 'main', cls: 'bin' };
    if (ch === '+') return { t: 'glyph', ch, font: 'main', cls: 'bin' };
    if (ch === '=' || ch === '<' || ch === '>') return { t: 'glyph', ch, font: 'main', cls: 'rel' };
    if (ch === '*') return { t: 'glyph', ch: '∗', font: 'main', cls: 'bin' };
    if (ch === "'") return { t: 'glyph', ch: '′', font: 'main', cls: 'ord' };
    return { t: 'glyph', ch, font: 'main', cls: 'ord' };
  };

  function readCommandName(): string {
    // after the backslash
    const m = /^[A-Za-z]+/.exec(src.slice(i));
    if (m) {
      i += m[0].length;
      return m[0];
    }
    return src[i++] ?? '';
  }

  function readGroupArg(mode: Mode): Node {
    while (src[i] === ' ') i++;
    if (src[i] === '{') {
      i++;
      const n = parseRow(mode, true);
      return n;
    }
    // single token argument
    return parseAtom(mode) ?? { t: 'row', items: [] };
  }

  function parseAtom(mode: Mode): Node | null {
    const c = src[i];
    if (c === undefined) return null;
    if (c === '{') {
      i++;
      return parseRow(mode, true);
    }
    if (c === '\\') {
      i++;
      const name = readCommandName();
      if (name in SPACES) return { t: 'space', em: SPACES[name] };
      if (name === 'mathrm' || name === 'rm' || name === 'mathbf' || name === 'textrm') return readGroupArg('rm');
      if (name === 'text' || name === 'textnormal') return readGroupArg('text');
      if (name === 'mathit' || name === 'textit') return readGroupArg('math');
      if (name === 'sqrt') return { t: 'sqrt', body: readGroupArg(mode) };
      if (name === 'bar' || name === 'overline') return { t: 'bar', body: readGroupArg(mode) };
      if (name === 'frac') {
        const num = readGroupArg(mode);
        const den = readGroupArg(mode);
        return { t: 'frac', num, den };
      }
      if (name === 'left' || name === 'right') return null_row();
      if (OPNAMES.has(name)) return { t: 'row', items: [...name].map((ch) => glyphFor(ch, 'rm')).concat([{ t: 'space', em: 0.167 }]) };
      if (name in GREEK) return { t: 'glyph', ch: GREEK[name], font: 'math', cls: 'ord', italic: true };
      if (name in GREEK_UP) return { t: 'glyph', ch: GREEK_UP[name], font: 'main', cls: 'ord' };
      if (name in SYMBOLS) return { t: 'glyph', ...SYMBOLS[name] };
      // unknown: print the name upright
      return { t: 'row', items: [...name].map((ch) => glyphFor(ch, 'rm')) };
    }
    i++;
    if (mode === 'math' && c === ' ') return null_row();
    if (c === '~') return { t: 'space', em: 0.25 };
    return glyphFor(c, mode);
  }
  const null_row = (): Node => ({ t: 'row', items: [] });

  function parseRow(mode: Mode, braced: boolean): Node {
    const items: Node[] = [];
    while (i < src.length) {
      if (braced && src[i] === '}') {
        i++;
        break;
      }
      const atom = parseAtom(mode);
      if (!atom) break;
      let node: Node = atom;
      // scripts
      for (;;) {
        while (mode === 'math' && src[i] === ' ') i++;
        const c = src[i];
        if (c !== '^' && c !== '_') break;
        i++;
        const arg = readGroupArg(mode === 'text' ? 'math' : mode);
        if (node.t === 'script') {
          if (c === '^' && !node.sup) node.sup = arg;
          else if (c === '_' && !node.sub) node.sub = arg;
          else node = { t: 'script', base: node, [c === '^' ? 'sup' : 'sub']: arg };
        } else node = { t: 'script', base: node, [c === '^' ? 'sup' : 'sub']: arg };
      }
      items.push(node);
    }
    return { t: 'row', items };
  }

  // top-level: stray '}' would stop parseRow(braced=false)? it is parsed as a literal glyph, fine
  const root = parseRow('math', false);
  return root;
}

const astCache = new Map<string, Node>();
function astOf(tex: string): Node {
  let n = astCache.get(tex);
  if (!n) {
    try {
      n = parse(tex);
    } catch {
      n = { t: 'row', items: [...tex].map((ch) => ({ t: 'glyph', ch, font: 'main', cls: 'ord' }) as Node) };
    }
    if (astCache.size > 400) astCache.clear();
    astCache.set(tex, n);
  }
  return n;
}

// ---------------------------------------------------------------- layout

interface Box {
  w: number;
  a: number; // ascent above baseline
  d: number; // descent below baseline
  draw: (g: CanvasRenderingContext2D, x: number, y: number) => void;
}

const EMPTY: Box = { w: 0, a: 0, d: 0, draw: () => {} };
const DESC = /[gjpqyβγζηθμξρφχψ,;()[\]{}|/_ϕϑ]/;
const ASC_SHORT = /[acemnorsuvwxzαεινπστυωγμηρχ]/;

function layout(g: CanvasRenderingContext2D, n: Node, fs: number, level: number): Box {
  switch (n.t) {
    case 'glyph': {
      g.font = fontOf(n.font, fs);
      const w = g.measureText(n.ch).width;
      const short = ASC_SHORT.test(n.ch) && !/[A-Z]/.test(n.ch);
      const a = short ? 0.45 * fs : 0.69 * fs;
      const d = DESC.test(n.ch) ? 0.2 * fs : 0;
      const font = fontOf(n.font, fs);
      return {
        w,
        a,
        d,
        draw(gg, x, y) {
          gg.font = font;
          gg.textBaseline = 'alphabetic';
          gg.textAlign = 'left';
          gg.fillText(n.ch, x, y);
        },
      };
    }
    case 'space':
      return { w: n.em * fs, a: 0, d: 0, draw: () => {} };
    case 'row': {
      const parts: { box: Box; x: number }[] = [];
      let x = 0;
      let a = 0;
      let d = 0;
      const clsOf = (m: Node): Cls => (m.t === 'glyph' ? m.cls : m.t === 'script' ? clsOf(m.base) : 'ord');
      for (let k = 0; k < n.items.length; k++) {
        const it = n.items[k];
        const c = clsOf(it);
        let pre = 0;
        let post = 0;
        const prev = k > 0 ? clsOf(n.items[k - 1]) : null;
        const hasNext = k < n.items.length - 1;
        if (c === 'rel' && level === 0) {
          pre = k > 0 ? 0.278 : 0;
          post = hasNext ? 0.278 : 0;
        } else if (c === 'bin' && level === 0) {
          if (prev && prev === 'ord' && hasNext) {
            pre = 0.222;
            post = 0.222;
          }
        }
        x += pre * fs;
        const box = layout(g, it, fs, level);
        parts.push({ box, x });
        x += box.w + post * fs;
        a = Math.max(a, box.a);
        d = Math.max(d, box.d);
      }
      return {
        w: x,
        a,
        d,
        draw(gg, bx, by) {
          for (const p of parts) p.box.draw(gg, bx + p.x, by);
        },
      };
    }
    case 'script': {
      const base = layout(g, n.base, fs, level);
      const sfs = fs * (level === 0 ? 0.7 : 0.5);
      const sup = n.sup ? layout(g, n.sup, sfs, level + 1) : null;
      const sub = n.sub ? layout(g, n.sub, sfs, level + 1) : null;
      const tall = base.a > 0.75 * fs;
      let supUp = tall ? base.a - 0.3 * sfs : 0.4 * fs;
      let subDn = tall ? base.d + 0.2 * fs : Math.max(0.15 * fs, base.d + 0.08 * fs);
      if (sup && sub) {
        subDn = Math.max(subDn, 0.25 * fs);
        const gap = supUp - sup.d - (sub.a - subDn);
        if (gap < 0.15 * fs) supUp += 0.15 * fs - gap;
      }
      const italicPad = n.base.t === 'glyph' && n.base.italic && sup ? 0.05 * fs : 0;
      const pad = 0.03 * fs;
      const w = base.w + Math.max(sup ? sup.w + italicPad : 0, sub ? sub.w : 0) + pad;
      const a = Math.max(base.a, sup ? supUp + sup.a : 0);
      const d = Math.max(base.d, sub ? subDn + sub.d : 0);
      return {
        w,
        a,
        d,
        draw(gg, x, y) {
          base.draw(gg, x, y);
          if (sup) sup.draw(gg, x + base.w + italicPad, y - supUp);
          if (sub) sub.draw(gg, x + base.w, y + subDn);
        },
      };
    }
    case 'bar': {
      const body = layout(g, n.body, fs, level);
      const gap = 0.1 * fs;
      const th = Math.max(0.8, 0.04 * fs);
      return {
        w: body.w,
        a: body.a + gap + th,
        d: body.d,
        draw(gg, x, y) {
          body.draw(gg, x, y);
          gg.fillRect(x + 0.04 * fs, y - body.a - gap - th, Math.max(0, body.w - 0.04 * fs), th);
        },
      };
    }
    case 'sqrt': {
      const body = layout(g, n.body, fs, level);
      const th = Math.max(0.8, 0.045 * fs);
      const gap = 0.14 * fs;
      const top = body.a + gap + th; // height of the overbar's top above baseline
      const bot = body.d + 0.02 * fs;
      const rw = 0.85 * fs; // radical sign width
      return {
        w: rw + body.w + 0.06 * fs,
        a: top,
        d: body.d,
        draw(gg, x, y) {
          const yTop = y - top + th / 2;
          const yBot = y + bot;
          gg.save();
          gg.strokeStyle = gg.fillStyle as string;
          gg.lineJoin = 'miter';
          gg.lineCap = 'butt';
          // small lead-in tick, thin down-stroke, thick up-stroke to the bar
          gg.lineWidth = th * 0.8;
          gg.beginPath();
          gg.moveTo(x + 0.04 * fs, y - (top - bot) * 0.0 - 0.28 * fs);
          gg.lineTo(x + 0.2 * fs, y - 0.34 * fs);
          gg.stroke();
          gg.lineWidth = th * 0.8;
          gg.beginPath();
          gg.moveTo(x + 0.2 * fs, y - 0.34 * fs);
          gg.lineTo(x + 0.4 * fs, yBot);
          gg.stroke();
          gg.lineWidth = th * 1.5;
          gg.beginPath();
          gg.moveTo(x + 0.4 * fs, yBot);
          gg.lineTo(x + rw - 0.02 * fs, yTop);
          gg.lineTo(x + rw + body.w + 0.06 * fs, yTop);
          gg.stroke();
          gg.restore();
          body.draw(gg, x + rw, y);
        },
      };
    }
    case 'frac': {
      const sfs = level === 0 ? fs * 0.82 : fs * 0.7;
      const num = layout(g, n.num, sfs, level + 1);
      const den = layout(g, n.den, sfs, level + 1);
      const w = Math.max(num.w, den.w) + 0.2 * fs;
      const axis = 0.25 * fs;
      const th = Math.max(0.8, 0.04 * fs);
      const nShift = axis + 0.1 * fs + num.d;
      const dShift = -axis + 0.1 * fs + den.a;
      return {
        w,
        a: nShift + num.a,
        d: dShift + den.d,
        draw(gg, x, y) {
          num.draw(gg, x + (w - num.w) / 2, y - nShift);
          den.draw(gg, x + (w - den.w) / 2, y + dShift);
          gg.fillRect(x + 0.05 * fs, y - axis - th / 2, w - 0.1 * fs, th);
        },
      };
    }
  }
  return EMPTY;
}

// ---------------------------------------------------------------- public API

const anchorY = (baseline: MathOpts['baseline'], y: number, size: number, a: number, d: number) => {
  switch (baseline) {
    case 'middle':
      return y + 0.32 * size;
    case 'top':
      return y + a;
    case 'bottom':
      return y - d;
    default:
      return y;
  }
};
const anchorX = (align: MathOpts['align'], x: number, w: number) => (align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);

export function measureMath(g: CanvasRenderingContext2D, tex: string, opts: MathOpts = {}): MathMetrics {
  g.save();
  const box = layout(g, astOf(tex), opts.size ?? 12, 0);
  g.restore();
  return { width: box.w, height: box.a + box.d };
}

export function drawMath(g: CanvasRenderingContext2D, tex: string, x: number, y: number, opts: MathOpts = {}): MathMetrics {
  const size = opts.size ?? 12;
  g.save();
  const box = layout(g, astOf(tex), size, 0);
  if (opts.color) g.fillStyle = opts.color;
  box.draw(g, anchorX(opts.align, x, box.w), anchorY(opts.baseline, y, size, box.a, box.d));
  g.restore();
  return { width: box.w, height: box.a + box.d };
}

/** Split 'text $math$ text' into segments (`\$` is a literal dollar in the text parts). */
export function splitMath(label: string): { math: boolean; s: string }[] {
  const out: { math: boolean; s: string }[] = [];
  let cur = '';
  let math = false;
  for (let k = 0; k < label.length; k++) {
    const c = label[k];
    if (c === '\\' && label[k + 1] === '$' && !math) {
      cur += '$';
      k++;
    } else if (c === '$') {
      if (cur) out.push({ math, s: cur });
      cur = '';
      math = !math;
    } else cur += c;
  }
  if (cur) out.push({ math, s: cur });
  return out;
}

export const hasMath = (label: string) => label.includes('$');

/** Best-effort plain text for places that cannot draw TeX (aria labels, HTML overlays): strips the TeX markup. */
export function plainMath(label: string): string {
  return splitMath(label)
    .map((p) =>
      p.math
        ? p.s
            .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
            .replace(/\\(?:mathrm|text|bar)\{([^}]*)\}/g, '$1')
            .replace(/\\(?:,|;|:|!)/g, ' ')
            .replace(/\\([A-Za-z]+)/g, (_, n) => GREEK[n] ?? GREEK_UP[n] ?? SYMBOLS[n]?.ch ?? n)
            .replace(/[{}]/g, '')
            .replace(/_(\w)/g, '$1')
        : p.s,
    )
    .join('');
}

/** Plain text in the figure sans face with `$…$` math segments, on a shared baseline. */
export function drawRichLabel(g: CanvasRenderingContext2D, label: string, x: number, y: number, opts: MathOpts = {}): MathMetrics {
  const size = opts.size ?? 12;
  const family = opts.family ?? SANS_FAMILY;
  const weight = opts.weight ? `${opts.weight} ` : '';
  const textFont = `${weight}${size}px ${family}`;
  const segs = splitMath(label);
  g.save();
  const items = segs.map((p) => {
    if (p.math) {
      const b = layout(g, astOf(p.s), size, 0);
      return { w: b.w, a: b.a, d: b.d, draw: (gg: CanvasRenderingContext2D, px: number, py: number) => b.draw(gg, px, py) };
    }
    g.font = textFont;
    const w = g.measureText(p.s).width;
    return {
      w,
      a: 0.72 * size,
      d: 0.2 * size,
      draw: (gg: CanvasRenderingContext2D, px: number, py: number) => {
        gg.font = textFont;
        gg.textAlign = 'left';
        gg.textBaseline = 'alphabetic';
        gg.fillText(p.s, px, py);
      },
    };
  });
  const w = items.reduce((s, it) => s + it.w, 0);
  const a = Math.max(0, ...items.map((it) => it.a));
  const d = Math.max(0, ...items.map((it) => it.d));
  if (opts.color) g.fillStyle = opts.color;
  let px = anchorX(opts.align, x, w);
  const py = anchorY(opts.baseline, y, size, a, d);
  for (const it of items) {
    it.draw(g, px, py);
    px += it.w;
  }
  g.restore();
  return { width: w, height: a + d };
}

function richOptsFromContext(g: CanvasRenderingContext2D): MathOpts {
  const m = /^(.*?)(\d+(?:\.\d+)?)px\s+(.*)$/.exec(g.font);
  const align = g.textAlign === 'center' ? 'center' : g.textAlign === 'right' || g.textAlign === 'end' ? 'right' : 'left';
  const b = g.textBaseline;
  const baseline = b === 'middle' ? 'middle' : b === 'top' || b === 'hanging' ? 'top' : b === 'bottom' ? 'bottom' : 'alphabetic';
  const weight = m ? m[1].replace(/\bitalic\b/, '').trim() : '';
  return { size: m ? parseFloat(m[2]) : 12, family: m ? m[3] : SANS_FAMILY, weight: weight || undefined, align, baseline };
}

/**
 * Drop-in for `g.fillText(s, x, y)` that honours `$…$` TeX in `s`, using the context's current font size/family,
 * textAlign, textBaseline, fillStyle and globalAlpha. Strings without `$` go straight to fillText.
 */
export function fillTextMath(g: CanvasRenderingContext2D, s: string, x: number, y: number): void {
  if (!s.includes('$')) {
    g.fillText(s, x, y);
    return;
  }
  drawRichLabel(g, s, x, y, richOptsFromContext(g));
}

/** Width of a label with `$…$` math in the context's current font (plain strings: measureText). */
export function measureRich(g: CanvasRenderingContext2D, s: string): number {
  if (!s.includes('$')) return g.measureText(s).width;
  const o = richOptsFromContext(g);
  g.save();
  const family = o.family ?? SANS_FAMILY;
  const weight = o.weight ? `${o.weight} ` : '';
  const w = splitMath(s).reduce((sum, p) => {
    if (p.math) return sum + layout(g, astOf(p.s), o.size ?? 12, 0).w;
    g.font = `${weight}${o.size}px ${family}`;
    return sum + g.measureText(p.s).width;
  }, 0);
  g.restore();
  return w;
}

/** Split a label into words at spaces, but never inside `$…$` (for word-wrapping labels that contain math). */
export function splitWords(s: string): string[] {
  if (!s.includes('$')) return s.split(' ');
  const out: string[] = [];
  let cur = '';
  let math = false;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\' && s[k + 1] === '$' && !math) {
      cur += '\\$';
      k++;
    } else if (c === '$') {
      math = !math;
      cur += c;
    } else if (c === ' ' && !math) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}
