/**
 * In-figure controls for interactive experiment figures (wave 7: "the reader operates the observation").
 *
 *   const ui = createFigureControls(ctx, { onChange: () => stage.wake() });
 *   const again = ui.button(ctx.label('ctl.newEvent'), () => { seed++; replay(); });
 *   const kind  = ui.choice(ctx.label('ctl.particle'), [{ value: 'mu', label: 'μ' }, { value: 'e', label: 'e' }], 'mu', (v) => …);
 *   const e     = ui.slider(ctx.label('ctl.energy'), { min: 1, max: 50, step: 1, value: 10, format: (v) => `${v} GeV` }, (v) => …);
 *   // per state: show only what this step is about
 *   ui.only(state === 'ring-sharpness' ? [kind, again] : [again]);
 *   // dispose(): ui.dispose();
 *
 * A small bar in a corner of the figure (bottom-left; top-left on narrow panels, where the step cards cover the lower part).
 * Native <button>/<input type=range>, so keyboard and screen readers work, and the page's ArrowDown navigation already
 * ignores focused inputs (src/lib/checkpoints.ts). Colours come from ctx.theme, so it is right on light and dark panels.
 * The bar hides itself when no control is visible. Labels are scene strings (ctx.label), so they get translated.
 */

import type { SceneContext } from './types';
import { useT } from '../../i18n';

export interface Ctl {
  readonly el: HTMLElement;
  setVisible(v: boolean): void;
  setDisabled(d: boolean): void;
}
export interface ChoiceCtl<T extends string> extends Ctl {
  readonly value: T;
  /** Change the value without calling onChange (e.g. when a state sets it). */
  set(v: T): void;
}
export interface SliderCtl extends Ctl {
  readonly value: number;
  set(v: number): void;
}

export interface FigureControls {
  button(label: string, onClick: () => void): Ctl;
  choice<T extends string>(label: string, options: { value: T; label: string }[], value: T, onChange: (v: T) => void): ChoiceCtl<T>;
  slider(
    label: string,
    o: { min: number; max: number; step: number; value: number; format?: (v: number) => string },
    onChange: (v: number) => void,
  ): SliderCtl;
  /** Show exactly these controls (all others hidden). */
  only(ctls: Ctl[]): void;
  /** Re-place the bar for the panel size (call from the scene's resize). */
  resize(w: number, h: number): void;
  dispose(): void;
}

export interface FigureControlOptions {
  /** Called after any change, so the owner can restart its render loop. */
  onChange?: () => void;
  /** Panels narrower than this put the bar at the top-left. Default 600 px. */
  narrow?: number;
}

let uid = 0;

