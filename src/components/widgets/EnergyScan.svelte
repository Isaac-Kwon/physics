<script lang="ts">
  /*
   * Chemical freeze-out, smooth fit to statistical-hadronization results (Andronic, Braun-Munzinger, Redlich, Stachel,
   * Nature 561 (2018) 321):  T_ch = 158.4 MeV / (1 + exp(2.60 - ln(sqrt s / GeV)/0.45)),  mu_B = 1307.5 MeV / (1 + 0.288 sqrt s / GeV).
   * Crossover band and critical-point region: the same model as hi.phase-diagram (src/scenes/heavy-ion/_hi8-phase.ts).
   */
  import './_widget.css';
  import { scaleLinear } from 'd3';
  import { useT, type Lang } from '../../i18n';
  import { formatNumber } from '../../lib/format';
  import { rich } from './_tex';
  import { SQRTS_MAX, SQRTS_MIN, sqrtsFromT, tFromSqrts } from './_physics';
  import { CP_REGION, MU_LATTICE, muOfS, tOfS, tcOf } from '../../scenes/heavy-ion/_hi8-phase';

  let { lang = 'en' }: { lang?: Lang } = $props();
  const t = useT(lang);
  const fmt = (n: number, d = 0) => formatNumber(lang, n, { maximumFractionDigits: d });
  const sig = (n: number) => formatNumber(lang, n, { maximumSignificantDigits: 3 });
  // energies: TeV from 1000 GeV up
  const eVal = (g: number) => (g >= 1000 ? sig(g / 1000) : sig(g));
  const eUnit = (g: number) => (g >= 1000 ? 'TeV' : 'GeV');

  let tt = $state(tFromSqrts(19.6));
  const s = $derived(sqrtsFromT(tt));
  const mu = $derived(muOfS(s));
  const T = $derived(tOfS(s));
  const marks = [2.4, 7.7, 19.6, 62.4, 200, 5360];

  const W = 480, H = 330, L = 44, B = 40, Tp = 12, Rt = 12;
  const x = scaleLinear().domain([0, 1000]).range([L, W - Rt]);
  const y = scaleLinear().domain([0, 200]).range([H - B, Tp]);
  // freeze-out curve, sampled in sqrt(s) from the top of the slider down to its bottom
  const curve = Array.from({ length: 121 }, (_, i) => {
    const sv = sqrtsFromT(1 - i / 120);
    return `${i ? 'L' : 'M'}${x(muOfS(sv)).toFixed(1)} ${y(tOfS(sv)).toFixed(1)}`;
  }).join('');
  // lattice crossover: a +-5 MeV band to 300 MeV (beyond that it is an extrapolation)
  const band = (() => {
    const n = 30;
    const up = Array.from({ length: n + 1 }, (_, i) => (i / n) * MU_LATTICE).map((m, i) => `${i ? 'L' : 'M'}${x(m).toFixed(1)} ${y(tcOf(m) + 5).toFixed(1)}`);
    const dn = Array.from({ length: n + 1 }, (_, i) => MU_LATTICE * (1 - i / n)).map((m) => `L${x(m).toFixed(1)} ${y(tcOf(m) - 5).toFixed(1)}`);
    return up.join('') + dn.join('') + 'Z';
  })();
</script>

