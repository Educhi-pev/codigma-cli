<script>
  import PaneView from './PaneView.svelte';
  import { movePane, resizePane } from '../stores.js';
  import { computeLayout, dropZone as zoneAt } from '../domain/layout.ts';

  let { section, visible = false } = $props();

  let box;
  let resizing = $state(false);
  let drag = $state(null); // { src, title, x, y, target, zone, active }

  const layout = $derived(computeLayout(section.layout));
  const panes = $derived(
    section.maximizedSessionId
      ? [{ id: section.maximizedSessionId, rect: { x: 0, y: 0, w: 1, h: 1 } }]
      : layout.panes
  );
  const shown = $derived(new Set(panes.map((p) => p.id)));
  const rectOf = $derived(new Map(panes.map((p) => [p.id, p.rect])));

  const pct = (n) => `${(n * 100).toFixed(4)}%`;

  function startResize(e, d) {
    e.preventDefault();
    const bounds = box.getBoundingClientRect();
    const size = d.dir === 'row' ? bounds.width * d.parent.w : bounds.height * d.parent.h;
    let last = d.dir === 'row' ? e.clientX : e.clientY;
    const move = (ev) => {
      const pos = d.dir === 'row' ? ev.clientX : ev.clientY;
      const delta = (pos - last) / Math.max(1, size);
      last = pos;
      if (delta) resizePane(section.id, d.path, d.index, delta);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.cursor = '';
      resizing = false;
    };
    resizing = true;
    document.body.style.cursor = d.dir === 'row' ? 'col-resize' : 'row-resize';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  /** Arrastrar un panel por su cabecera para soltarlo junto a otro (o intercambiarlo). */
  function startDrag(e, src, title) {
    if (e.button !== 0 || panes.length < 2) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let state = { src, title, x: x0, y: y0, target: null, zone: null, active: false };

    const move = (ev) => {
      if (!state.active && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      const b = box.getBoundingClientRect();
      const fx = (ev.clientX - b.left) / b.width;
      const fy = (ev.clientY - b.top) / b.height;
      const hit = panes.find((p) => fx >= p.rect.x && fx <= p.rect.x + p.rect.w && fy >= p.rect.y && fy <= p.rect.y + p.rect.h);
      const target = hit && hit.id !== src ? hit.id : null;
      const zone = hit && target ? zoneAt((fx - hit.rect.x) / hit.rect.w, (fy - hit.rect.y) / hit.rect.h) : null;
      state = { ...state, x: ev.clientX, y: ev.clientY, target, zone, active: true };
      drag = state;
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (state.active && state.target && state.zone) movePane(section.id, state.src, state.target, state.zone);
      drag = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
</script>

<div class="workspace" class:hidden={!visible} class:resizing bind:this={box}>
  {#each section.sessions as session (session.id)}
    {@const r = rectOf.get(session.id)}
    <div
      class="slot"
      class:off={!shown.has(session.id)}
      style={r ? `left:${pct(r.x)};top:${pct(r.y)};width:${pct(r.w)};height:${pct(r.h)};` : ''}
    >
      <PaneView
        {section}
        {session}
        visible={visible && shown.has(session.id)}
        active={session.id === section.activeSessionId}
        maximized={section.maximizedSessionId === session.id}
        dragging={drag?.src === session.id}
        dropZone={drag?.target === session.id ? drag.zone : null}
        onheaderdown={startDrag}
      />
    </div>
  {/each}

  {#if !section.maximizedSessionId}
    {#each layout.dividers as d (d.path.join('.') + ':' + d.index)}
      <div
        class="divider {d.dir}"
        role="separator"
        aria-orientation={d.dir === 'row' ? 'vertical' : 'horizontal'}
        style={d.dir === 'row'
          ? `left:${pct(d.rect.x)};top:${pct(d.rect.y)};height:${pct(d.rect.h)};`
          : `left:${pct(d.rect.x)};top:${pct(d.rect.y)};width:${pct(d.rect.w)};`}
        onpointerdown={(e) => startResize(e, d)}
      ></div>
    {/each}
  {/if}

  {#if drag?.active}
    <div class="ghost" style={`left:${drag.x + 14}px;top:${drag.y + 10}px;`}>{drag.title}</div>
  {/if}
</div>

<style>
  .workspace {
    position: absolute;
    inset: 0 6px 6px 6px;
  }

  .workspace.hidden {
    display: none;
  }

  .slot {
    position: absolute;
    padding: 3px;
    transition:
      left 0.14s ease,
      top 0.14s ease,
      width 0.14s ease,
      height 0.14s ease;
  }

  .resizing .slot {
    transition: none;
  }

  .slot.off {
    display: none;
  }

  .divider {
    position: absolute;
    z-index: 4;
  }

  .divider.row {
    width: 8px;
    margin-left: -4px;
    cursor: col-resize;
  }

  .divider.col {
    height: 8px;
    margin-top: -4px;
    cursor: row-resize;
  }

  .divider:hover::after {
    content: '';
    position: absolute;
    background: var(--line-3);
    border-radius: 2px;
  }

  .divider.row:hover::after {
    left: 3px;
    width: 2px;
    top: 0;
    bottom: 0;
  }

  .divider.col:hover::after {
    top: 3px;
    height: 2px;
    left: 0;
    right: 0;
  }

  .ghost {
    position: fixed;
    z-index: 80;
    padding: 6px 10px;
    border-radius: 7px;
    background: #111;
    border: 1px solid var(--line-3);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
    font-size: 12.5px;
    pointer-events: none;
    white-space: nowrap;
  }
</style>
