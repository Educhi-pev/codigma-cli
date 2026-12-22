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
  import ModuleMenu from './lib/components/ModuleMenu.svelte';
  import ShellPicker from './lib/components/ShellPicker.svelte';
  import { shellPicker, lastShell } from './lib/shellPicker.ts';
  import { openFiles, closeFiles } from './lib/editor.ts';
  import {
    sections,
    activeSectionId,
    sidebarOpen,
    showLauncher,
    aiBySession,
    refreshActiveGit,
    initShells,
    loadHome,
    loadAiProviders,
    createSection,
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
          bootError = 'No shell was found on this system.';
          return;
        }
        await createSection({ shellId: lastShell() });
      } catch (e) {
        if (!disposed) bootError = 'Startup error: ' + String(e);
      }
    })();

    const clock = setInterval(tick, 1000);
    const gitTimer = setInterval(() => refreshActiveGit(), 4000);

    listen('pty-exit', (ev) => handlePtyExit(ev.payload))
      .then((f) => unlisteners.push(f))
      .catch(() => {});
    listen('ai-status', (ev) => {
      const map = ev.payload?.sessions;
      if (map && typeof map === 'object') aiBySession.set(map);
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
          const open = get(openFiles);
          if (!open.some((f) => f.dirty)) return;
          e.preventDefault();
          closeFiles(open.map((f) => f.path), () => void win.destroy());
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

    const onKey = (e) => {
      if (get(shellPicker)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const stop = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (k === 't' && ((mod && e.shiftKey) || (e.metaKey && !e.shiftKey))) {
        stop();
        newTerminal();
      } else if (mod && e.shiftKey && k === 'n') {
        stop();
        openLauncher();
      } else if (mod && e.shiftKey && k === 'd') {
        stop();
        newSplit('right');
      } else if (mod && e.shiftKey && k === 'e') {
        stop();
        newSplit('bottom');
      } else if (mod && e.shiftKey && k === 's') {
        stop();
        toggleSidebar();
      } else if (mod && !e.shiftKey && k === 'b') {
        stop();
        toggleTools();
      } else if (mod && e.key === 'Tab') {
        stop();
        cycleSection(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape' && get(showLauncher) && get(sections).length > 0 && !inField()) {
        showLauncher.set(false);
      } else if (e.key === '/' && !mod && !e.altKey && !inField() && !document.activeElement?.closest('.xterm')) {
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
      clearInterval(gitTimer);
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

          {#if $showLauncher || ($sections.length === 0 && !bootError)}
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

  <ModuleMenu />
  <ShellPicker />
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
