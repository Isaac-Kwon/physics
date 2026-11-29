/**
 * dm.channels — one crossing-symmetric diagram, read three ways. Left legs are dark matter χ, right legs are Standard Model particles,
 * the blob in the middle is the unknown interaction. Only the direction of time (the compass at the top left) and the arrows on the legs change:
 *   direct    time ↓  χ + N → χ + N       (top legs in, bottom legs out; the nucleus recoils)
 *   indirect  time →  χ χ → SM SM         (left legs in; products γ, e⁺, p̄, ν leave)
 *   collider  time ←  SM SM → χ χ         (right legs in; χ legs are dashed: they leave the detector unseen, missing energy)
 * Marks: the arrowhead on each leg shows whether that particle is incoming or outgoing; its size follows the blend between readings.
 */
import type { SceneModule } from '../shared/types';
import { createStage, arrow, txt, type G } from './_dm1-common';

const STATES = ['direct', 'indirect', 'collider'] as const;
type P = { wd: number; wi: number; wc: number; ang: number; ul: number; ll: number; ur: number; lr: number };
const TARGETS: Record<string, P> = {
  direct: { wd: 1, wi: 0, wc: 0, ang: Math.PI / 2, ul: 1, ur: 1, ll: -1, lr: -1 },
  indirect: { wd: 0, wi: 1, wc: 0, ang: 0, ul: 1, ll: 1, ur: -1, lr: -1 },
  collider: { wd: 0, wi: 0, wc: 1, ang: Math.PI, ul: -1, ll: -1, ur: 1, lr: 1 },
};

