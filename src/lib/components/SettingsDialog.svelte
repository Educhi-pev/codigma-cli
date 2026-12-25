<script>
  import { tick } from 'svelte';
  import { settingsOpen, shortcutSettings, bindings, setShortcutMode, IS_MAC } from '../shortcuts.ts';
  import { ACTIONS, assign, formatCombo, recordCombo } from '../domain/shortcuts.ts';
  import { ICONS } from '../icons.ts';
  import { language, tr } from '../i18n.ts';
  import { LANGUAGES } from '../domain/i18n.ts';

  const MODES = [
    { id: 'codigma', label: 'Codigma' },
    { id: 'ghostty', label: 'Ghostty' },
    { id: 'kitty', label: 'Kitty' },
    { id: 'custom', label: 'Custom' },
  ];
  const GROUPS = [...new Set(ACTIONS.map((a) => a.group))];

  let el = $state();
  let recording = $state(null); // acción cuyo atajo se está grabando
  let note = $state('');
  let before = null;

  const custom = $derived($shortcutSettings.mode === 'custom');
  const labelOf = (id) => ACTIONS.find((a) => a.id === id)?.label;

  $effect(() => {
    if (!$settingsOpen) return;
    before = document.activeElement;
    recording = null;
    note = '';
    tick().then(() => el?.focus());
  });

  function close() {
    settingsOpen.set(false);
    before?.focus?.();
  }

  function choose(mode) {
    setShortcutMode(mode);
    recording = null;
    note = '';
  }

  function set(action, combo) {
    const { bindings: next, stolen } = assign($bindings, action, combo);
    shortcutSettings.set({ mode: 'custom', custom: next });
    recording = null;
    note = stolen ? $tr('{keys} was removed from “{name}”', { keys: formatCombo(combo, IS_MAC), name: $tr(labelOf(stolen)) }) : '';
  }

  function onKey(e) {
    if (!$settingsOpen) return;
    if (recording) {
      // Immediate: App.svelte también escucha en window. Nada llega a la app, al menú de macOS ni a la terminal mientras se graba
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        recording = null;
        note = '';
        return;
      }
      const got = recordCombo(e, recording, IS_MAC);
      if (got?.error) note = $tr(got.error, { keys: got.keys ?? '' });
      else if (got) set(recording, got.combo);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }
  }
</script>

<svelte:window onkeydowncapture={onKey} />

