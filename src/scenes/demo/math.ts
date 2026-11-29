/**
 * demo.math — grid of TeX-label examples for src/scenes/shared/math-label.ts (lab check, light and dark).
 */
import type { SceneModule } from '../shared/types';
import { createCanvas2D } from '../shared/canvas2d';
import { drawMath, drawRichLabel, mathFontsReady } from '../shared/math-label';
import { plot } from '../shared/plot';

const EXAMPLES = [
  '\\sqrt{s_{NN}} = 5.36\\,\\mathrm{TeV}',
  'p_T\\ (\\mathrm{GeV}/c),\\quad \\eta,\\ \\varphi,\\ \\chi^2/\\mathrm{ndf}',
  'E_T,\\ \\mu_B,\\ T_c \\approx 156\\,\\mathrm{MeV}',
  '{}^{100}\\mathrm{Mo}\\to{}^{100}\\mathrm{Ru},\\ {}^{208}\\mathrm{Pb}',
  '\\sqrt{x^2+y^2}\\approx 10^{-3}',
  '\\bar{p}\\,p,\\ \\bar{\\nu}_e,\\ \\Delta m^2_{21},\\ e^+e^-',
  'v_2\\{4\\}\\ \\gtrsim\\ 0.05\\times\\Lambda_{QCD}',
  '\\sigma\\sim 10^{-47}\\,\\mathrm{cm}^2,\\ \\alpha_s\\le 0.3',
  '\\frac{dN}{d\\eta}\\ \\pm\\ \\tau^{x^{2}}_{\\mu},\\ dN/d\\varphi \\propto 1+2v_2\\cos 2\\varphi',
  '\\sigma/E = a/\\sqrt{E}\\oplus b,\\ R_{AA},\\ \\text{text mode } 5\\%',
];

const mod: SceneModule = {
  states: ['all'],
  lightReady: true,
  async mount(ctx) {
    await mathFontsReady();
    const c = createCanvas2D(ctx, (g, s) => {
      g.fillStyle = ctx.theme.fg;
      const size = 20;
      EXAMPLES.forEach((tex, i) => {
        drawMath(g, tex, 16, 28 + i * 34, { size, baseline: 'middle' });
      });
      const y0 = 28 + EXAMPLES.length * 34;
      g.fillStyle = ctx.theme.fg;
      drawRichLabel(g, 'Collision energy $\\sqrt{s_{NN}}$ (TeV), plain sans text', 16, y0, { size: 14, baseline: 'middle' });
      const pw = Math.min(420, s.w - 80);
      const p = plot(
        g,
        ctx,
        { x: 56, y: y0 + 34, w: pw, h: 110 },
        { min: 0, max: 5, label: '$p_T$ (GeV/$c$)' },
        { min: 0, max: 0.3, label: '$v_2\\{2\\}$ vs $\\sqrt{s_{NN}}$' },
      );
      p.axes();
      p.curve((x) => 0.2 * (1 - Math.exp(-x)), { color: ctx.theme.accent });
      p.text(3, 0.08, '$\\pi^{\\pm}$, $K^0_S$', { align: 'left' });
    });
    c.animate = false;
    c.invalidate();
    return { setState() {}, setProgress() {}, resize: c.resize, setActive: c.setActive, dispose: c.dispose };
  },
};
export default mod;
