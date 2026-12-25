<script>
  import {
    sections,
    activeSectionId,
    showLauncher,
    sidebarOpen,
    toolsOpen,
    aiBySession,
    now,
    cliOf,
    newTerminal,
    setActiveSection,
    closeSection,
    newSplit,
    toggleTools,
    toggleSidebar,
    modules,
  } from '../stores.js';
  import { AI_LOGOS } from '../ai-logos.js';
  import { ICONS } from '../icons.ts';
  import { openMenu } from '../menu.ts';
  import { hints, withHint } from '../shortcuts.ts';
  import BrandLogo from './BrandLogo.svelte';
  import WindowControls from './WindowControls.svelte';
  import { tr } from '../i18n.ts';

  function tabCli(section) {
    const sess = section.sessions.find((s) => s.id === section.activeSessionId);
    if (sess) {
      const own = cliOf(sess, $aiBySession, $now);
      if (own) return own;
    }
    for (const s of section.sessions) {
      const c = cliOf(s, $aiBySession, $now);
      if (c) return c;
    }
    return null;
  }
</script>

<header class="tabbar" data-tauri-drag-region>
  {#if !$sidebarOpen}
    <div class="lead" data-tauri-drag-region>
      <WindowControls side="left" />
      <BrandLogo />
      <button class="icon-btn" title={withHint($tr('Show sidebar'), $hints.toggleSidebar)} onclick={toggleSidebar}>
        <span class="ico">{@html ICONS.sidebar}</span>
      </button>
    </div>
  {/if}

  <div class="tabs" data-tauri-drag-region>
    {#each $sections as section (section.id)}
      {@const cli = tabCli(section)}
      {@const logo = cli ? AI_LOGOS[cli] : null}
      {@const mod = $modules.find((m) => m.id === section.moduleId)}
      {@const active = section.id === $activeSectionId && !$showLauncher}
      <div
        class="tab"
        class:active
        role="tab"
        tabindex="0"
        aria-selected={active}
        title={mod ? `${mod.name} · ${section.project}` : section.project}
        onclick={() => setActiveSection(section.id)}
        onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && setActiveSection(section.id)}
        oncontextmenu={(e) => openMenu(e, { kind: 'section', sectionId: section.id })}
        onauxclick={(e) => e.button === 1 && closeSection(section.id)}
      >
        {#if mod}<span class="t-mod" style:background={mod.color}></span>{/if}
        {#if logo}
          <span class="t-logo">{@html logo.svg}</span>
        {:else}
          <span class="ico t-ico">{@html ICONS.terminal}</span>
        {/if}
        <span class="t-name">{section.project}</span>
        <button
          class="t-x"
          aria-label={$tr('Close space')}
          onclick={(e) => {
            e.stopPropagation();
            closeSection(section.id);
          }}
        >
          <span class="ico">{@html ICONS.x}</span>
        </button>
      </div>
    {/each}

    {#if $showLauncher}
      <div class="tab active" role="tab" aria-selected="true">
        <span class="ico t-ico">{@html ICONS.terminal}</span>
        <span class="t-name">{$tr('New space')}</span>
      </div>
    {/if}

    <button class="icon-btn add" title={withHint($tr('New terminal'), $hints.newTerminal)} onclick={() => newTerminal()}>
      <span class="ico">{@html ICONS.plus}</span>
    </button>
  </div>

  <div class="right">
    <button class="icon-btn" title={withHint($tr('Split right'), $hints.splitRight)} onclick={() => newSplit('right')}>
      <span class="ico">{@html ICONS.splitRight}</span>
    </button>
    <button class="icon-btn" title={withHint($tr('Split down'), $hints.splitDown)} onclick={() => newSplit('bottom')}>
      <span class="ico">{@html ICONS.splitDown}</span>
    </button>
    <button class="icon-btn" class:on={$toolsOpen} title={withHint($tr('Files'), $hints.toggleFiles)} onclick={toggleTools}>
      <span class="ico">{@html ICONS.files}</span>
    </button>
  </div>
  <WindowControls side="right" />
</header>

<style>
  .tabbar {
    height: var(--tabbar-h);
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 0 0 6px;
    min-width: 0;
  }

  .lead {
    display: flex;
    align-items: center;
    gap: 14px;
    height: 100%;
    padding: 0 6px 0 8px;
  }

  .tabs {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 4px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .tabs::-webkit-scrollbar {
    display: none;
  }

  .tab {
    display: flex;
    align-items: center;
    gap: 7px;
    height: 28px;
    max-width: 200px;
    padding: 0 6px 0 9px;
    border-radius: 7px;
    border: 1px solid transparent;
    color: var(--text-2);
    font-size: 13px;
    flex-shrink: 0;
    outline: none;
  }

  .tab:hover {
    color: var(--text);
    background: var(--bg-hover);
  }

  .tab.active {
    color: var(--text);
    background: var(--bg-2);
    border-color: var(--line-2);
  }

  .t-mod {
    width: 7px;
    height: 7px;
    border-radius: 2.5px;
    flex-shrink: 0;
  }

  .t-logo {
    width: 14px;
    height: 14px;
    display: inline-flex;
    flex-shrink: 0;
  }

  .t-logo :global(svg) {
    width: 100%;
    height: 100%;
  }

  .t-ico {
    width: 14px;
    height: 14px;
  }

  .t-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .t-x {
    width: 16px;
    height: 16px;
    border-radius: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-3);
    visibility: hidden;
  }

  .t-x .ico {
    width: 11px;
    height: 11px;
  }

  .tab:hover .t-x {
    visibility: visible;
  }

  .t-x:hover {
    background: var(--bg-3);
    color: var(--text);
  }

  .icon-btn {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
    flex-shrink: 0;
  }

  .icon-btn:hover {
    background: var(--bg-hover);
    color: var(--text);
  }

  .icon-btn.on {
    color: var(--text);
    background: var(--bg-active);
  }

  .right {
    margin-right: 6px;
    display: flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }
</style>
