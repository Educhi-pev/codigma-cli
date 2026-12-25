<script>
  import TerminalView from './TerminalView.svelte';
  import { aiBySession, cwdHome, now, cliOf, setActiveSession, closeSession, toggleMaximizePane, newSplit } from '../stores.js';
  import { AI_LOGOS } from '../ai-logos.js';
  import { ICONS } from '../icons.ts';
  import { openMenu } from '../menu.ts';
  import { displayPath } from '../domain/path.ts';
  import { tr } from '../i18n.ts';

  let {
    section,
    session,
    visible = false,
    active = false,
    maximized = false,
    dropZone = null,
    dragging = false,
    onheaderdown,
  } = $props();

  const cli = $derived(cliOf(session, $aiBySession, $now));
  const logo = $derived(cli ? AI_LOGOS[cli] ?? null : null);
  const path = $derived(displayPath(session.cwd, $cwdHome) || '~');
  const title = $derived(logo ? session.title || logo.label : path);
</script>

<section
  class="pane"
  class:active
  class:dragging
  onfocusin={() => !active && setActiveSession(section.id, session.id)}
  onpointerdown={() => !active && setActiveSession(section.id, session.id)}
  aria-label={title}
>
  <header
    class="head"
    role="toolbar"
    tabindex="-1"
    onpointerdown={(e) => onheaderdown?.(e, session.id, title)}
    oncontextmenu={(e) => openMenu(e, { kind: 'section', sectionId: section.id, sessionId: session.id })}
  >
    {#if logo}
      <span class="h-logo">{@html logo.svg}</span>
    {:else}
      <span class="ico h-ico">{@html ICONS.terminal}</span>
    {/if}
    <span class="h-title" title={session.cwd}>{title}</span>

    <span class="h-actions">
      <button
        title={maximized ? $tr('Restore') : $tr('Maximize')}
        aria-label={maximized ? $tr('Restore') : $tr('Maximize')}
        onpointerdown={(e) => e.stopPropagation()}
        onclick={() => toggleMaximizePane(section.id, session.id)}
      >
        <span class="ico">{@html maximized ? ICONS.minimize : ICONS.maximize}</span>
      </button>
      <button
        title={$tr('Split right')}
        aria-label={$tr('Split right')}
        onpointerdown={(e) => e.stopPropagation()}
        onclick={() => {
          setActiveSession(section.id, session.id);
          newSplit('right');
        }}
      >
        <span class="ico">{@html ICONS.splitRight}</span>
      </button>
      <button
        title={$tr('Close')}
        aria-label={$tr('Close pane')}
        onpointerdown={(e) => e.stopPropagation()}
        onclick={() => closeSession(section.id, session.id)}
      >
        <span class="ico">{@html ICONS.x}</span>
      </button>
    </span>
  </header>

  <div class="body">
    <TerminalView sessionId={session.id} {visible} focused={visible && active} />
  </div>

  {#if dropZone}
    <div class="drop {dropZone}"></div>
  {/if}
</section>

<style>
  .pane {
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }

  .pane.active {
    border-color: var(--line-2);
  }

  .pane.dragging {
    opacity: 0.35;
  }

  .head {
    height: 34px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 6px 0 11px;
    color: var(--text);
    font-size: 13px;
  }

  .h-logo {
    width: 14px;
    height: 14px;
    display: inline-flex;
    flex-shrink: 0;
  }

  .h-logo :global(svg) {
    width: 100%;
    height: 100%;
  }

  .h-ico {
    width: 14px;
    height: 14px;
    color: var(--text-2);
  }

  .h-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .h-actions {
    display: flex;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.12s;
  }

  .pane:hover .h-actions,
  .pane.active .h-actions {
    opacity: 1;
  }

  .h-actions button {
    width: 22px;
    height: 22px;
    border-radius: 5px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-3);
  }

  .h-actions .ico {
    width: 13px;
    height: 13px;
  }

  .h-actions button:hover {
    background: var(--bg-3);
    color: var(--text);
  }

  .body {
    position: relative;
    flex: 1;
    min-height: 0;
  }

  .drop {
    position: absolute;
    z-index: 5;
    background: rgba(110, 168, 255, 0.12);
    border: 1px solid rgba(110, 168, 255, 0.55);
    border-radius: 6px;
    pointer-events: none;
    transition: all 0.1s;
  }

  .drop.center {
    inset: 6px;
  }

  .drop.left {
    inset: 6px 50% 6px 6px;
  }

  .drop.right {
    inset: 6px 6px 6px 50%;
  }

  .drop.top {
    inset: 6px 6px 50% 6px;
  }

  .drop.bottom {
    inset: 50% 6px 6px 6px;
  }
</style>
