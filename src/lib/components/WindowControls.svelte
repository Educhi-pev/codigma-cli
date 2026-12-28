<script module>
  const UA = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  export const IS_MAC = /Mac/i.test(UA);
  export const IS_WIN = /Windows/i.test(UA);
</script>

<script>
  import { onMount } from 'svelte';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { tr } from '../i18n.ts';

  // macOS: botones nativos a la izquierda (titleBarStyle: Overlay), solo se reserva el espacio.
  // Windows y Linux: a la derecha, en el orden minimizar, maximizar, cerrar.
  let { side } = $props();

  let maximized = $state(false);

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

  onMount(() => {
    if (IS_MAC || side !== 'right' || !win) return;
    let off;
    let disposed = false;
    const sync = () =>
      win
        .isMaximized()
        .then((v) => (maximized = Boolean(v)))
        .catch(() => {});
    sync();
    win
      .onResized(sync)
      .then((f) => (disposed ? f() : (off = f)))
      .catch(() => {});
    return () => {
      disposed = true;
      off?.();
    };
  });
</script>

{#if IS_MAC && side === 'left'}
  <div class="native" data-tauri-drag-region></div>
{:else if !IS_MAC && side === 'right'}
  <div class="controls" class:linux={!IS_WIN} role="group" aria-label={$tr('Window controls')}>
    <button title={$tr('Minimize')} aria-label={$tr('Minimize')} onclick={act((w) => w.minimize())}>
      <svg viewBox="0 0 10 10"><path d="M0 5.5h10" /></svg>
    </button>
    <button
      title={maximized ? $tr('Restore') : $tr('Maximize')}
      aria-label={maximized ? $tr('Restore') : $tr('Maximize')}
      onclick={act((w) => w.toggleMaximize())}
    >
      {#if maximized}
        <svg viewBox="0 0 10 10"><path d="M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" /></svg>
      {:else}
        <svg viewBox="0 0 10 10"><path d="M.5.5h9v9h-9z" /></svg>
      {/if}
    </button>
    <button class="close" title={$tr('Close')} aria-label={$tr('Close')} onclick={act((w) => w.close())}>
      <svg viewBox="0 0 10 10"><path d="M.5.5l9 9M9.5.5l-9 9" /></svg>
    </button>
  </div>
{/if}

<style>
  .native {
    width: 62px;
    height: 100%;
    flex-shrink: 0;
  }

  .controls {
    display: flex;
    align-items: center;
    align-self: stretch;
    flex-shrink: 0;
  }

  button {
    width: 46px;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text);
  }

  button:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  button.close:hover {
    background: #c42b1c;
    color: #fff;
  }

  svg {
    width: 10px;
    height: 10px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1;
  }

  .linux {
    gap: 8px;
    padding: 0 10px;
  }

  .linux button {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--bg-active);
  }

  .linux button:hover {
    background: var(--line-3);
  }

  .linux button.close:hover {
    background: #c42b1c;
  }
</style>