{#if $settingsOpen}
  <button class="backdrop" aria-label={$tr('Close')} tabindex="-1" onclick={close}></button>
  <div class="dialog" role="dialog" aria-modal="true" aria-label={$tr('Settings')} tabindex="-1" bind:this={el}>
    <div class="top">
      <span class="title">{$tr('Settings')}</span>
      <button class="x" aria-label={$tr('Close')} onclick={close}><span class="ico">{@html ICONS.x}</span></button>
    </div>

    <div class="section">{$tr('Language')}</div>
    <div class="modes" role="radiogroup" aria-label={$tr('Language')}>
      {#each LANGUAGES as l (l.id)}
        <button role="radio" aria-checked={$language === l.id} class:on={$language === l.id} lang={l.id} onclick={() => language.set(l.id)}>
          {l.label}
        </button>
      {/each}
    </div>

    <div class="section">{$tr('Keyboard shortcuts')}</div>
    <div class="modes" role="radiogroup" aria-label={$tr('Keyboard shortcuts')}>
      {#each MODES as m (m.id)}
        <button
          role="radio"
          aria-checked={$shortcutSettings.mode === m.id}
          class:on={$shortcutSettings.mode === m.id}
          onclick={() => choose(m.id)}>{$tr(m.label)}</button
        >
      {/each}
    </div>

    <div class="hint" aria-live="polite">
      {#if note}
        <span class="note">{note}</span>
      {:else if recording}
        {$tr('Press the new shortcut, or Esc to cancel')}
      {:else if custom}
        {$tr('Click a shortcut to change it')}
      {:else}
        {$tr('Choose Custom to set your own')}
      {/if}
    </div>

    <div class="list">
      {#each GROUPS as group (group)}
        <div class="group">{$tr(group)}</div>
        {#each ACTIONS.filter((a) => a.group === group) as a (a.id)}
          {@const keys = $bindings[a.id] ?? []}
          <div class="row">
            <span class="name">{$tr(a.label)}</span>
            {#if custom}
              {#if keys.length && recording !== a.id}
                <button class="clear" title={$tr('Remove shortcut')} aria-label={$tr('Remove shortcut: {name}', { name: $tr(a.label) })} onclick={() => set(a.id, null)}>
                  <span class="ico">{@html ICONS.x}</span>
                </button>
              {/if}
              <button
                class="keys edit"
                class:rec={recording === a.id}
                aria-label={$tr('Change shortcut: {name}', { name: $tr(a.label) })}
                onclick={() => {
                  recording = a.id;
                  note = '';
                }}
              >
                {#if recording === a.id}
                  <span class="none">{$tr('Press keys…')}</span>
                {:else}
                  {#each keys as k (k)}<kbd>{formatCombo(k, IS_MAC)}</kbd>{:else}<span class="none">{$tr('Set')}</span>{/each}
                {/if}
              </button>
            {:else}
              <span class="keys">
                {#each keys as k (k)}<kbd>{formatCombo(k, IS_MAC)}</kbd>{:else}<span class="none">—</span>{/each}
              </span>
            {/if}
          </div>
        {/each}
      {/each}
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgba(0, 0, 0, 0.55);
  }

  .dialog {
    position: fixed;
    z-index: 71;
    top: 50%;
    left: 50%;
    width: min(540px, calc(100vw - 32px));
    max-height: min(680px, calc(100vh - 48px));
    display: flex;
    flex-direction: column;
    transform: translate(-50%, -50%);
    padding: 14px;
    background: #0c0c0c;
    border: 1px solid var(--line-3);
    border-radius: 12px;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.6);
    outline: none;
  }

  .top {
    display: flex;
    align-items: center;
    padding: 0 2px 12px 4px;
  }

  .title {
    flex: 1;
    font-size: 14px;
    font-weight: 600;
  }

  .x,
  .clear {
    width: 22px;
    height: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 5px;
    color: var(--text-3);
  }

  .x .ico,
  .clear .ico {
    width: 12px;
    height: 12px;
  }

  .x:hover,
  .clear:hover {
    background: var(--bg-3);
    color: var(--text);
  }

  .section {
    padding: 0 4px 7px;
    font-size: 12px;
    color: var(--text-2);
  }

  .modes + .section {
    padding-top: 16px;
  }

  .modes {
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: 9px;
    background: var(--bg-2);
  }

  .modes button {
    flex: 1;
    height: 28px;
    border-radius: 7px;
    color: var(--text-2);
  }

  .modes button:hover {
    color: var(--text);
  }

  .modes button.on {
    background: #262626;
    color: var(--text);
  }

  .hint {
    padding: 10px 4px 4px;
    font-size: 12px;
    color: var(--text-2);
  }

  .note {
    color: var(--warn);
  }

  .list {
    min-height: 0;
    overflow-y: auto;
  }

  .group {
    padding: 12px 4px 4px;
    font-size: 12px;
    color: var(--text-3);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 0 4px;
  }

  .row + .row {
    border-top: 1px solid var(--line);
  }

  .name {
    flex: 1;
    min-width: 0;
  }

  .keys {
    min-height: 24px;
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .edit {
    padding: 0 3px;
    border-radius: 6px;
    outline: none;
  }

  .edit:hover,
  .edit:focus-visible {
    background: var(--bg-active);
  }

  .edit.rec {
    padding: 0 8px;
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  kbd {
    padding: 2px 7px;
    border-radius: 5px;
    background: var(--bg-active);
    font-size: 12px;
    color: var(--text);
    white-space: nowrap;
  }

  .none {
    padding: 0 6px;
    font-size: 12px;
    color: var(--text-3);
  }
</style>