export function createFigureControls(ctx: SceneContext, o: FigureControlOptions = {}): FigureControls {
  const th = ctx.theme;
  const narrowW = o.narrow ?? 600;
  const id = `figctl-${++uid}`;
  const root = document.createElement('div');
  root.className = id;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', useT(ctx.lang)('scrolly.controls.label')); // WCAG 4.1.2: the bar is a named group
  root.style.cssText =
    'position:absolute;left:14px;bottom:14px;z-index:3;display:none;flex-wrap:wrap;gap:6px 10px;align-items:center;max-width:calc(100% - 28px);' +
    `font:12px/1.3 var(--font-sans,system-ui,sans-serif);color:${th.fg};pointer-events:auto`;
  const line = `color-mix(in srgb, ${th.fg} 28%, transparent)`;
  const face = `color-mix(in srgb, ${th.bg} 88%, transparent)`;
  const style = document.createElement('style');
  style.textContent = `
.${id} button{font:inherit;color:inherit;background:${face};border:1px solid ${line};border-radius:4px;padding:4px 10px;cursor:pointer;min-height:28px}
.${id} button:hover{border-color:${th.fg}}
.${id} button:focus-visible,.${id} input:focus-visible{outline:2px solid ${th.accent};outline-offset:1px}
.${id} button[aria-pressed=true]{border-color:${th.accent};color:${th.accent}}
.${id} button:disabled{opacity:.45;cursor:default}
.${id} .seg{display:inline-flex;align-items:center;gap:0}
.${id} .seg button{border-radius:0;margin-left:-1px}
.${id} .seg button:first-of-type{border-radius:4px 0 0 4px;margin-left:0}
.${id} .seg button:last-of-type{border-radius:0 4px 4px 0}
.${id} .lab{margin-right:6px;color:color-mix(in srgb, ${th.fg} 70%, transparent)}
.${id} label{display:inline-flex;align-items:center;gap:6px;background:${face};border:1px solid ${line};border-radius:4px;padding:2px 8px;min-height:28px}
.${id} input[type=range]{width:110px;accent-color:${th.accent};touch-action:pan-y}
.${id} output{font:11px/1.3 var(--font-mono,ui-monospace,monospace);min-width:4.5em}`;
  root.appendChild(style);
  ctx.container.appendChild(root);

  const all: Ctl[] = [];
  const refresh = () => {
    root.style.display = all.some((c) => c.el.style.display !== 'none') ? 'flex' : 'none';
  };
  const wrap = (el: HTMLElement, setDisabled: (d: boolean) => void): Ctl => {
    el.style.display = 'none';
    root.appendChild(el);
    const c: Ctl = {
      el,
      setVisible(v) {
        el.style.display = v ? '' : 'none';
        refresh();
      },
      setDisabled,
    };
    all.push(c);
    return c;
  };
  const changed = () => o.onChange?.();

  return {
    button(label, onClick) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () => {
        onClick();
        changed();
      });
      return wrap(b, (d) => (b.disabled = d));
    },

    choice(label, options, value, onChange) {
      const g = document.createElement('div');
      g.className = 'seg';
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', label);
      const lab = document.createElement('span');
      lab.className = 'lab';
      lab.setAttribute('aria-hidden', 'true'); // the group's aria-label already says it
      lab.textContent = label;
      g.appendChild(lab);
      let cur = value;
      const btns = options.map((op) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = op.label;
        b.addEventListener('click', () => {
          if (cur === op.value) return;
          set(op.value);
          onChange(op.value);
          changed();
        });
        g.appendChild(b);
        return b;
      });
      const set = (v: typeof value) => {
        cur = v;
        btns.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i].value === v)));
      };
      set(value);
      const c = wrap(g, (d) => btns.forEach((b) => (b.disabled = d)));
      return Object.assign(c, {
        get value() {
          return cur;
        },
        set,
      });
    },

    slider(label, s, onChange) {
      const l = document.createElement('label');
      const t = document.createElement('span');
      t.className = 'lab';
      t.textContent = label;
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(s.min);
      inp.max = String(s.max);
      inp.step = String(s.step);
      inp.value = String(s.value);
      const out = document.createElement('output');
      out.setAttribute('aria-live', 'off'); // <output> is a live region by default; the slider's aria-valuetext already speaks
      const fmt = s.format ?? ((v: number) => ctx.formatNumber(v));
      const show = () => {
        out.textContent = fmt(Number(inp.value));
        inp.setAttribute('aria-valuetext', out.textContent);
      };
      show();
      inp.addEventListener('input', () => {
        show();
        onChange(Number(inp.value));
        changed();
      });
      l.append(t, inp, out);
      const c = wrap(l, (d) => (inp.disabled = d));
      return Object.assign(c, {
        get value() {
          return Number(inp.value);
        },
        set(v: number) {
          inp.value = String(v);
          show();
        },
      });
    },

    only(ctls) {
      for (const c of all) c.el.style.display = ctls.includes(c) ? '' : 'none';
      refresh();
    },

    resize(w) {
      const narrow = w < narrowW;
      root.style.top = narrow ? '34px' : '';
      root.style.bottom = narrow ? '' : '14px';
      // the drag hint sits top-right; on narrow panels keep the bar to the left half so they don't collide
      root.style.maxWidth = narrow ? 'calc(100% - 150px)' : 'calc(100% - 28px)';
    },

    dispose() {
      root.remove();
    },
  };
}