<div class="w">
  <h3 class="w-title">{t('widget.EnergyScan.title')}</h3>
  <div class="w-ctl">
    <label for="es-s"><span>{@html rich(t('widget.EnergyScan.slider'))}</span><span class="w-val">{eVal(s)} <span class="w-unit">{eUnit(s)}</span></span></label>
    <input id="es-s" type="range" min="0" max="1" step="0.001" bind:value={tt} aria-valuetext="{eVal(s)} {eUnit(s)}" />
    <div class="w-marks">
      {#each marks as m}
        <button type="button" onclick={() => (tt = tFromSqrts(Math.min(Math.max(m, SQRTS_MIN), SQRTS_MAX)))}>{m >= 1000 ? fmt(m / 1000, 2) : fmt(m, 1)} {eUnit(m)}</button>
      {/each}
    </div>
  </div>
  <div class="w-body">
    <figure class="w-fig">
      <svg class="w-svg" viewBox="0 0 {W} {H}" role="img" aria-label={t('widget.EnergyScan.view')}>
        <line class="axis" x1={L} x2={W - Rt} y1={H - B} y2={H - B} />
        <line class="axis" x1={L} x2={L} y1={Tp} y2={H - B} />
        {#each [0, 200, 400, 600, 800, 1000] as v}
          <line class="axis" x1={x(v)} x2={x(v)} y1={H - B} y2={H - B + 4} />
          <text class="n" x={x(v)} y={H - B + 16} text-anchor="middle">{v}</text>
        {/each}
        {#each [0, 50, 100, 150, 200] as v}
          <line class="axis" x1={L - 4} x2={L} y1={y(v)} y2={y(v)} />
          <text class="n" x={L - 7} y={y(v) + 4} text-anchor="end">{v}</text>
        {/each}
        <foreignObject x={(L + W) / 2 - 60} y={H - 24} width="120" height="20"><div class="tex-c">{@html rich('$\\mu_B$ (MeV)')}</div></foreignObject>
        <foreignObject x={L + 6} y={Tp - 2} width="90" height="20"><div class="tex-l">{@html rich('$T$ (MeV)')}</div></foreignObject>

        <!-- crossover band, lattice, mu_B ~ 0, T ~ 155-160 MeV -->
        <path class="band" d={band} />
        <text class="halo" x={x(0) + 4} y={y(178)}>{t('widget.EnergyScan.crossover')}</text>

        <!-- hypothetical critical-point region -->
        <ellipse cx={x(CP_REGION.mu)} cy={y(CP_REGION.T)} rx={x(CP_REGION.rMu) - x(0)} ry={y(0) - y(CP_REGION.rT)} fill="none" stroke="var(--fg-faint)" stroke-dasharray="4 4" />
        <text class="halo" x={x(CP_REGION.mu)} y={y(CP_REGION.T + CP_REGION.rT) - 6} text-anchor="middle">{t('widget.EnergyScan.critical')}</text>

        <path d={curve} class="ink" />
        <text class="halo" x={x(790)} y={y(38)} text-anchor="end">{t('widget.EnergyScan.curve')}</text>
        {#each marks as m}
          <circle cx={x(muOfS(m))} cy={y(tOfS(m))} r="2.5" fill="var(--bg)" stroke="var(--fg)" />
        {/each}

        <line x1={x(mu)} x2={x(mu)} y1={y(T)} y2={H - B} stroke="var(--accent)" stroke-dasharray="3 3" />
        <line x1={L} x2={x(mu)} y1={y(T)} y2={y(T)} stroke="var(--accent)" stroke-dasharray="3 3" />
        <circle cx={x(mu)} cy={y(T)} r="5.5" class="accfill" />
        <text class="strong halo" x={x(mu) + 9} y={y(T) - 10}>{t('widget.EnergyScan.now')}</text>
      </svg>
      <figcaption>{t('widget.EnergyScan.view')}</figcaption>
    </figure>
    <div aria-live="polite">
      <dl class="w-read">
        <dt>{@html rich('$\\sqrt{s_{NN}}$')}</dt><dd>{eVal(s)}<span class="w-unit">{eUnit(s)}</span></dd>
        <dt>{@html rich(t('widget.EnergyScan.mu'))}</dt><dd>{fmt(mu)}<span class="w-unit">MeV</span></dd>
        <dt>{@html rich(t('widget.EnergyScan.T'))}</dt><dd>{fmt(T)}<span class="w-unit">MeV</span></dd>
      </dl>
    </div>
  </div>
  <p class="w-note">{@html rich(t('widget.EnergyScan.note'))}</p>
</div>

<style>
  .tex-c,
  .tex-l {
    font-size: 12px;
    color: var(--fg-muted);
    line-height: 20px;
  }
  .tex-c {
    text-align: center;
  }
</style>
