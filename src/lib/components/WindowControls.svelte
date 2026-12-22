<script module>
  export const IS_MAC = typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent);
</script>

<script>
  import { getCurrentWindow } from '@tauri-apps/api/window';

  // En macOS los semáforos son los nativos (titleBarStyle: Overlay): solo se reserva el espacio.
  const win = (() => {
    try {
      return getCurrentWindow();
    } catch {
      return null;
    }
  })();

  const act = (fn) => () => {
    if (win) fn(win).catch(() => {});
  };
</script>

{#if IS_MAC}
  <div class="lights native" data-tauri-drag-region></div>
{:else}
  <div class="lights" role="group" aria-label="Controles de ventana">
    <button class="l close" title="Cerrar" aria-label="Cerrar" onclick={act((w) => w.close())}>
      <svg viewBox="0 0 12 12"><path d="M3.5 3.5l5 5M8.5 3.5l-5 5" /></svg>
    </button>
    <button class="l min" title="Minimizar" aria-label="Minimizar" onclick={act((w) => w.minimize())}>
      <svg viewBox="0 0 12 12"><path d="M3 6h6" /></svg>
    </button>
    <button class="l max" title="Maximizar" aria-label="Maximizar" onclick={act((w) => w.toggleMaximize())}>
      <svg viewBox="0 0 12 12"><path class="tri" d="M3.5 3.5h4l-4 4zM8.5 8.5h-4l4-4z" /></svg>
    </button>
  </div>
{/if}

<style>
  .lights {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 100%;
    flex-shrink: 0;
  }

  .lights.native {
    width: 62px;
  }

  .l {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }

  .l svg {
    width: 8px;
    height: 8px;
    stroke: rgba(0, 0, 0, 0.6);
    stroke-width: 1.3;
    fill: none;
    opacity: 0;
  }

  .l svg .tri {
    fill: rgba(0, 0, 0, 0.6);
    stroke: none;
  }

  .lights:hover .l svg {
    opacity: 1;
  }

  .close {
    background: #ff5f57;
  }

  .min {
    background: #febc2e;
  }

  .max {
    background: #28c840;
  }

  .lights:not(:hover) .l {
    filter: saturate(0.9);
  }
</style>