function wavy(g: G, x0: number, y0: number, x1: number, y1: number, amp = 3.5, wl = 11) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  g.beginPath();
  for (let d = 0; d <= len; d += 1.5) {
    const o = amp * Math.sin((d / wl) * Math.PI * 2);
    const x = x0 + ux * d - uy * o;
    const y = y0 + uy * d + ux * o;
    d === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx) {
    const L = (k: string) => ctx.label(k);
    const { accent, accent2, fg } = ctx.theme;
    let lastState = '';
    let tEntry = 0;
    return createStage<P>(ctx, {
      states: STATES,
      targets: TARGETS,
      loop: STATES,
      draw(g, s, p, env) {
        const { w: W, h: H } = s;
        const cx = W / 2;
        const compact = W < 520;
        const cy = H * (compact ? 0.5 : 0.54);
        const Lx = Math.min(W * 0.26, 260);
        const Ly = Math.min(H * (compact ? 0.19 : 0.24), 150);
        const legs = [
          { id: 'ul', x: cx - Lx, y: cy - Ly, chi: true, k: p.ul },
          { id: 'll', x: cx - Lx, y: cy + Ly, chi: true, k: p.ll },
          { id: 'ur', x: cx + Lx, y: cy - Ly, chi: false, k: p.ur },
          { id: 'lr', x: cx + Lx, y: cy + Ly, chi: false, k: p.lr },
        ];
        // legs
        for (const l of legs) {
          g.save();
          g.strokeStyle = l.chi ? accent : fg;
          g.globalAlpha = l.chi ? 1 : 0.8;
          g.lineWidth = l.chi ? 2 : 1.5;
          g.setLineDash(l.chi && p.wc > 0.5 ? [7, 5] : []);
          g.beginPath();
          g.moveTo(l.x, l.y);
          g.lineTo(cx, cy);
          g.stroke();
          g.restore();
          // arrowhead at 55 % of the way: points toward the vertex for an incoming particle (k > 0)
          const mx = l.x + (cx - l.x) * 0.5;
          const my = l.y + (cy - l.y) * 0.5;
          const dx = (cx - l.x) / Math.hypot(cx - l.x, cy - l.y);
          const dy = (cy - l.y) / Math.hypot(cx - l.x, cy - l.y);
          const sz = 6 * Math.abs(l.k);
          if (sz > 0.5) {
            const sg = Math.sign(l.k);
            arrow(g, mx - dx * sg * 7, my - dy * sg * 7, mx + dx * sg * 7, my + dy * sg * 7, { color: l.chi ? accent : fg, head: sz + 3 * Math.abs(l.k), width: 0.1, alpha: l.chi ? 1 : 0.85 });
          }
        }
        // vertex
        g.fillStyle = accent2;
        g.globalAlpha = 0.95;
        g.beginPath();
        g.arc(cx, cy, 14, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = fg;
        g.globalAlpha = 0.6;
        g.lineWidth = 1;
        g.stroke();
        g.globalAlpha = 1;
        g.strokeStyle = fg;
        g.globalAlpha = 0.35;
        g.beginPath();
        g.moveTo(cx, cy + 16);
        g.lineTo(cx, cy + Ly + 10);
        g.stroke();
        g.globalAlpha = 1;
        txt(g, L('unknown'), cx, cy + Ly + 24, { align: 'center', alpha: 0.8 });

        // labels on the corners
        const lab = (k: string, x: number, y: number, align: CanvasTextAlign, a: number, color?: string) => {
          if (a > 0.01) txt(g, L(k), x, y, { align, alpha: a, color });
        };
        const lx = cx - Lx - 10;
        const rx = cx + Lx + 10;
        lab('chi', lx, cy - Ly, 'right', 0.95, accent);
        lab('chi', lx, cy + Ly, 'right', 0.95, accent);
        lab('nucleusIn', rx, cy - Ly, 'left', p.wd);
        lab('nucleusOut', rx, cy + Ly, 'left', p.wd);
        lab('sm', rx, cy - Ly, 'left', p.wc);
        lab('sm', rx, cy + Ly, 'left', p.wc);
        // direct: recoil track on the outgoing nucleus leg
        if (p.wd > 0.01) {
          g.save();
          g.globalAlpha = p.wd;
          g.strokeStyle = fg;
          g.lineWidth = 3.5;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(cx + Lx * 0.78, cy + Ly * 0.78);
          g.lineTo(cx + Lx, cy + Ly);
          g.stroke();
          g.restore();
          txt(g, L('recoil'), rx, cy + Ly + 18, { align: 'left', alpha: 0.9 * p.wd });
        }
        // indirect: products leave the outgoing legs
        if (p.wi > 0.01) {
          g.save();
          g.globalAlpha = p.wi;
          g.strokeStyle = fg;
          g.lineWidth = 1.25;
          wavy(g, cx + Lx, cy - Ly, cx + Lx + Math.min(70, W * 0.1), cy - Ly - 28);
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(cx + Lx, cy + Ly);
          g.lineTo(cx + Lx + Math.min(70, W * 0.1), cy + Ly + 28);
          g.stroke();
          g.restore();
          txt(g, L('gamma'), cx + Lx + Math.min(70, W * 0.1) + 6, cy - Ly - 28, { align: 'left', alpha: 0.9 * p.wi });
          txt(g, L('anti'), cx + Lx + Math.min(70, W * 0.1) + 6, cy + Ly + 28, { align: 'left', alpha: 0.9 * p.wi });
        }
        // collider: missing energy arrow
        if (p.wc > 0.01) {
          const ax1 = Math.max(12, lx - 50);
          arrow(g, lx - 30, cy, ax1, cy, { color: accent, width: 2, head: 8, alpha: p.wc });
          txt(g, L('missing'), compact ? 6 : (lx - 30 + ax1) / 2, cy - 14, { align: compact ? 'left' : 'center', color: accent, alpha: p.wc });
        }

        // ---- the sweeping equal-time line: which particles exist at one moment ----
        // Time runs along T (the compass). A dashed line perpendicular to T sweeps from the past to the future; where it crosses a leg
        // there is a particle at that moment. Before the vertex the two crossing points close in; after it they move apart.
        const Tx = Math.cos(p.ang);
        const Ty = Math.sin(p.ang);
        const Px = -Ty;
        const Py = Tx;
        const D = Math.abs(Lx * Tx) + Math.abs(Ly * Ty);
        if (env.state !== lastState) {
          lastState = env.state;
          tEntry = env.t;
        }
        const SW = 4.2;
        const CYC = SW + 1.8;
        let sPos = -0.45 * D;
        let sAlpha = 1;
        if (!ctx.reducedMotion) {
          const tt = env.t - tEntry - 1.0; // wait for the diagram to finish rotating
          const cyc = tt < 0 ? -1 : tt % CYC;
          if (cyc < 0) sAlpha = 0;
          else {
            const fr = Math.min(1, cyc / SW);
            sPos = D * (-1.12 + 2.24 * fr);
            sAlpha = Math.min(1, cyc / 0.35) * (cyc > SW + 1.2 ? Math.max(0, 1 - (cyc - SW - 1.2) / 0.5) : 1);
          }
        }
        let phase: 'before' | 'at' | 'after' = 'at';
        if (sAlpha > 0.01) {
          const half = Math.abs(Px) * Lx + Math.abs(Py) * Ly + 28;
          const ox = cx + Tx * sPos;
          const oy = cy + Ty * sPos;
          g.save();
          g.strokeStyle = accent;
          g.globalAlpha = 0.75 * sAlpha;
          g.lineWidth = 1.5;
          g.setLineDash([6, 5]);
          g.beginPath();
          g.moveTo(ox - Px * half, oy - Py * half);
          g.lineTo(ox + Px * half, oy + Py * half);
          g.stroke();
          g.restore();
          const dots: { x: number; y: number; chi: boolean; side: number }[] = [];
          for (const l of legs) {
            const ta = (l.x - cx) * Tx + (l.y - cy) * Ty; // time coordinate of the leg's outer end
            if (Math.abs(ta) < 1) continue;
            const f = sPos / ta;
            if (f < 0 || f > 1) continue;
            dots.push({ x: cx + (l.x - cx) * f, y: cy + (l.y - cy) * f, chi: l.chi, side: Math.sign(ta) });
          }
          for (const sd of [-1, 1]) {
            const pair = dots.filter((d) => d.side === sd);
            if (pair.length === 2) {
              g.save();
              g.strokeStyle = accent;
              g.globalAlpha = 0.95 * sAlpha;
              g.lineWidth = 3.5;
              g.lineCap = 'round';
              g.beginPath();
              g.moveTo(pair[0].x, pair[0].y);
              g.lineTo(pair[1].x, pair[1].y);
              g.stroke();
              g.restore();
            }
          }
          for (const d of dots) {
            g.save();
            g.globalAlpha = sAlpha;
            g.fillStyle = d.chi ? accent : fg;
            g.strokeStyle = ctx.theme.bg;
            g.lineWidth = 2;
            g.beginPath();
            g.arc(d.x, d.y, 5.5, 0, Math.PI * 2);
            g.stroke();
            g.fill();
            g.restore();
          }
          phase = Math.abs(sPos) < 0.07 * D ? 'at' : sPos < 0 ? 'before' : 'after';
        }
        // caption: what exists at the moment of the line
        const st = env.state;
        const capKey = phase === 'at' ? 'at' : st + (phase === 'before' ? 'Before' : 'After');
        if (sAlpha > 0.01) {
          txt(g, L(capKey), cx, H - (compact ? 34 : 40), { align: 'center', alpha: 0.95 * sAlpha, color: accent });
          txt(g, L('howto'), cx, H - (compact ? 14 : 20), { align: 'center', alpha: 0.65 });
        }

        // time compass: a large arrow that turns with the reading
        const kc = compact ? 0.6 : 1;
        const tx = compact ? 38 : 62;
        const ty = compact ? 40 : 66;
        g.save();
        g.strokeStyle = fg;
        g.globalAlpha = 0.22;
        g.lineWidth = 1;
        g.beginPath();
        g.arc(tx, ty, 42 * kc, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        arrow(g, tx - Tx * 32 * kc, ty - Ty * 32 * kc, tx + Tx * 36 * kc, ty + Ty * 36 * kc, { color: fg, width: 3, head: 11 * kc + 2, alpha: 0.95 });
        txt(g, L('time'), tx, ty + 56 * kc, { align: 'center', alpha: 0.95, color: fg });
        const tl = (k: string, a: number) => a > 0.01 && txt(g, L(k), tx + 58 * kc, compact ? ty : ty - 34, { alpha: a });
        tl('titleDirect', p.wd);
        tl('titleIndirect', p.wi);
        tl('titleCollider', p.wc);
      },
    });
  },
};
export default mod;
