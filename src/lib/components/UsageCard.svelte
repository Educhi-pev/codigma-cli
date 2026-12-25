<script>
  import { usageLog, aiProviders, agents, now, fetchTokenUsage } from '../stores.js';
  import { formatReset, formatTokens, percentLeft } from '../domain/usage.ts';
  import { AI_LOGOS } from '../ai-logos.js';
  import { language, tr } from '../i18n.ts';

  let { cli, bottom = 0, left = 0 } = $props();

  const DAY = 86_400_000;
  const logo = $derived(AI_LOGOS[cli]);
  const provider = $derived($aiProviders.find((p) => p.id === cli));
  const running = $derived($agents.filter((a) => a.cli === cli && a.status !== 'exited').length);

  let usage = $state(null);
  let failed = $state(false);

  $effect(() => {
    const id = cli;
    usage = null;
    failed = false;
    fetchTokenUsage(id)
      .then((u) => id === cli && (usage = u))
      .catch(() => id === cli && (failed = true));
  });

  const hasTokens = $derived(Boolean(usage?.supported));

  function key(t) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // últimos 7 días, hoy a la derecha (como el gráfico del video)
  const days = $derived.by(() => {
    const entry = $usageLog[cli] ?? { seconds: {}, sessions: {} };
    const byDay = {};
    for (const b of usage?.buckets ?? []) {
      const d = (byDay[key(b.at * 1000)] ??= { tokens: 0, cached: 0 });
      d.tokens += b.tokens;
      d.cached += b.cached;
    }
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const t = Date.now() - i * DAY;
      const k = key(t);
      out.push({
        label: new Date(t).toLocaleDateString($language, { weekday: 'narrow' }),
        seconds: entry.seconds[k] ?? 0,
        sessions: entry.sessions[k] ?? 0,
        tokens: byDay[k]?.tokens ?? 0,
        cached: byDay[k]?.cached ?? 0,
        today: i === 0,
      });
    }
    return out;
  });

  const weekSeconds = $derived(days.reduce((a, d) => a + d.seconds, 0));
  const weekSessions = $derived(days.reduce((a, d) => a + d.sessions, 0));
  const weekTokens = $derived(days.reduce((a, d) => a + d.tokens, 0));
  const weekCached = $derived(days.reduce((a, d) => a + d.cached, 0));
  const todaySeconds = $derived(days[6].seconds);

  function fmt(s) {
    if (s < 60) return `${s}s`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m}m`;
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  }

  // línea acumulada a lo largo de la semana
  const W = 240;
  const H = 52;
  const points = $derived.by(() => {
    let acc = 0;
    const max = Math.max(1, hasTokens ? weekTokens : weekSeconds);
    return days.map((d, i) => {
      acc += hasTokens ? d.tokens : d.seconds;
      return { x: 6 + (i * (W - 12)) / 6, y: H - 6 - (acc / max) * (H - 14) };
    });
  });
  const path = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
</script>

<div class="card" style={`bottom:${bottom}px; left:${left}px;`} role="tooltip">
  <div class="head">
    {#if logo}<span class="logo">{@html logo.svg}</span>{/if}
    <span class="name">{logo?.label ?? cli}</span>
    <span class="state">{provider?.installed ? $tr('Installed') : provider ? $tr('Not installed') : ''}</span>
  </div>

  {#if hasTokens}
    <div class="big">
      <span class="num">{formatTokens(weekTokens)}</span>
      <span class="cap">{$tr('tokens this week')}</span>
    </div>
    <div class="row">
      <span>{$tr('{n} today', { n: formatTokens(days[6].tokens) })}</span>
      <span>{$tr('+ {n} from cache', { n: formatTokens(weekCached) })}</span>
    </div>

    {#each usage.limits as l (l.label)}
      {@const left = percentLeft(l, $now)}
      <div class="limit">
        <div class="row">
          <span><b>{$tr('{n}% left', { n: left })}</b> · {l.label === 'Week' ? $tr('Week') : l.label}</span>
          <span>{formatReset(l.resetsAt, $now, $tr)}</span>
        </div>
        <div class="bar"><div class="fill" class:low={left <= 20} style={`width:${left}%`}></div></div>
      </div>
    {:else}
      <div class="row muted">{$tr('Remaining limit not reported by this CLI')}</div>
    {/each}
  {:else}
    <div class="big">
      <span class="num">{fmt(weekSeconds)}</span>
      <span class="cap">{$tr('agent time this week')}</span>
    </div>
    <div class="row">
      <span>{$tr('{n} today', { n: fmt(todaySeconds) })}</span>
      <span>{weekSessions === 1 ? $tr('1 session') : $tr('{n} sessions', { n: weekSessions })}</span>
    </div>
    {#if usage || failed}
      <div class="row muted">{failed ? $tr('Could not read token usage') : $tr('This CLI does not record tokens locally')}</div>
    {/if}
  {/if}

  <svg class="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
    {#each [0.33, 0.66] as g (g)}
      <line x1="0" x2={W} y1={H * g} y2={H * g} class="grid" />
    {/each}
    {#each points as p, i (i)}
      <line x1={p.x} x2={p.x} y1="4" y2={H - 4} class="grid v" />
    {/each}
    <path d={path} class="line" />
    <circle cx={points[6].x} cy={points[6].y} r="3" class="dot" />
  </svg>
  <div class="days">
    {#each days as d, i (i)}
      <span class:today={d.today}>{d.label}</span>
    {/each}
  </div>

  <div class="foot">
    {running > 0 ? `${$tr('{n} running now', { n: running })} · ` : ''}{hasTokens
      ? `${$tr('{time} of agent time', { time: fmt(weekSeconds) })} · `
      : ''}{$tr('This device only')}
  </div>
</div>

<style>
  .card {
    position: fixed;
    z-index: 60;
    width: 272px;
    padding: 14px 14px 12px;
    background: #0c0c0c;
    border: 1px solid var(--line-2);
    border-radius: 12px;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.6);
    pointer-events: none;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .logo {
    width: 16px;
    height: 16px;
    display: inline-flex;
  }

  .logo :global(svg) {
    width: 100%;
    height: 100%;
  }

  .name {
    font-weight: 600;
    font-size: 14px;
  }

  .state {
    margin-left: auto;
    color: var(--text-2);
    font-size: 12px;
  }

  .big {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-top: 10px;
  }

  .num {
    font-size: 30px;
    font-weight: 500;
    letter-spacing: -0.5px;
  }

  .cap {
    color: var(--text-2);
    font-size: 12px;
  }

  .bar {
    height: 3px;
    border-radius: 2px;
    background: #222;
    margin-top: 10px;
    overflow: hidden;
  }

  .fill {
    height: 100%;
    background: var(--ok);
  }

  .fill.low {
    background: var(--danger);
  }

  .limit .bar {
    margin-top: 5px;
  }

  .limit b {
    color: var(--text);
    font-weight: 600;
  }

  .muted {
    color: var(--text-3);
  }

  .row {
    display: flex;
    justify-content: space-between;
    margin-top: 8px;
    color: var(--text-2);
    font-size: 12px;
  }

  .chart {
    width: 100%;
    height: 52px;
    margin-top: 12px;
    display: block;
  }

  .grid {
    stroke: #1c1c1c;
    stroke-width: 1;
  }

  .grid.v {
    stroke-dasharray: 2 3;
  }

  .line {
    fill: none;
    stroke: var(--ok);
    stroke-width: 1.6;
  }

  .dot {
    fill: var(--ok);
  }

  .days {
    display: flex;
    justify-content: space-between;
    padding: 4px 2px 0;
    color: var(--text-3);
    font-size: 11px;
  }

  .days .today {
    color: var(--text);
  }

  .foot {
    margin-top: 10px;
    color: var(--text-2);
    font-size: 12px;
  }
</style>
