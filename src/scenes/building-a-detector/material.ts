/**
 * bld.material — where the material goes.
 *   breakdown:   one stacked bar of an ITS2 outer-barrel half-stave (0.813 % X0), parts grouped (module, power bus, cooling,
 *                support); built group by group. Power bus = accent, cooling water = accent2.
 *   silicon:     everything dims except the silicon chips (accent); then the as-built 100 µm chips shown as a dashed extension.
 *   generations: material per inner layer of ITS1, ITS2 (as built, with the design tick) and ITS3; silicon share in accent.
 * Numbers: src/data/building.ts and semiconductor.ts only (silicon share computed from X0 of silicon).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D } from '../shared/canvas2d';
import { FONT_MONO } from '../shared/plot';
import { SC } from '../../data/semiconductor';
import { BLD, OB_PARTS } from '../../data/building';
import { bold, clamp, easeAll, fillRect, isNarrow, isState, line, makeClock, mix, nf, textW, txt } from './_common';

const STATES = ['breakdown', 'silicon', 'generations'] as const;
type St = (typeof STATES)[number];

const AXMAX = 0.9;
const GROUP_IDS = ['module', 'power', 'cooling', 'support'] as const;
type GroupId = (typeof GROUP_IDS)[number];
const GKEY: Record<GroupId, string> = { module: 'groupModule', power: 'groupPower', cooling: 'groupCooling', support: 'groupSupport' };
const SI_X0_PCT = (um: number) => ((um * 1e-4) / BLD.X0_SI_CM.value) * 100;
const TOTAL = BLD.OB_BREAKDOWN.value;
const CHIP = OB_PARTS.find((p) => p.key === 'chip')!.pct;

interface PartGeo {
  key: string;
  group: GroupId;
  a: number;
  b: number;
  gi: number; // index within its group
}
const PARTS: PartGeo[] = [];
const GROUPS = GROUP_IDS.map((id) => ({ id, start: 0, end: 0 }));
{
  let acc = 0;
  for (const gr of GROUPS) {
    gr.start = acc;
    let i = 0;
    for (const p of OB_PARTS) {
      if (p.group !== gr.id) continue;
      PARTS.push({ key: p.key, group: gr.id, a: acc, b: acc + p.pct, gi: i++ });
      acc += p.pct;
    }
    gr.end = acc;
  }
}
const NEUTRAL_A = [0.55, 0.38, 0.5, 0.34, 0.45];

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const fmt = (s: string, o: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => o[k] ?? '');
    const clk = makeClock(ctx);
    let state: St = 'breakdown';
    let barsBuilt = false;

    const lv = { dim: 0, gen: 0, ghost: 0 };
    const tgt = { ...lv };
    const setTargets = () => {
      tgt.dim = state === 'silicon' ? 1 : 0;
      tgt.gen = state === 'generations' ? 1 : 0;
      tgt.ghost = state === 'silicon' && clk.t > 1.0 ? 1 : 0;
    };

    const partColor = (p: PartGeo): { c: string; a: number } => {
      if (p.key === 'chip') return { c: mix(th.fg, th.accent, lv.dim), a: NEUTRAL_A[0] + (0.95 - NEUTRAL_A[0]) * lv.dim };
      let c = th.fg;
      let a = NEUTRAL_A[p.gi % NEUTRAL_A.length];
      if (p.group === 'power') {
        c = th.accent;
        a = [0.9, 0.6, 0.38][p.gi];
      } else if (p.key === 'water') {
        c = th.accent2;
        a = 0.85;
      }
      return { c, a: a * (1 - 0.78 * lv.dim) };
    };

    // ---------------- breakdown + silicon -------------------------------------------------------------------------
    const drawBar = (g: CanvasRenderingContext2D, w: number, h: number, A: number) => {
      const narrow = isNarrow(w);
      const pad = narrow ? 14 : 28;
      const x0 = pad;
      const x1 = w - pad;
      const W = x1 - x0;
      const barH = narrow ? 28 : 38;
      const barY = clamp(h * 0.3, 96, 170);
      const bot = barY + barH;
      const X = (v: number) => x0 + (v / AXMAX) * W;
      const gP = (i: number) => (barsBuilt ? 1 : clk.p(i * 0.65, 0.6));

      // bar
      GROUPS.forEach((gr, gi) => {
        const end = gr.start + gP(gi) * (gr.end - gr.start);
        for (const p of PARTS) {
          if (p.group !== gr.id || end <= p.a) continue;
          const { c, a } = partColor(p);
          fillRect(g, X(p.a), barY, X(Math.min(p.b, end)) - X(p.a), barH, c, a * A);
        }
      });
      GROUPS.forEach((gr, gi) => {
        const end = gr.start + gP(gi) * (gr.end - gr.start);
        for (const p of PARTS) {
          if (p.group !== gr.id || end < p.b - 1e-9 || p.b >= TOTAL - 1e-9) continue;
          const sw = p.b >= gr.end - 1e-9 ? 2.5 : 1;
          fillRect(g, X(p.b) - sw / 2, barY - 1, sw, barH + 2, th.bg, A);
        }
      });

      // axis
      const ay = bot + 8;
      line(g, x0, ay, X(AXMAX), ay, th.fg, 1, 0.4 * A);
      for (const v of [0, 0.2, 0.4, 0.6, 0.8]) {
        line(g, X(v), ay, X(v), ay + 4, th.fg, 1, 0.5 * A);
        txt(g, nf(ctx, v, 1), X(v), ay + 14, { mono: true, color: th.fg, align: 'center', alpha: 0.6 * A });
      }
      txt(g, L('unit'), x1, ay + 30, { color: th.fg, align: 'right', alpha: 0.6 * A });

      // group labels
      const gl = (1 - lv.dim) * A;
      if (gl > 0.01) {
        const ends = [-1e9, -1e9];
        GROUPS.forEach((gr, gi) => {
          const name = L(GKEY[gr.id]);
          const val = `${nf(ctx, gr.end - gr.start, 2)} %`;
          const nameW = textW(g, name);
          const tw = nameW + 5 + textW(g, val, true);
          let lx = X(gr.start) + 1;
          if (lx < ends[0] + 10) lx = Math.min(Math.max(lx, ends[0] + 5), X(gr.end) - 1);
          let left = lx + 3;
          if (left + tw > x1) left = x1 - tw;
          const row = ends[0] > left - 8 ? 1 : 0;
          ends[row] = left + tw;
          const ly = barY - 16 - row * 18;
          const al = gl * gP(gi);
          line(g, lx, barY - 1, lx, ly + 8, th.fg, 1, 0.35 * al);
          txt(g, name, left, ly, { color: th.fg, alpha: 0.9 * al });
          txt(g, val, left + nameW + 5, ly, { mono: true, color: th.fg, alpha: 0.8 * al });
        });

        // part lists (wide only, and only if every entry fits without touching its neighbours)
        if (!narrow) {
          const items: { x: number; row: number; name: string; val: string; tw: number; nameW: number }[] = [];
          for (const gr of GROUPS) {
            PARTS.filter((p) => p.group === gr.id).forEach((p, r) => {
              const name = L(`p_${p.key}`);
              const val = nf(ctx, p.b - p.a, 3);
              const nameW = textW(g, name);
              const tw = nameW + 6 + textW(g, val, true);
              items.push({ x: gr.id === 'support' ? x1 - tw : X(gr.start) + 1, row: r, name, val, tw, nameW });
            });
          }
          let ok = true;
          for (const a of items) {
            if (a.x + a.tw > x1 + 0.5) ok = false;
            for (const b of items) if (a !== b && a.row === b.row && a.x < b.x + b.tw + 8 && b.x < a.x + a.tw + 8) ok = false;
          }
          if (ok) {
            for (const it of items) {
              const y = bot + 66 + it.row * 15;
              txt(g, it.name, it.x, y, { color: th.fg, alpha: 0.7 * gl });
              txt(g, it.val, it.x + it.nameW + 6, y, { mono: true, color: th.fg, alpha: 0.6 * gl });
            }
          }
        }
      }

      // silicon callout and as-built ghost
      if (lv.dim > 0.01) {
        const a = lv.dim * A;
        const cx = (x0 + X(CHIP)) / 2;
        line(g, cx, barY - 1, cx, barY - 11, th.accent, 1, a);
        const n = Math.round(TOTAL / CHIP);
        txt(g, `${L('silicon')} ${nf(ctx, CHIP, 3)} %`, x0, barY - 36, { color: th.accent, alpha: a });
        txt(g, fmt(L('ofTotal'), { n: nf(ctx, n) }), x0, barY - 20, { color: th.accent, alpha: 0.85 * a });
      }
      if (lv.ghost > 0.01) {
        const a = lv.ghost * A;
        const gy = bot + 54;
        const gh = narrow ? 12 : 14;
        const si = SI_X0_PCT(BLD.THICK_OB_UM.value);
        fillRect(g, x0, gy, X(CHIP) - x0, gh, th.accent, 0.9 * a);
        g.save();
        g.strokeStyle = th.accent;
        g.lineWidth = 1;
        g.globalAlpha = a;
        g.setLineDash([3, 3]);
        g.strokeRect(X(CHIP) + 0.5, gy + 0.5, X(si) - X(CHIP) - 1, gh - 1);
        g.restore();
        const n = Math.round(BLD.X0_OB_BUILT_PCT.value / si);
        const s = fmt(L(narrow ? 'asBuiltS' : 'asBuilt'), { t: nf(ctx, BLD.THICK_OB_UM.value), n: nf(ctx, n) });
        txt(g, s, X(si) + 8, gy + gh / 2, { color: th.accent, alpha: 0.9 * a });
      }
    };

    // ---------------- generations -------------------------------------------------------------------------------------
    const GENS = [
      { k: 'ITS1', v: BLD.X0_ITS1_PCT.value, r: BLD.R0_ITS1_MM.value, si: 0, siUm: 0, tdr: 0, design: false },
      { k: 'ITS2', v: BLD.X0_IB_BUILT_PCT.value, r: BLD.R_LAYERS_MM.value[0], si: SI_X0_PCT(BLD.THICK_IB_UM.value), siUm: BLD.THICK_IB_UM.value, tdr: BLD.X0_IB_TDR_PCT.value, design: false },
      { k: 'ITS3', v: SC.ITS3_X0_PCT.value, r: SC.ITS3_R_INNER_MM.value, si: SI_X0_PCT(SC.ITS3_SENSOR_THICKNESS_UM.value), siUm: SC.ITS3_SENSOR_THICKNESS_UM.value, tdr: 0, design: true },
    ];
    const VMAX = BLD.X0_ITS1_PCT.value;

    const drawGen = (g: CanvasRenderingContext2D, w: number, h: number, A: number) => {
      const narrow = isNarrow(w);
      const gp = (i: number) => (state === 'generations' ? clk.p(0.3 + i * 0.9, 0.8) : 1);
      const val = (v: number) => `${nf(ctx, v, 2)} ${L('unit')}`;
      if (!narrow) {
        const pad = 28;
        const yb = h - 96;
        const yt = 60;
        const S = (yb - yt) / VMAX;
        const colW = (w - 2 * pad) / 3;
        GENS.forEach((d, i) => {
          const cx = pad + colW * (i + 0.5);
          const bw = Math.min(84, colW * 0.42);
          const bx = cx - bw / 2;
          const p = gp(i);
          const hh = d.v * S * p;
          fillRect(g, bx, yb - hh, bw, hh, th.fg, 0.38 * A);
          const sh = Math.min(d.si * S * p, hh);
          if (d.si) fillRect(g, bx, yb - sh, bw, sh, th.accent, 0.9 * A);
          line(g, bx - 6, yb, bx + bw + 6, yb, th.fg, 1, 0.5 * A);
          if (d.tdr) {
            const ty = yb - d.tdr * S;
            line(g, bx - 5, ty, bx + bw + 5, ty, th.fg, 1.2, 0.9 * A * p);
            txt(g, `${L('designTag')} ${nf(ctx, d.tdr, 1)}`, bx + bw + 9, ty, { mono: true, color: th.fg, alpha: 0.7 * A * p });
          }
          if (d.si) txt(g, fmt(L('siThick'), { t: nf(ctx, d.siUm) }), bx + bw + 9, yb - Math.min(d.si * S, 20) / 2 - 1, { color: th.accent, alpha: 0.9 * A * p });
          const ty = yb - hh - 12;
          txt(g, val(d.v), cx, ty, { mono: true, color: th.fg, align: 'center', alpha: 0.9 * A * p });
          if (d.design) txt(g, L('designTag'), cx, ty - 16, { color: th.fg, align: 'center', alpha: 0.65 * A * p });
          bold(g, d.k, cx, yb + 20, { color: th.fg, alpha: A });
          txt(g, L('firstLayer'), cx - 2, yb + 40, { color: th.fg, align: 'right', alpha: 0.65 * A });
          txt(g, `${nf(ctx, d.r)} mm`, cx + 2, yb + 40, { mono: true, color: th.fg, align: 'left', alpha: 0.8 * A });
        });
      } else {
        const pad = 14;
        const top = 22;
        const rowH = clamp((h - top - 24) / 3, 70, 118);
        const maxW = w - 2 * pad - 92;
        GENS.forEach((d, i) => {
          const y = top + i * rowH;
          const p = gp(i);
          const bh = 22;
          const by = y + 12;
          const bw = (d.v / VMAX) * maxW * p;
          const title = d.k === 'ITS3' ? L('its3S') : d.k;
          bold(g, title, pad, y, { color: th.fg, alpha: A });
          const t0 = pad + textW(g, title, false, true) + 8;
          txt(g, L('firstLayerS'), t0, y, { color: th.fg, alpha: 0.65 * A });
          txt(g, `${nf(ctx, d.r)} mm`, t0 + textW(g, L('firstLayerS')) + 5, y, { mono: true, color: th.fg, alpha: 0.8 * A });
          fillRect(g, pad, by, bw, bh, th.fg, 0.38 * A);
          if (d.si) fillRect(g, pad, by, Math.min((d.si / VMAX) * maxW * p, bw), bh, th.accent, 0.9 * A);
          line(g, pad, by - 3, pad, by + bh + 3, th.fg, 1, 0.5 * A);
          txt(g, val(d.v), pad + bw + 8, by + bh / 2, { mono: true, color: th.fg, alpha: 0.9 * A * p });
          if (d.tdr) {
            const tx = pad + (d.tdr / VMAX) * maxW;
            line(g, tx, by - 4, tx, by + bh + 4, th.fg, 1.2, 0.9 * A * p);
            txt(g, `${L('designTag')} ${nf(ctx, d.tdr, 1)}`, tx + 5, by + bh + 14, { mono: true, color: th.fg, alpha: 0.7 * A * p });
          }
          if (d.si) txt(g, L('siliconWord'), pad, by + bh + 14, { color: th.accent, alpha: 0.9 * A * p });
        });
      }
    };

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      tgt.ghost = state === 'silicon' && clk.t > 1.0 ? 1 : 0;
      if (ctx.reducedMotion) Object.assign(lv, tgt);
      else easeAll(lv, tgt, dt, 0.4);
      g.font = FONT_MONO;
      const aBar = 1 - lv.gen;
      if (aBar > 0.01) drawBar(g, w, h, aBar);
      if (lv.gen > 0.01) drawGen(g, w, h, lv.gen);
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        const next = isState(STATES, st, 'breakdown');
        if (next === state && !o.immediate && !ctx.reducedMotion) return;
        const prev = state;
        state = next;
        if (state !== 'breakdown') barsBuilt = true;
        else if (!(prev === 'silicon' && barsBuilt)) barsBuilt = false;
        clk.reset();
        if (o.immediate || ctx.reducedMotion) {
          clk.finish();
          if (state === 'breakdown') barsBuilt = true;
          setTargets();
          Object.assign(lv, tgt);
        } else setTargets();
        c.invalidate();
      },
      resize: c.resize,
      setActive: c.setActive,
      dispose: c.dispose,
    };
  },
};
export default mod;
