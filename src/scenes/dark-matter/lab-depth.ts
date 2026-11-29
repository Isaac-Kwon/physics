/**
 * dm.lab-depth — gallery figure per underground lab (one state per lab), common scales:
 *   top    : rock overburden above the lab hall, vertical axis 0-2500 m (same for every lab); labelled with the vertical rock
 *            thickness and the muon-attenuation equivalent in metres of water (m.w.e.). The hall is drawn at a fixed small
 *            height (not to scale).
 *   bottom : residual cosmic-muon flux on a log axis (per m^2 per day), against the surface value
 *            (~1 per cm^2 per minute = 1.4e7 per m^2 per day).
 * Values are approximate and listed in docs/scenes/dark-matter.md.
 */
import type { SceneModule } from '../shared/types';
import { createStage, txt } from './_dm1-common';
import { line, rect } from '../common/_draw';

const STATES = ['lngs', 'yemilab', 'surf', 'snolab', 'cjpl'] as const;
// depth: vertical rock (m); mwe: m water equivalent; flux: muons / m^2 / day (approx.); tex: display strings
const LABS: Record<string, { depth: number; mwe: number; flux: number; fluxTex: string; factorTex: string }> = {
  lngs: { depth: 1400, mwe: 3800, flux: 30, fluxTex: '\\approx 30', factorTex: '5\\times10^{5}' },
  yemilab: { depth: 1000, mwe: 2500, flux: 100, fluxTex: '\\approx 100', factorTex: '1.4\\times10^{5}' },
  surf: { depth: 1478, mwe: 4300, flux: 4, fluxTex: '\\approx 4', factorTex: '4\\times10^{6}' },
  snolab: { depth: 2070, mwe: 6000, flux: 0.27, fluxTex: '\\approx 0.3', factorTex: '5\\times10^{7}' },
  cjpl: { depth: 2400, mwe: 6700, flux: 0.17, fluxTex: '\\approx 0.2', factorTex: '8\\times10^{7}' },
};
const SURFACE = 1.44e7; // per m^2 per day
const D_MAX = 2500;
const LG_MIN = -1;
const LG_MAX = 8;
type P = { depth: number; lg: number };
const TARGETS = Object.fromEntries(STATES.map((s) => [s, { depth: LABS[s].depth, lg: Math.log10(LABS[s].flux) }])) as Record<string, P>;
const num = (n: number) => n.toLocaleString('en-US');

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx) {
    const L = (k: string) => ctx.label(k);
    const { fg, accent } = ctx.theme;
    return createStage<P>(ctx, {
      states: STATES,
      targets: TARGETS,
      tau: 0.5,
      draw(g, s, p, env) {
        const { w, h } = s;
        const lab = LABS[env.state] ?? LABS.lngs;
        const sy = 26; // surface y
        const by = Math.round(h * 0.55); // y of D_MAX
        const Y = (d: number) => sy + ((by - sy) * d) / D_MAX;
        const sx = 46; // strip x
        const sw = 46;
        // axis
        txt(g, L('depth'), 8, 8, { color: fg, alpha: 0.65 });
        for (const d of [0, 1000, 2000]) {
          line(g, sx - 4, Y(d), sx, Y(d), fg, 1, 0.5);
          txt(g, num(d), sx - 7, Y(d), { color: fg, mono: true, align: 'right', alpha: 0.65 });
        }
        line(g, sx, sy, sx, by, fg, 1, 0.5);
        // rock
        const yh = Y(p.depth);
        g.save();
        g.beginPath();
        g.rect(sx, sy, sw, yh - sy);
        g.clip();
        g.fillStyle = fg;
        g.globalAlpha = 0.1;
        g.fillRect(sx, sy, sw, yh - sy);
        g.globalAlpha = 0.22;
        g.strokeStyle = fg;
        g.lineWidth = 1;
        g.beginPath();
        for (let x = sx - (yh - sy); x < sx + sw; x += 7) {
          g.moveTo(x, yh);
          g.lineTo(x + (yh - sy), sy);
        }
        g.stroke();
        g.restore();
        line(g, sx, sy, sx + sw, sy, fg, 1.5, 0.85);
        txt(g, L('surface'), sx + sw + 12, sy - 11, { color: fg, alpha: 0.75 });
        // lab hall (fixed height, not to scale)
        rect(g, sx - 3, yh, sw + 6, 7, accent, 1.5, 1, 0.45);
        txt(g, L('hall'), sx + sw + 12, yh + 4, { color: accent, alpha: 0.95 });
        // thickness dimension
        const dx = sx + sw + 6;
        line(g, dx, sy + 2, dx, yh - 2, fg, 1, 0.5);
        line(g, dx - 3, sy + 2, dx + 3, sy + 2, fg, 1, 0.5);
        line(g, dx - 3, yh - 2, dx + 3, yh - 2, fg, 1, 0.5);
        const my = Math.max(Math.min((sy + yh) / 2 - 8, yh - 30), sy + 10);
        txt(g, `${num(lab.depth)} m ${L('rock')}`, dx + 8, my, { color: fg, alpha: 0.95 });
        txt(g, `≈ ${num(lab.mwe)} ${L('mwe')}`, dx + 8, my + 16, { color: fg, alpha: 0.75 });

        // flux (log bars)
        const bx = 16;
        const bw = w - 32;
        const X = (lg: number) => bx + (bw * (lg - LG_MIN)) / (LG_MAX - LG_MIN);
        let y = by + 28;
        const row = (label: string, lg: number, color: string, a: number) => {
          txt(g, label, bx, y, { color: fg, alpha: 0.9 });
          rect(g, bx, y + 8, Math.max(2, X(lg) - bx), 8, color, 1, 1, a);
          y += 36;
        };
        row(`${L('surfFlux')} $1.4\\times10^{7}$`, Math.log10(SURFACE), fg, 0.35);
        row(`${L('labFlux')} $${lab.fluxTex}$ ($${lab.factorTex}$ ${L('fewer')})`, p.lg, accent, 0.85);
        // axis
        const ay = y - 6;
        line(g, bx, ay, bx + bw, ay, fg, 1, 0.5);
        for (const e of [0, 2, 4, 6, 8]) {
          line(g, X(e), ay, X(e), ay + 4, fg, 1, 0.5);
          txt(g, `$10^{${e}}$`, X(e), ay + 13, { color: fg, align: 'center', alpha: 0.65 });
        }
        txt(g, L('axis'), bx + bw, ay + 29, { color: fg, align: 'right', alpha: 0.65 });
      },
    });
  },
};
export default mod;
