<script>
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { listen } from '@tauri-apps/api/event';
  import TabBar from './lib/components/TabBar.svelte';
  import SessionTabs from './lib/components/SessionTabs.svelte';
  import TerminalView from './lib/components/TerminalView.svelte';
  import StatusBar from './lib/components/StatusBar.svelte';
  import ToolsPanel from './lib/components/ToolsPanel.svelte';
  import {
    sections,
    activeSectionId,
    initShells,
    loadHome,
    createSection,
    addSession,
    cycleSection,
    handlePtyExit,
    toggleTools,
    aiBySession,
  } from './lib/stores.js';

  let bootError = $state('');

  onMount(() => {
    const unlisteners = [];
    let disposed = false;

    (async () => {
      try {
        await loadHome();
        const list = await initShells();
        if (disposed) return;
        if (list.length === 0) {
          bootError = 'No se detectó ningún shell instalado en el sistema.';
          return;
        }
        await createSection();
      } catch (e) {
        if (!disposed) bootError = 'Error de arranque: ' + String(e);
      }
    })();

    listen('pty-exit', (ev) => handlePtyExit(ev.payload))
      .then((f) => unlisteners.push(f))
      .catch(() => {});

    // Fase 2: estado de CLIs de AI por sesión (emite el watcher de Rust)
    listen('ai-status', (ev) => {
      const map = ev.payload?.sessions;
      if (map && typeof map === 'object') aiBySession.set(map);
    })
      .then((f) => unlisteners.push(f))
      .catch(() => {});

    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        e.stopPropagation();
        toggleTools();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        e.stopPropagation();
        const id = get(activeSectionId);
        if (id) addSession(id);
      } else if (mod && e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        cycleSection(e.shiftKey ? -1 : 1);
      }
    };
    // fase captura: se registra antes que xterm para que los atajos no lleguen al shell
    window.addEventListener('keydown', onKey, true);

    return () => {
      disposed = true;
      window.removeEventListener('keydown', onKey, true);
      unlisteners.forEach((f) => f());
    };
  });
</script>

<div class="app">
  <TabBar />
  <SessionTabs />

  <div class="body">
    <div class="term-host">
      {#each $sections as section (section.id)}
        {#each section.sessions as session (session.id)}
          <TerminalView
            sessionId={session.id}
            visible={section.id === $activeSectionId && session.id === section.activeSessionId}
          />
        {/each}
      {/each}

      {#if bootError}
        <div class="boot-error">
          <p>{bootError}</p>
        </div>
      {/if}
    </div>

    <ToolsPanel />
  </div>

  <StatusBar />
</div>

<style>
  .app {
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .body {
    flex: 1;
    display: flex;
    min-height: 0;
  }

  .term-host {
    position: relative;
    flex: 1;
    min-width: 0;
    background: var(--bg);
  }

  .boot-error {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--danger);
    font-size: 13px;
    padding: 20px;
    text-align: center;
  }
</style>
