<script>
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { listen } from '@tauri-apps/api/event';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import TopBar from './lib/components/TopBar.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import Workspace from './lib/components/Workspace.svelte';
  import HomeLauncher from './lib/components/HomeLauncher.svelte';
  import ToolsPanel from './lib/components/ToolsPanel.svelte';
  import EditorPanel from './lib/components/EditorPanel.svelte';
  import ContextMenu from './lib/components/ContextMenu.svelte';
  import ShellPicker from './lib/components/ShellPicker.svelte';
  import { shellPicker } from './lib/shellPicker.ts';
  import SettingsDialog from './lib/components/SettingsDialog.svelte';
  import { openFiles, activeFile, closeFiles, leaveFiles, restoreOpenFiles } from './lib/editor.ts';
  import { say } from './lib/i18n.ts';
  import { matchShortcut } from './lib/domain/shortcuts.ts';
  import { bindings, settingsOpen } from './lib/shortcuts.ts';
  import {
    sections,
    activeSectionId,
    sidebarOpen,
    showLauncher,
    activeSection,
    setAiStatus,
    restoreWorkspace,
    saveWorkspace,
    closeSession,
    closeSection,
    toggleMaximizePane,
    goToSection,
    cyclePane,
    goToPane,
    focusNeighbor,
    initShells,
    loadHome,
    loadAiProviders,
    newTerminal,
    newSplit,
    cycleSection,
    handlePtyExit,
    toggleTools,
    toggleSidebar,
    openLauncher,
    tick,
    windowFocused,
    focusFromNotification,
  } from './lib/stores.js';

  let bootError = $state('');
  let ready = $state(false);
  let sidebarRef = $state();

  onMount(() => {
    const unlisteners = [];
    let disposed = false;

    (async () => {
      try {
        await loadHome();
        await loadAiProviders();
        const list = await initShells();
        if (disposed) return;
        if (list.length === 0) {
          bootError = say('No shell was found on this system.');
          return;
        }
        showLauncher.set(!(await restoreWorkspace()));
        restoreOpenFiles();
      } catch (e) {
        if (!disposed) bootError = say('Startup error: {error}', { error: String(e) });
      } finally {
        ready = true;
      }
    })();

    const clock = setInterval(tick, 1000);

    listen('pty-exit', (ev) => handlePtyExit(ev.payload))
      .then((f) => unlisteners.push(f))
      .catch(() => {});
    listen('ai-status', (ev) => {
      const map = ev.payload?.sessions;
      if (map && typeof map === 'object') setAiStatus(map, ev.payload.resume);
    })
      .then((f) => unlisteners.push(f))
      .catch(() => {});

    listen('notify-click', (ev) => focusFromNotification(ev.payload))
      .then((f) => unlisteners.push(f))
      .catch(() => {});

    // cerrar la ventana con archivos sin guardar: preguntar primero
    try {
      const win = getCurrentWindow();
      win
        .onCloseRequested((e) => {
          saveWorkspace();
          if (!get(openFiles).some((f) => f.dirty)) return;
          e.preventDefault();
          leaveFiles(() => void win.destroy());
        })
        .then((f) => (disposed ? f() : unlisteners.push(f)))
        .catch(() => {});
    } catch {
      /* vista previa en el navegador: no hay ventana */
    }

    const inField = () => {
      const a = document.activeElement;
      return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || Boolean(a?.isContentEditable);
    };

    /** Cerrar con el foco en el editor cierra el archivo, no la terminal que hay detrás. */
    const closeInEditor = () => {
      const path = get(activeFile);
      if (!path || !document.activeElement?.closest('.editor')) return false;
      closeFiles([path]);
      return true;
    };
    const closeActive = (whole) => {
      if (closeInEditor()) return;
      const sec = get(activeSection);
      if (get(showLauncher)) {
        if (sec) showLauncher.set(false);
      } else if (whole && sec) closeSection(sec.id);
      else if (sec?.activeSessionId) closeSession(sec.id, sec.activeSessionId);
    };

    const actions = {
      newTerminal: () => void newTerminal(),
      newSession: () => openLauncher(),
      closeTab: () => closeActive(true),
      nextTab: () => cycleSection(1),
      prevTab: () => cycleSection(-1),
      goToTab: goToSection,
      splitRight: () => void newSplit('right'),
      splitDown: () => void newSplit('bottom'),
      closePane: () => closeActive(false),
      zoomPane: () => {
        const sec = get(activeSection);
        if (sec && sec.sessions.length > 1 && !get(showLauncher)) toggleMaximizePane(sec.id, sec.activeSessionId);
      },
      nextPane: () => cyclePane(1),
      prevPane: () => cyclePane(-1),
      paneLeft: () => focusNeighbor('left'),
      paneRight: () => focusNeighbor('right'),
      paneUp: () => focusNeighbor('top'),
      paneDown: () => focusNeighbor('bottom'),
      goToPane,
      toggleSidebar,
      toggleFiles: toggleTools,
      openSettings: () => settingsOpen.set(true),
    };
    // mantener pulsada la tecla solo repite el movimiento, nunca abrir o cerrar
    const REPEATABLE = new Set(['nextTab', 'prevTab', 'nextPane', 'prevPane', 'paneLeft', 'paneRight', 'paneUp', 'paneDown']);

    const onKey = (e) => {
      if (get(shellPicker) || get(settingsOpen)) return;
      const hit = matchShortcut(e, get(bindings));
      if (hit) {
        const moved = e.repeat && !REPEATABLE.has(hit.action) ? true : actions[hit.action](hit.digit);
        // sin a dónde moverse, la combinación sigue hasta la terminal (Ctrl+Shift+← selecciona, etc.)
        if (moved === false && e.key !== 'Tab') return;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Escape' && get(showLauncher) && get(sections).length > 0 && !inField()) {
        showLauncher.set(false);
      } else if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !inField() &&
        !document.activeElement?.closest('.xterm')
      ) {
        e.preventDefault();
        sidebarOpen.set(true);
        requestAnimationFrame(() => sidebarRef?.focusSearch?.());
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('focus', windowFocused);

    return () => {
      disposed = true;
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('focus', windowFocused);
      clearInterval(clock);
      unlisteners.forEach((f) => f());
    };
  });
</script>

<div class="app">
  {#if $sidebarOpen}
    <Sidebar bind:this={sidebarRef} />
  {/if}

  <div class="main">
    <TopBar />
    <div class="content">
      <div class="work">
        <div class="stage">
          {#each $sections as section (section.id)}
            <Workspace {section} visible={section.id === $activeSectionId && !$showLauncher} />
          {/each}

          {#if ready && ($showLauncher || ($sections.length === 0 && !bootError))}
            <HomeLauncher />
          {/if}

          {#if bootError}
            <div class="boot-error">{bootError}</div>
          {/if}
        </div>
        {#if $openFiles.length}
          <EditorPanel />
        {/if}
      </div>
      <ToolsPanel />
    </div>
  </div>

  <ContextMenu />
  <ShellPicker />
  <SettingsDialog />
</div>

<style>
  .app {
    height: 100%;
    display: flex;
    overflow: hidden;
    background: var(--bg);
  }

  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .content {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
  }

  .work {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    container: work / inline-size;
  }

  .stage {
    position: relative;
    flex: 1;
    min-width: 0;
  }

  .boot-error {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--danger);
    padding: 20px;
    text-align: center;
  }
</style>
