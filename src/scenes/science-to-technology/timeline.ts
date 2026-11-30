/**
 * imp.timeline — physics question → tool → use outside physics, for every case of the page, on one time axis
 * (data and sources: src/data/impact.ts). One row per case.
 *   marks:   open circle = the physics question or discovery, diamond = a tool built for physics, dot = a use
 *            outside physics; the thick segment is the lag (question → first outside use). An open case (reactor
 *            monitoring, not routine) is dashed to the present.
 *   all / reading:      every row in one colour; "reading" picks PET and the panel below explains the marks.
 *   goal / discovery:   rows coloured by tag (accent = pulled by a goal, accent2 = discovery first); the other tag fades.
 *   <case id>:          one row highlighted, its milestones listed below with years, and a link to the topic layer
 *                       where this site explains the physics (HTML anchor, so it is keyboard- and reader-friendly).
 *   lags:               every row slides so its question sits at 0, rows re-sort by lag: the time axis becomes
 *                       "years from question to first outside use".
 *   explore:            the reader picks a case (native <select>, or a click on a row).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { approach, createCanvas2D, lerp } from '../shared/canvas2d';
import { localizePath, useT } from '../../i18n';
import { IMPACT_CASES, YEAR_MAX, YEAR_MIN, lagYears, type ImpactCase } from '../../data/impact';
import { isState, line, marker, rgba, txt, wrapTxt, textW } from './_common';

const CASE_IDS = IMPACT_CASES.map((c) => c.id);
const STATES = ['all', 'reading', 'goal', 'discovery', ...CASE_IDS, 'lags', 'explore'] as const;
type St = string;
const LAG_MAX = 70;

/** Row slots in timeline mode: grouped, with a small gap between groups. */
function groupSlots(): number[] {
  const out: number[] = [];
  let k = 0;
  let prev = '';
  for (const c of IMPACT_CASES) {
    if (prev && c.group !== prev) k += 0.45;
    out.push(k);
    k += 1;
    prev = c.group;
  }
  return out;
}
const SLOTS = groupSlots();
const SLOT_SPAN = SLOTS[SLOTS.length - 1] + 1;
// sorted by lag (open case last)
const LAG_ORDER = IMPACT_CASES.map((c, i) => ({ i, v: c.lagTo == null ? 1e3 : lagYears(c) }))
  .sort((a, b) => a.v - b.v)
  .map((x) => x.i);

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const t = useT(ctx.lang);
    const n = IMPACT_CASES.length;
    let state: St = 'all';
    let sel = 'pet'; // case selected in "explore"
    // animated values
    const alpha = new Array(n).fill(1);
    const targetAlpha = new Array(n).fill(1);
    const slot = SLOTS.slice();
    let m = 0; // 0 = calendar axis, 1 = lag axis
    let colourOn = 0;
    let detailA = 1;

    // ---- DOM: case picker (explore) and the link to the physics ----
    const ui = document.createElement('div');
    ui.style.cssText = `position:absolute;z-index:3;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;font:12px/1.35 var(--font-sans,system-ui,sans-serif);color:${th.fg};pointer-events:auto`;
    const pickLab = document.createElement('label');
    pickLab.style.cssText = 'display:none;align-items:center;gap:6px';
    const pickTxt = document.createElement('span');
    pickTxt.textContent = L('pick');
    const pick = document.createElement('select');
    pick.style.cssText = `font:inherit;color:${th.fg};background:${rgba(th.bg, 0.92)};border:1px solid ${rgba(th.fg, 0.35)};border-radius:4px;padding:3px 6px;min-height:28px`;
    for (const c of IMPACT_CASES) {
      const o = document.createElement('option');
      o.value = c.id;
      o.textContent = L(`${c.id}.name`);
      pick.appendChild(o);
    }
    pick.addEventListener('change', () => {
      sel = pick.value;
      wake();
    });
    pickLab.append(pickTxt, pick);
    const link = document.createElement('a');
    link.style.cssText = `display:none;color:${th.accent};text-underline-offset:2px;min-height:24px;line-height:24px`;
    ui.append(pickLab, link);
    ctx.container.appendChild(ui);

    const focusCase = (): ImpactCase | null => {
      if (state === 'reading') return IMPACT_CASES[0];
      if (state === 'explore') return IMPACT_CASES.find((c) => c.id === sel) ?? null;
      return IMPACT_CASES.find((c) => c.id === state) ?? null;
    };
    const tagColour = (c: ImpactCase) => (c.tag === 'goal' ? th.accent : th.accent2);
    const yearLabel = (y: number, approx?: boolean) => (approx ? `${Math.floor(y / 10) * 10}s` : String(y));
    const lagLabel = (c: ImpactCase) => (c.lagTo == null ? L('open') : `${lagYears(c)} ${L('years')}`);

    let layout = { x0: 0, x1: 1, y0: 0, rs: 1, ya: 0, yd: 0, pad: 0, narrow: false };
    let lastUi = '';

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      const narrow = w < 560;
      const pad = narrow ? 12 : 24;
      const labelW = narrow ? 64 : 150;
      const x0 = pad + labelW;
      const x1 = w - pad - (narrow ? 58 : 84);
      const y0 = narrow ? 16 : 28;
      const rowsH = h * (narrow ? 0.43 : 0.54);
      const rs = rowsH / SLOT_SPAN;
      const ya = y0 + rowsH + 4;
      const yd = ya + (narrow ? 46 : 40);
      layout = { x0, x1, y0, rs, ya, yd, pad, narrow };

      // targets
      const fc = focusCase();
      const lagMode = state === 'lags' ? 1 : 0;
      const colourT = state === 'all' || state === 'reading' ? 0 : 1;
      IMPACT_CASES.forEach((cs, i) => {
        let a = 1;
        if (state === 'goal') a = cs.tag === 'goal' ? 1 : 0.2;
        else if (state === 'discovery') a = cs.tag === 'discovery' ? 1 : 0.2;
        else if (fc) a = cs.id === fc.id ? 1 : state === 'explore' ? 0.32 : 0.18;
        targetAlpha[i] = a;
        alpha[i] = approach(alpha[i], a, dt, 0.3);
        const target = lagMode ? LAG_ORDER.indexOf(i) * (SLOT_SPAN / n) : SLOTS[i];
        slot[i] = approach(slot[i], target, dt, 0.45);
      });
      m = approach(m, lagMode, dt, 0.45);
      colourOn = approach(colourOn, colourT, dt, 0.3);
      detailA = approach(detailA, 1, dt, 0.25);

      const X = (year: number) => x0 + ((year - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * (x1 - x0);
      const XL = (yrs: number) => x0 + (yrs / LAG_MAX) * (x1 - x0);
      const xOf = (cs: ImpactCase, year: number) => lerp(X(year), XL(year - cs.lagFrom), m);

      // ---- axis ----
      line(g, x0, ya, x1, ya, th.fg, 1, 0.4);
      for (const y of [1900, 1925, 1950, 1975, 2000, 2025]) {
        const a = 0.6 * (1 - m);
        line(g, X(y), ya, X(y), ya + 4, th.fg, 1, a);
        if (!narrow || y % 50 === 0 || y === 2025) txt(g, String(y), X(y), ya + 14, { mono: true, color: th.fg, align: 'center', alpha: a });
      }
      for (let yrs = 0; yrs <= LAG_MAX; yrs += 10) {
        const a = 0.6 * m;
        line(g, XL(yrs), ya, XL(yrs), ya + 4, th.fg, 1, a);
        if (!narrow || yrs % 20 === 0) txt(g, String(yrs), XL(yrs), ya + 14, { mono: true, color: th.fg, align: 'center', alpha: a });
      }
      if (m > 0.02) txt(g, L('lagAxis'), x1, ya + 28, { color: th.fg, align: 'right', alpha: 0.75 * m });
      if (m < 0.98 && !narrow) txt(g, L('yearAxis'), x1, ya + 28, { color: th.fg, align: 'right', alpha: 0.6 * (1 - m) });

      // ---- rows ----
      const r = narrow ? 3 : 4;
      IMPACT_CASES.forEach((cs, i) => {
        const y = y0 + (slot[i] + 0.5) * rs;
        const a = alpha[i];
        const col = colourOn > 0.5 ? tagColour(cs) : th.fg;
        const hl = fc?.id === cs.id || state === 'lags';
        // label
        txt(g, L(`${cs.id}.${narrow ? 'short' : 'label'}`), x0 - 10, y, { color: hl && colourOn > 0.5 ? col : th.fg, align: 'right', alpha: Math.max(0.35, a) * 0.95 });
        // base line through all milestones (fades in lag mode)
        const ys = cs.milestones.map((q) => q.year);
        const first = Math.min(...ys);
        const last = Math.max(...ys);
        line(g, X(first), y, X(last), y, col, 1, 0.35 * a * (1 - m));
        // lag segment
        const lx0 = xOf(cs, cs.lagFrom);
        const lx1 = xOf(cs, cs.lagTo ?? YEAR_MAX);
        if (cs.lagTo == null) {
          line(g, lx0, y, lx1, y, col, 2.6, 0.7 * a, [5, 4]);
        } else {
          line(g, lx0, y, lx1, y, col, 3, 0.62 * a);
        }
        // markers
        for (const q of cs.milestones) {
          const isLagEnd = q.year === cs.lagFrom || q.year === cs.lagTo;
          const ma = a * (isLagEnd ? 1 : 1 - m);
          const k = q.kind;
          marker(g, k, xOf(cs, q.year), y, r, col, ma, th.bg);
        }
        // lag label
        const showLag = state === 'lags' || (fc?.id === cs.id && state !== 'reading');
        if (showLag) {
          const s0 = cs.lagTo == null && narrow ? L('openShort') : lagLabel(cs);
          const mono = cs.lagTo != null;
          if (lx1 + 9 + textW(g, s0, mono) <= w - 4) txt(g, s0, lx1 + 9, y, { mono, color: col, alpha: a });
          else txt(g, s0, Math.min(lx1, w - 4), y - rs * 0.48, { mono, color: col, align: 'right', alpha: a });
        }
      });

      // ---- panel below the rows ----
      g.save();
      g.globalAlpha = detailA;
      const dx = narrow ? pad : x0 - (narrow ? 0 : 60);
      const dw = w - dx - pad;
      let yy = yd;
      const lh = narrow ? 17 : 19;
      let uiSpec = '';
      if (state === 'all' || state === 'reading') {
        const items: ['question' | 'tool' | 'outside', string][] = [
          ['question', L('legendQ')],
          ['tool', L('legendT')],
          ['outside', L('legendO')],
        ];
        if (state === 'reading') yy = wrapTxt(g, L('readingNote'), dx, yy, dw, { color: th.fg, alpha: 0.9, lineH: lh }) + 4;
        const colW = narrow ? dw : Math.min(260, dw / 2);
        items.forEach(([k, s], j) => {
          const cx = dx + (narrow ? 0 : (j % 2) * colW);
          const cy = yy + (narrow ? j : Math.floor(j / 2)) * lh;
          marker(g, k, cx + 5, cy, r, th.fg, 0.9, th.bg);
          txt(g, s, cx + 16, cy, { color: th.fg, alpha: 0.85 });
        });
        const jy = yy + (narrow ? 3 : 1) * lh;
        const jx = dx + (narrow ? 0 : colW);
        line(g, jx, jy, jx + 11, jy, th.fg, 3, 0.62);
        txt(g, L('legendLag'), jx + 16, jy, { color: th.fg, alpha: 0.85 });
      } else if (state === 'goal' || state === 'discovery') {
        const col = state === 'goal' ? th.accent : th.accent2;
        txt(g, L(state === 'goal' ? 'goalTitle' : 'discTitle'), dx, yy, { color: col, alpha: 1 });
        wrapTxt(g, L(state === 'goal' ? 'goalText' : 'discText'), dx, yy + lh, dw, { color: th.fg, alpha: 0.85, lineH: lh });
      } else if (state === 'lags') {
        wrapTxt(g, L('lagsNote'), dx, yy, dw, { color: th.fg, alpha: 0.85, lineH: lh });
      } else if (fc) {
        const col = tagColour(fc);
        if (state !== 'explore') {
          if (!narrow) {
            txt(g, L(`${fc.id}.name`), dx, yy, { color: col, alpha: 1 });
            const nw = textW(g, L(`${fc.id}.name`));
            txt(g, `· ${L(fc.tag === 'goal' ? 'goalTitle' : 'discTitle')}`, dx + nw + 8, yy, { color: th.fg, alpha: 0.7 });
            yy += lh * 1.25;
          }
        } else {
          if (!narrow) txt(g, L(fc.tag === 'goal' ? 'goalTitle' : 'discTitle'), w - pad, yy, { color: col, align: 'right', alpha: 0.85 });
          yy += lh * 1.25;
        }
        const yearW = narrow ? 44 : 52;
        for (let j = 0; j < fc.milestones.length; j++) {
          const q = fc.milestones[j];
          marker(g, q.kind, dx + 5, yy, r, col, 0.95, th.bg);
          txt(g, yearLabel(q.year, q.approx), dx + 16, yy, { mono: true, color: th.fg, alpha: 0.85 });
          yy = wrapTxt(g, L(`${fc.id}.m${j}`), dx + 16 + yearW, yy, dw - 16 - yearW, { color: th.fg, alpha: 0.85, lineH: lh - 2 }) + 2;
        }
        uiSpec = `${fc.id}|${state === 'explore' ? 1 : 0}|${Math.round(yy)}|${Math.round(dx)}|${Math.round(yd)}`;
      }
      g.restore();

      // ---- DOM overlay placement (only when it changes) ----
      if (uiSpec !== lastUi) {
        lastUi = uiSpec;
        if (!uiSpec || !fc) {
          ui.style.display = 'none';
        } else {
          ui.style.display = 'flex';
          const explore = state === 'explore';
          pickLab.style.display = explore ? 'inline-flex' : 'none';
          if (explore && pick.value !== fc.id) pick.value = fc.id;
          if (fc.link) {
            link.style.display = '';
            link.href = localizePath(ctx.lang, `/${fc.link.topic}/#${fc.link.layer}`);
            const full = `${L('physicsLink')} ${t(`topic.${fc.link.topic}.title`)} →`;
            const short = layout.narrow && state === 'explore';
            link.textContent = short ? `${t(`topic.${fc.link.topic}.title`)} →` : full;
            link.setAttribute('aria-label', full.replace(' →', ''));
          } else link.style.display = 'none';
          // picker replaces the title line in explore; the link sits under the list
          ui.style.left = `${dx}px`;
          ui.style.right = `${pad}px`;
          if (explore && layout.narrow) {
            ui.style.top = `${yd - 15}px`;
            ui.style.flexDirection = 'row';
            ui.style.alignItems = 'center';
            ui.style.height = '';
            ui.style.justifyContent = '';
          } else if (explore) {
            ui.style.top = `${yd - 15}px`;
            ui.style.flexDirection = 'column';
            ui.style.alignItems = 'flex-start';
            ui.style.height = `${Math.max(40, yy - yd + 40)}px`;
            ui.style.justifyContent = 'space-between';
          } else {
            ui.style.top = `${yy - 6}px`;
            ui.style.flexDirection = 'row';
            ui.style.height = '';
            ui.style.justifyContent = '';
          }
        }
      }

      // stop the loop once everything has settled
      const settled =
        Math.abs(m - lagMode) < 0.002 &&
        Math.abs(colourOn - colourT) < 0.01 &&
        detailA > 0.995 &&
        IMPACT_CASES.every((_, i) => Math.abs(slot[i] - (lagMode ? LAG_ORDER.indexOf(i) * (SLOT_SPAN / n) : SLOTS[i])) < 0.002) &&
        alpha.every((v, i) => Math.abs(v - targetAlpha[i]) < 0.005);
      if (settled && dt > 0) c.animate = false;
    });

    // click a row to pick it (explore only)
    const onClick = (e: MouseEvent) => {
      if (state !== 'explore') return;
      const rect = c.canvas.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const { y0, rs } = layout;
      let best = -1;
      let bd = 1e9;
      IMPACT_CASES.forEach((_, i) => {
        const d = Math.abs(y0 + (slot[i] + 0.5) * rs - y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best >= 0 && bd < rs * 0.6) {
        sel = IMPACT_CASES[best].id;
        pick.value = sel;
        wake();
      }
    };
    c.canvas.addEventListener('click', onClick);

    function wake() {
      lastUi = '';
      c.canvas.style.cursor = state === 'explore' ? 'pointer' : '';
      c.animate = !ctx.reducedMotion;
      c.invalidate();
    }

    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES as readonly string[], st, 'all');
        detailA = o.immediate || ctx.reducedMotion ? 1 : 0;
        if (o.immediate || ctx.reducedMotion) {
          const lagMode = state === 'lags' ? 1 : 0;
          m = lagMode;
          IMPACT_CASES.forEach((_, i) => (slot[i] = lagMode ? LAG_ORDER.indexOf(i) * (SLOT_SPAN / n) : SLOTS[i]));
        }
        wake();
      },
      resize(wd: number, ht: number) {
        lastUi = '';
        c.resize(wd, ht);
      },
      setActive: c.setActive,
      dispose() {
        c.canvas.removeEventListener('click', onClick);
        ui.remove();
        c.dispose();
      },
    };
  },
};
export default mod;
