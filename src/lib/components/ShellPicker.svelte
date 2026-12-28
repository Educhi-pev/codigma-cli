<script>
  import { tick } from 'svelte';
  import { shellPicker, answerShell } from '../shellPicker.ts';
  import { tr } from '../i18n.ts';

  let el = $state();
  let before = null;

  // El foco sale de la terminal mientras se elige y vuelve a ella si se cancela.
  $effect(() => {
    const req = $shellPicker;
    if (!req) return;
    before = document.activeElement;
    tick().then(() => (el?.querySelector('.preferred') ?? el?.querySelector('.opt'))?.focus());
  });

  function cancel() {
    answerShell(null);
    before?.focus?.();
  }

  function onKey(e) {
    const items = [...el.querySelectorAll('.opt')];
    const i = items.indexOf(document.activeElement);
    const step = { ArrowDown: 1, ArrowUp: -1, Tab: e.shiftKey ? -1 : 1 }[e.key];
    if (e.key === 'Escape') cancel();
    else if (step) items[(i + step + items.length) % items.length].focus();
    else if (/^[1-9]$/.test(e.key) && items[e.key - 1]) items[e.key - 1].click();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
</script>

{#if $shellPicker}
  <button class="backdrop" aria-label={$tr('Cancel')} tabindex="-1" onclick={cancel}></button>
  <div class="picker" role="dialog" aria-modal="true" aria-label={$tr('Open terminal with')} tabindex="-1" bind:this={el} onkeydown={onKey}>
    <div class="title">{$tr('Open terminal with')}</div>
    {#each $shellPicker.options as s, i (s.id)}
      <button class="opt" class:preferred={s.id === $shellPicker.preferred} onclick={() => answerShell(s.id)}>
        <span class="glyph" class:ps={s.id !== 'cmd'}>{s.id === 'cmd' ? 'C:\\' : '>_'}</span>
        <span class="name">{s.name}</span>
        <kbd>{i + 1}</kbd>
      </button>
    {/each}
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgba(0, 0, 0, 0.55);
  }

  .picker {
    position: fixed;
    z-index: 71;
    top: 28%;
    left: 50%;
    width: 320px;
    transform: translateX(-50%);
    padding: 8px;
    background: #0c0c0c;
    border: 1px solid var(--line-3);
    border-radius: 12px;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.6);
    outline: none;
  }

  .title {
    padding: 6px 10px 10px;
    font-size: 13px;
    color: var(--text-2);
  }

  .opt {
    width: 100%;
    height: 46px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 12px 0 10px;
    border-radius: 8px;
    text-align: left;
    font-size: 14px;
    color: var(--text);
    outline: none;
  }

  .opt:hover {
    background: var(--bg-hover);
  }

  .opt:focus {
    background: var(--bg-active);
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .glyph {
    width: 32px;
    height: 26px;
    display: grid;
    place-items: center;
    border-radius: 5px;
    border: 1px solid var(--line-3);
    font: 600 11px Consolas, monospace;
  }

  .glyph.ps {
    background: #0b5cad;
    border-color: #0b5cad;
    color: #fff;
  }

  .name {
    flex: 1;
  }

  kbd {
    color: var(--text-3);
    font-size: 12px;
  }
</style>
