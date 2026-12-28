<script>
  import { tr } from '../i18n.ts';

  // Tirador para cambiar el ancho del panel que lo contiene. Doble clic: ancho original.
  let { width, side, min, max, initial, label } = $props();

  let dragging = $state(false);

  const clamp = (n) => Math.round(Math.min(max, Math.max(min, n)));

  function start(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    // el ancho real puede ser menor que el guardado si la ventana es estrecha
    const from = el.parentElement.getBoundingClientRect().width;
    const x0 = e.clientX;
    el.setPointerCapture(e.pointerId);
    dragging = true;
    const move = (ev) => width.set(clamp(from + (side === 'left' ? x0 - ev.clientX : ev.clientX - x0)));
    const end = () => {
      dragging = false;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('lostpointercapture', end);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('lostpointercapture', end);
  }

  function onKey(e) {
    const step = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
    if (!step) return;
    e.preventDefault();
    width.update((w) => clamp(w + (side === 'left' ? -step : step)));
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="resizer {side}"
  class:dragging
  role="separator"
  aria-orientation="vertical"
  aria-label={label}
  aria-valuenow={$width}
  aria-valuemin={min}
  aria-valuemax={max}
  tabindex="0"
  title={$tr('Drag to resize · double-click to reset')}
  onpointerdown={start}
  ondblclick={() => width.set(initial)}
  onkeydown={onKey}
></div>

<style>
  .resizer {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 7px;
    z-index: 30;
    cursor: col-resize;
    outline: none;
    touch-action: none;
  }

  .left {
    left: -4px;
  }

  .right {
    right: -4px;
  }

  .resizer::after {
    content: '';
    position: absolute;
    inset: 0 2.5px;
    border-radius: 2px;
  }

  .resizer:hover::after,
  .resizer:focus-visible::after,
  .dragging::after {
    background: var(--accent);
  }
</style>
