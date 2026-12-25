<script>
  import { onMount, tick } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { EditorView } from '@codemirror/view';
  import { cwdHome, editorWidth, editorMaximized } from '../stores.js';
  import {
    openFiles,
    activeFile,
    closing,
    mountEditor,
    selectFile,
    saveFile,
    reloadFile,
    closeFiles,
    answerClosing,
  } from '../editor.ts';
  import { docKind } from '../domain/docs.ts';
  import { displayPath } from '../domain/path.ts';
  import { ICONS } from '../icons.ts';
  import { IS_MAC } from './WindowControls.svelte';
  import Resizer from './Resizer.svelte';
  import { sayError, tr } from '../i18n.ts';

  let host;
  let openError = $state('');

  const file = $derived($openFiles.find((f) => f.path === $activeFile));
  const names = $derived(
    $closing?.paths.map((p) => $openFiles.find((f) => f.path === p)?.name).join(', ') ?? ''
  );

  // Markdown y SVG: verlos como quedan o como código. Se recuerda la última elección.
  let mode = $state(localStorage.getItem('tm.docMode') === 'code' ? 'code' : 'view');
  const canPreview = $derived(file?.kind === 'text' && docKind(file.path) !== null);
  const previewing = $derived(canPreview && mode === 'view');

  onMount(() => mountEditor(host));

  // `file` cambia al cambiar de pestaña, guardar o recargarse del disco
  const text = $derived(previewing && file ? (EditorView.findFromDOM(host)?.state.doc.toString() ?? '') : '');

  function setMode(next) {
    mode = next;
    localStorage.setItem('tm.docMode', next);
    if (next === 'code') void tick().then(() => EditorView.findFromDOM(host)?.focus());
  }

  function onKey(e) {
    if (!previewing || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's' || e.shiftKey) return;
    e.preventDefault();
    void saveFile(file.path);
  }

  $effect(() => {
    void $activeFile;
    openError = '';
  });

  const openOutside = () => invoke('open_file', { path: file.path }).catch((e) => (openError = sayError(e)));
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section onkeydown={onKey} class="editor" class:max={$editorMaximized} style:width={`${$editorWidth}px`} aria-label={$tr('Editor')}>
  <Resizer width={editorWidth} side="left" min={300} max={1600} initial={560} label={$tr('Editor width')} />

  <header>
    <div class="tabs" role="tablist">
      {#each $openFiles as f (f.path)}
        <div
          class="tab"
          class:active={f.path === $activeFile}
          role="tab"
          tabindex="0"
          aria-selected={f.path === $activeFile}
          title={f.path}
          onclick={() => selectFile(f.path)}
          onkeydown={(e) => e.target === e.currentTarget && e.key === 'Enter' && selectFile(f.path)}
          onauxclick={(e) => e.button === 1 && closeFiles([f.path])}
        >
          <span class="t-name">{f.name}</span>
          {#if f.dirty}<span class="dot" title={$tr('Unsaved')}></span>{/if}
          <button
            class="t-x"
            aria-label={$tr('Close {name}', { name: f.name })}
            onclick={(e) => {
              e.stopPropagation();
              closeFiles([f.path]);
            }}
          >
            <span class="ico">{@html ICONS.x}</span>
          </button>
        </div>
      {/each}
    </div>
    {#if canPreview}
      <div class="modes" role="group" aria-label={$tr('File display mode')}>
        <button aria-pressed={mode === 'view'} title={$tr('See how it looks')} onclick={() => setMode('view')}>{$tr('Preview')}</button>
        <button aria-pressed={mode === 'code'} title={$tr('See and edit the code')} onclick={() => setMode('code')}>{$tr('Code')}</button>
      </div>
    {/if}
    {#if file?.kind === 'text'}
      <button class="save" disabled={!file.dirty} title={`${$tr('Save')} (${IS_MAC ? '⌘S' : 'Ctrl+S'})`} onclick={() => saveFile(file.path)}>
        {$tr('Save')}
      </button>
    {/if}
    <button
      class="icon-btn"
      title={$editorMaximized ? $tr('Restore size') : $tr('Expand editor')}
      onclick={() => editorMaximized.update((v) => !v)}
    >
      <span class="ico">{@html $editorMaximized ? ICONS.minimize : ICONS.maximize}</span>
    </button>
    <button class="icon-btn" title={$tr('Close editor')} onclick={() => closeFiles($openFiles.map((f) => f.path))}>
      <span class="ico">{@html ICONS.x}</span>
    </button>
  </header>

  {#if $closing}
    <div class="notice" role="alert">
      <span>{$tr('Save changes to {names}?', { names })}</span>
      <button class="primary" onclick={() => answerClosing('save')}>{$tr('Save')}</button>
      <button onclick={() => answerClosing('discard')}>{$tr('Discard')}</button>
      <button onclick={() => answerClosing('cancel')}>{$tr('Cancel')}</button>
    </div>
  {:else if file?.conflict}
    <div class="notice" role="alert">
      {#if file.conflict === 'changed'}
        <span>{$tr('Another program changed this file while you were editing it.')}</span>
        <button onclick={() => reloadFile(file.path)}>{$tr('Use the one on disk')}</button>
        <button onclick={() => saveFile(file.path, true)}>{$tr('Save mine')}</button>
      {:else}
        <span>{$tr('This file no longer exists on disk.')}</span>
        <button onclick={() => saveFile(file.path, true)}>{$tr('Create it again')}</button>
      {/if}
    </div>
  {/if}
  {#if file?.error}
    <div class="notice err" role="alert"><span>{file.error}</span></div>
  {/if}

  <div class="body">
    <div class="host" class:off={file?.kind !== 'text' || previewing} bind:this={host}></div>
    {#if previewing}
      <!-- se carga al abrir el primer documento -->
      {#await import('./DocPreview.svelte') then { default: DocPreview }}
        <DocPreview path={file.path} {text} />
      {:catch e}
        <div class="center err">{$tr('Could not open the preview: {error}', { error: String(e) })}</div>
      {/await}
    {/if}
    {#if file?.kind === 'image'}
      <div class="center"><img src={file.image} alt={file.name} /></div>
    {:else if file?.kind === 'loading'}
      <div class="center dim">{$tr('Loading…')}</div>
    {:else if file?.kind === 'unsupported'}
      <div class="center dim">
        <p>{file.reason}</p>
        <button class="save" onclick={openOutside}>{$tr('Open with another program')}</button>
        {#if openError}<p class="err">{openError}</p>{/if}
      </div>
    {/if}
  </div>

  {#if file}
    <footer>
      <span class="where" title={file.path}>{displayPath(file.path, $cwdHome)}</span>
      {#if file.kind === 'text'}<span>{file.eol === '\r\n' ? 'CRLF' : 'LF'}</span>{/if}
    </footer>
  {/if}
</section>

<style>
  .editor {
    position: relative;
    flex: 0 1 auto;
    min-width: 300px;
    /* deja al menos 360px a la terminal (más el margen propio) */
    max-width: calc(100% - 369px);
    /* mismo marco que los paneles de terminal (PaneView) */
    margin: 3px 9px 9px 0;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  .editor:focus-within {
    border-color: var(--line-2);
  }

  .editor.max {
    position: absolute;
    inset: 0;
    margin-left: 9px;
    width: auto !important;
    max-width: none;
    z-index: 10;
  }

  .editor.max > :global(.resizer) {
    display: none;
  }

  /* sin sitio para los dos: el editor cubre la terminal en vez de aplastarla */
  @container work (max-width: 669px) {
    .editor {
      position: absolute;
      inset: 0;
      margin-left: 9px;
      width: auto !important;
      min-width: 0;
      max-width: none;
      z-index: 10;
    }

    .editor > :global(.resizer) {
      display: none;
    }
  }

  header {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 34px;
    flex-shrink: 0;
    padding: 0 6px;
    border-bottom: 1px solid var(--border);
  }

  .tabs {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 3px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .tab {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    max-width: 190px;
    flex-shrink: 0;
    padding: 0 5px 0 9px;
    border-radius: 6px;
    color: var(--text-2);
    font-size: 12.5px;
  }

  .tab:hover {
    background: var(--bg-hover);
  }

  .tab.active {
    color: var(--text);
    background: var(--bg-active);
  }

  .t-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dot {
    width: 7px;
    height: 7px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--warn);
  }

  .t-x,
  .icon-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border-radius: 5px;
    color: var(--text-2);
  }

  .t-x {
    width: 17px;
    height: 17px;
  }

  .t-x .ico {
    width: 11px;
    height: 11px;
  }

  .icon-btn {
    width: 26px;
    height: 26px;
  }

  .t-x:hover,
  .icon-btn:hover {
    background: var(--line-2);
    color: var(--text);
  }

  .modes {
    display: flex;
    flex-shrink: 0;
    padding: 2px;
    border-radius: 7px;
    background: var(--bg-2);
  }

  .modes button {
    padding: 2px 9px;
    border-radius: 5px;
    color: var(--text-2);
    font-size: 12px;
  }

  .modes button:hover {
    color: var(--text);
  }

  .modes button[aria-pressed='true'] {
    background: var(--line-2);
    color: var(--text);
  }

  .save,
  .notice button {
    flex-shrink: 0;
    padding: 3px 10px;
    border: 1px solid var(--line-3);
    border-radius: 6px;
    font-size: 12px;
  }

  .save:hover:not(:disabled),
  .notice button:hover {
    background: var(--bg-active);
  }

  .save:disabled {
    opacity: 0.4;
  }

  .notice {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 7px 10px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--border);
    background: rgba(227, 179, 65, 0.12);
    font-size: 12.5px;
  }

  .notice span {
    flex: 1 1 180px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .notice .primary {
    border-color: var(--accent);
  }

  .err {
    color: var(--danger);
  }

  .body {
    position: relative;
    flex: 1;
    min-height: 0;
  }

  .host {
    position: absolute;
    /* la barra de scroll no pisa el borde redondeado */
    inset: 0 3px 0 0;
    user-select: text;
  }

  .host.off {
    visibility: hidden;
  }

  .center {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 16px;
    text-align: center;
  }

  .center img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }

  .dim {
    color: var(--text-2);
  }

  footer {
    display: flex;
    gap: 10px;
    flex-shrink: 0;
    padding: 5px 10px;
    border-top: 1px solid var(--border);
    font-size: 11px;
    color: var(--text-2);
  }

  .where {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
