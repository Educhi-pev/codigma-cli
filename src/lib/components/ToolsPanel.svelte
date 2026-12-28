<script>
  import { onMount, untrack } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { toolsOpen, cwd, navigateTo, toggleTools, toolsWidth, cwdHome } from '../stores.js';
  import { openInEditor } from '../editor.ts';
  import { ICONS } from '../icons.ts';
  import { displayPath, parentDir, pathTrail } from '../domain/path.ts';
  import Resizer from './Resizer.svelte';
  import { tr } from '../i18n.ts';
  import { hints, withHint } from '../shortcuts.ts';

  let entries = $state([]);
  let path = $state('');
  let loading = $state(false);
  let error = $state('');
  let loadedOnce = $state(false);

  // búsqueda por nombre de archivo
  let query = $state('');
  let results = $state([]);
  let searching = $state(false);
  let searchTimer = 0;

  // la ruta completa no cabe: las carpetas de arriba van en el menú "…"
  const trail = $derived(pathTrail(path));
  const tail = $derived($toolsWidth >= 400 ? 3 : 2);
  const hidden = $derived(trail.slice(0, -tail));
  const crumbs = $derived(trail.slice(-tail));
  let menuOpen = $state(false);

  async function load(p) {
    loading = true;
    error = '';
    menuOpen = false;
    try {
      const list = await invoke('list_dir', { path: p || null });
      entries = list;
      path = p || (await invoke('get_home'));
      loadedOnce = true;
      results = [];
      query = '';
    } catch (e) {
      error = String(e);
    } finally {
      loading = false;
    }
  }

  /** El panel navega siempre; la terminal lo sigue solo si su shell está libre. */
  async function browse(dir) {
    await load(dir);
    if (!error) navigateTo(dir);
  }

  /** Carpeta: entrar. Archivo: abrirlo en el editor. */
  function openEntry(entry) {
    if (entry.isDir) {
      browse(entry.path);
      return;
    }
    void openInEditor(entry.path);
  }

  function goUp() {
    if (path) browse(parentDir(path));
  }

  function runSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      const q = query.trim();
      if (q.length < 2) {
        results = [];
        return;
      }
      searching = true;
      try {
        results = await invoke('search_files', {
          root: path || (await invoke('get_home')),
          query: q,
          limit: 80,
        });
      } catch (e) {
        results = [];
        console.error('search failed', e);
      } finally {
        searching = false;
      }
    }, 280);
  }

  onMount(() => {
    load(cwdPath());
  });

  function cwdPath() {
    // valor inicial del store en el momento del mount
    let value = '';
    const unsub = cwd.subscribe((v) => (value = v))();
    return value;
  }

  // Sincronización terminal → panel: cuando cambia el cwd (por cd en la terminal)
  // Solo al cambiar el cwd: si no, navegar por el panel lo devolvería a la carpeta de la terminal.
  let lastCwd = '';
  $effect(() => {
    const c = $cwd;
    if (!c || !loadedOnce || c === lastCwd) return;
    lastCwd = c;
    if (c !== untrack(() => path)) load(c);
  });

  function fmtSize(bytes) {
    if (bytes == null) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
</script>

<svelte:window
  onpointerdown={(e) => menuOpen && !e.target.closest?.('.more') && (menuOpen = false)}
  onkeydown={(e) => e.key === 'Escape' && (menuOpen = false)}
/>

<aside class="panel" class:open={$toolsOpen} style:width={`${$toolsWidth}px`}>
  <Resizer width={toolsWidth} side="left" min={220} max={700} initial={300} label={$tr('Explorer width')} />
  <div class="inner">
    <header>
      <div class="title-row">
        <span class="ico">{@html ICONS.folder}</span>
        <span class="title">{$tr('Explorer')}</span>
        <button class="close" aria-label={$tr('Close explorer')} title={withHint($tr('Close'), $hints.toggleFiles)} onclick={toggleTools}>
          <span class="ico">{@html ICONS.x}</span>
        </button>
      </div>

      <div class="search">
        <span class="search-ico">⌕</span>
        <input
          type="text"
          placeholder={$tr('Search files…')}
          bind:value={query}
          oninput={runSearch}
        />
        {#if searching}
          <span class="spinner"></span>
        {/if}
      </div>
    </header>

    {#if query.trim().length >= 2}
      <!-- modo búsqueda -->
      <div class="body">
        <div class="crumb-row">
          <span class="dim">{$tr('Results in')}</span>
          <span class="crumb-static" title={path}>{path}</span>
        </div>
        {#if results.length === 0 && !searching}
          <div class="empty">{$tr('No results for “{query}”', { query })}</div>
        {/if}
        <ul class="list">
          {#each results as r (r.path)}
            <li>
              <button class="row" onclick={() => openEntry(r)} title={r.path}>
                <span class="ico">{@html r.isDir ? ICONS.folder : ICONS.file}</span>
                <span class="name">{r.name}</span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {:else}
      <!-- modo explorador -->
      <div class="crumb-row">
        <button class="up" title={$tr('Go up one level')} onclick={goUp}>↑</button>
        <nav class="crumbs" aria-label={$tr('Path')} title={path}>
          {#if hidden.length}
            <div class="more">
              <button class="crumb" title={$tr('Parent folders')} aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>…</button>
              {#if menuOpen}
                <div class="menu">
                  {#each hidden as c, i (c.path)}
                    <button style:padding-left={`${8 + i * 10}px`} title={c.path} onclick={() => browse(c.path)}>
                      <span class="ico">{@html ICONS.folder}</span>
                      <span class="name">{c.label}</span>
                    </button>
                  {/each}
                </div>
              {/if}
            </div>
            <span class="sep">›</span>
          {/if}
          {#each crumbs as c, i (c.path)}
            {#if i < crumbs.length - 1}
              <button class="crumb" title={c.path} onclick={() => browse(c.path)}>{c.label}</button>
              <span class="sep">›</span>
            {:else}
              <span class="crumb current">{c.label}</span>
            {/if}
          {/each}
        </nav>
      </div>

      <div class="body">
        {#if loading}
          <div class="empty">{$tr('Loading…')}</div>
        {:else if error}
          <div class="error">{error}</div>
        {:else if entries.length === 0}
          <div class="empty">{$tr('Empty folder')}</div>
        {:else}
          <ul class="list">
            {#each entries as entry (entry.path)}
              <li>
                <button
                  class="row"
                  class:dir={entry.isDir}
                  onclick={() => openEntry(entry)}
                  title={entry.path}
                >
                  <span class="ico">{@html entry.isDir ? ICONS.folder : ICONS.file}</span>
                  <span class="name">{entry.name}</span>
                  <span class="meta">{entry.isDir ? '' : fmtSize(entry.size)}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}

    <footer>
      {#if $cwd}
        <span title={$cwd}>{$tr('Terminal in {path}', { path: displayPath($cwd, $cwdHome) })}</span>
      {:else}
        <span class="dim">{$tr('no active session')}</span>
      {/if}
    </footer>
  </div>
</aside>

<style>
  .panel {
    position: relative;
    display: none;
    flex-shrink: 0;
    max-width: 50%;
    /* mismo marco que los paneles de terminal (PaneView) */
    margin: 3px 9px 9px 0;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  .panel:focus-within {
    border-color: var(--line-2);
  }

  .panel.open {
    display: block;
  }

  .inner {
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: inherit;
  }

  header {
    padding: 0 6px 8px 11px;
    border-bottom: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 34px;
  }

  .title {
    flex: 1;
    font-size: 13px;
  }

  .close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 5px;
  }

  .close .ico {
    width: 13px;
    height: 13px;
  }

  .close:hover,
  .close:hover .ico {
    background: var(--bg-3);
    color: var(--text);
  }

  .search {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search-ico {
    position: absolute;
    left: 9px;
    color: var(--text-dim);
    font-size: 13px;
    pointer-events: none;
  }

  .search input {
    width: 100%;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--text);
    font-family: inherit;
    font-size: 12px;
    padding: 6px 26px 6px 26px;
    outline: none;
  }

  .search input:focus {
    border-color: var(--accent);
  }

  .search input::placeholder {
    color: var(--text-dim);
  }

  .spinner {
    position: absolute;
    right: 9px;
    width: 11px;
    height: 11px;
    border: 2px solid var(--text-dim);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .crumb-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-bottom: 1px solid var(--border);
    font-size: 11px;
    min-height: 30px;
  }

  .up {
    width: 20px;
    height: 20px;
    border-radius: 4px;
    background: var(--bg-elevated);
    color: var(--text-dim);
    font-size: 11px;
    flex-shrink: 0;
  }

  .up:hover {
    color: var(--text);
    background: var(--bg-hover);
  }

  .crumbs {
    display: flex;
    align-items: center;
    gap: 3px;
    min-width: 0;
    white-space: nowrap;
    flex: 1;
  }

  .crumb {
    color: var(--text-dim);
    border-radius: 4px;
    padding: 2px 5px;
    font-size: 12.5px;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .more {
    position: relative;
    flex-shrink: 0;
  }

  .menu {
    position: absolute;
    top: calc(100% + 4px);
    left: -26px;
    z-index: 5;
    width: 210px;
    max-height: 50vh;
    overflow-y: auto;
    padding: 4px;
    background: #0c0c0c;
    border: 1px solid var(--line-3);
    border-radius: 8px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
  }

  .menu button {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    padding: 5px 8px;
    border-radius: 5px;
    text-align: left;
    font-size: 12.5px;
  }

  .menu button:hover {
    background: var(--bg-active);
  }

  button.crumb:hover {
    color: var(--accent);
    background: var(--accent-soft);
  }

  .crumb.current {
    color: var(--text);
    font-weight: 600;
    flex-shrink: 0;
    max-width: 60%;
  }

  .crumb-static {
    color: var(--text-dim);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sep {
    color: var(--text-dim);
    opacity: 0.5;
  }

  .body {
    flex: 1;
    overflow-y: auto;
    padding: 4px;
  }

  .list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    padding: 4px 8px;
    border-radius: 5px;
    text-align: left;
    font-size: 12px;
    color: var(--text);
  }

  .row:hover {
    background: var(--bg-hover);
  }

  .row.dir .name {
    color: #9ecbff;
  }

  .ico {
    flex-shrink: 0;
    width: 15px;
    height: 15px;
    color: var(--text-dim);
  }

  .row.dir .ico {
    color: #9ecbff;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }

  .meta {
    color: var(--text-dim);
    font-size: 10px;
    flex-shrink: 0;
  }

  .empty,
  .error {
    padding: 14px 10px;
    font-size: 11px;
    color: var(--text-dim);
    text-align: center;
  }

  .error {
    color: var(--danger);
  }

  footer {
    padding: 5px 10px;
    border-top: 1px solid var(--border);
    font-size: 10px;
    color: var(--text-dim);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dim {
    opacity: 0.6;
  }
</style>
