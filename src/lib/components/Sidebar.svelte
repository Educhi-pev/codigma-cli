<script>
  import {
    agents,
    activeSection,
    attention,
    archivedItems,
    now,
    openLauncher,
    focusSession,
    closeSession,
    launchCli,
    toggleSidebar,
    sidebarWidth,
    terminals,
    modules,
    editingModule,
    notifyEnabled,
    createModule,
    updateModule,
    renameModule,
    openTerminalIn,
  } from '../stores.js';
  import { AI_LOGOS } from '../ai-logos.js';
  import { ICONS, SPINNER } from '../icons.ts';
  import { formatElapsed } from '../domain/agentTitle.ts';
  import { openMenu, archivedOpen } from '../menu.ts';
  import { hints, settingsOpen, withHint } from '../shortcuts.ts';
  import BrandLogo from './BrandLogo.svelte';
  import WindowControls from './WindowControls.svelte';
  import UsageCard from './UsageCard.svelte';
  import Resizer from './Resizer.svelte';
  import { tr } from '../i18n.ts';

  const LAUNCHERS = ['agy', 'claude', 'codex', 'opencode', 'gemini', 'copilot', 'kilo', 'aider'];

  let query = $state('');
  let filter = $state('all');
  let hoverCli = $state(null);
  let hoverPos = $state({ bottom: 0, left: 0 });
  let searchInput;

  const workingCount = $derived($agents.filter((a) => a.status === 'working').length);
  const waitingCount = $derived($agents.filter((a) => a.status === 'waiting').length);

  const visible = $derived(
    $agents.filter((a) => {
      if (filter === 'working' && a.status !== 'working') return false;
      if (filter === 'waiting' && a.status !== 'waiting') return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return `${a.session.title} ${a.project} ${AI_LOGOS[a.cli]?.label ?? a.cli}`.toLowerCase().includes(q);
    })
  );

  const filtering = $derived(filter !== 'all' || query.trim() !== '');

  const moduleGroups = $derived(
    $modules
      .map((mod) => {
        const q = query.trim().toLowerCase();
        const all = $agents.filter((a) => a.moduleId === mod.id);
        const terms = $terminals.filter((t) => t.moduleId === mod.id);
        // buscar el nombre del módulo muestra todo su contenido
        const named = q !== '' && filter === 'all' && mod.name.toLowerCase().includes(q);
        return {
          mod,
          total: all.length + terms.length,
          working: all.some((a) => a.status === 'working'),
          unread: all.some((a) => $attention[a.session.id]),
          agents: named ? all : visible.filter((a) => a.moduleId === mod.id),
          terms:
            filter !== 'all'
              ? []
              : named || !q
                ? terms
                : terms.filter((t) => `${t.label} ${t.session.cwd}`.toLowerCase().includes(q)),
          named,
        };
      })
      .filter((g) => !filtering || g.named || g.agents.length || g.terms.length)
  );

  // agentes sin módulo: agrupados por proyecto
  const groups = $derived.by(() => {
    const map = new Map();
    for (const a of visible) {
      if (a.moduleId) continue;
      if (!map.has(a.project)) map.set(a.project, []);
      map.get(a.project).push(a);
    }
    return [...map.entries()];
  });

  function hover(e, cli) {
    const r = e.currentTarget.getBoundingClientRect();
    hoverPos = { bottom: window.innerHeight - r.top + 10, left: 8 };
    hoverCli = cli;
  }

  function timeAgo(t) {
    return formatElapsed(t, Date.now());
  }

  function editName(node) {
    node.focus();
    node.select();
  }

  export function focusSearch() {
    searchInput?.focus();
  }
</script>

{#snippet agentRow(a)}
  {@const logo = AI_LOGOS[a.cli]}
  {@const selected = $activeSection?.id === a.sectionId && $activeSection?.activeSessionId === a.session.id}
  <div
    class="agent"
    class:selected
    role="button"
    tabindex="0"
    onclick={() => focusSession(a.sectionId, a.session.id)}
    oncontextmenu={(e) => openMenu(e, { kind: 'section', sectionId: a.sectionId, sessionId: a.session.id })}
    onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && focusSession(a.sectionId, a.session.id)}
  >
    <span class="a-logo">
      {#if logo}{@html logo.svg}{/if}
      {#if a.status === 'working'}<span class="a-spin spin">{@html SPINNER}</span>{/if}
    </span>
    <span class="a-body">
      <span class="a-title">{a.session.title || logo?.label || a.cli}</span>
      <span class="a-sub">
        {a.status === 'working' ? $tr('Working') : a.status === 'waiting' ? $tr('Waiting') : $tr('Exited')}{a.session.task ? ` · ${a.session.task}` : ''}
      </span>
    </span>
    <span class="a-meta">
      {#if $attention[a.session.id]}<span class="unread" title={$tr('Finished — waiting for you')}></span>{/if}
      <span class="a-time">{formatElapsed(a.session.startedAt, $now)}</span>
      <button
        class="a-close"
        title={$tr('Move to module or archive')}
        aria-label={$tr('Move to module or archive')}
        onclick={(e) => openMenu(e, { kind: 'section', sectionId: a.sectionId, sessionId: a.session.id })}
      >
        <span class="ico">{@html ICONS.layers}</span>
      </button>
      <button
        class="a-close"
        title={$tr('Close')}
        aria-label={$tr('Close session')}
        onclick={(e) => {
          e.stopPropagation();
          closeSession(a.sectionId, a.session.id);
        }}
      >
        <span class="ico">{@html ICONS.x}</span>
      </button>
    </span>
  </div>
{/snippet}

{#snippet terminalRow(t)}
  {@const selected = $activeSection?.id === t.sectionId && $activeSection?.activeSessionId === t.session.id}
  <div
    class="agent term"
    class:selected
    role="button"
    tabindex="0"
    title={t.session.cwd}
    onclick={() => focusSession(t.sectionId, t.session.id)}
    oncontextmenu={(e) => openMenu(e, { kind: 'section', sectionId: t.sectionId, sessionId: t.session.id })}
    onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && focusSession(t.sectionId, t.session.id)}
  >
    <span class="a-logo t-ico">{@html ICONS.terminal}</span>
    <span class="t-cmd">{t.label}</span>
    <span class="a-meta">
      {#if t.running}<span class="live" title={$tr('Running')}></span>{/if}
      <button
        class="a-close"
        title={$tr('Close')}
        aria-label={$tr('Close terminal')}
        onclick={(e) => {
          e.stopPropagation();
          closeSession(t.sectionId, t.session.id);
        }}
      >
        <span class="ico">{@html ICONS.x}</span>
      </button>
    </span>
  </div>
{/snippet}

<aside class="sidebar" style:width={`${$sidebarWidth}px`}>
  <Resizer width={sidebarWidth} side="right" min={220} max={480} initial={280} label={$tr('Sidebar width')} />
  <div class="titlebar" data-tauri-drag-region>
    <WindowControls side="left" />
    <button class="icon-btn" title={withHint($tr('Hide sidebar'), $hints.toggleSidebar)} onclick={toggleSidebar}>
      <span class="ico">{@html ICONS.sidebar}</span>
    </button>
    <button
      class="icon-btn keys"
      aria-label={$tr('Settings')}
      title={withHint($tr('Settings'), $hints.openSettings)}
      onclick={() => settingsOpen.set(true)}
    >
      <span class="ico">{@html ICONS.settings}</span>
    </button>
    <button
      class="icon-btn"
      aria-label={$tr('Notifications')}
      aria-pressed={$notifyEnabled}
      title={$notifyEnabled ? $tr('Notify when an agent finishes: on') : $tr('Notify when an agent finishes: off')}
      onclick={() => notifyEnabled.update((v) => !v)}
    >
      <span class="ico">{@html $notifyEnabled ? ICONS.bell : ICONS.bellOff}</span>
    </button>
  </div>

  <div class="brand-row" data-tauri-drag-region>
    <BrandLogo size={36} name />
  </div>

  <div class="actions">
    <button class="new" onclick={() => openLauncher()}>
      <span class="ico">{@html ICONS.compose}</span>
      <span class="label">{$tr('New session')}</span>
      <kbd>{$hints.newSession}</kbd>
    </button>
    <button class="icon-btn" title={$tr('New work module')} aria-label={$tr('New work module')} onclick={() => createModule()}>
      <span class="ico">{@html ICONS.layers}</span>
    </button>
  </div>

  <label class="search">
    <span class="ico">{@html ICONS.search}</span>
    <input bind:this={searchInput} bind:value={query} placeholder={$tr('Search agents')} spellcheck="false" />
    {#if query}
      <button class="clear" aria-label={$tr('Clear')} onclick={() => (query = '')}>
        <span class="ico">{@html ICONS.x}</span>
      </button>
    {:else}
      <kbd>/</kbd>
    {/if}
  </label>

  <div class="filters" role="tablist">
    <button role="tab" aria-selected={filter === 'all'} class:on={filter === 'all'} onclick={() => (filter = 'all')}>
      {$tr('All')} {#if $agents.length}<span class="n">{$agents.length}</span>{/if}
    </button>
    <button role="tab" aria-selected={filter === 'waiting'} class:on={filter === 'waiting'} onclick={() => (filter = 'waiting')}>
      <span class="dot"></span>{$tr('Waiting')} {#if waitingCount}<span class="n">{waitingCount}</span>{/if}
    </button>
    <button role="tab" aria-selected={filter === 'working'} class:on={filter === 'working'} onclick={() => (filter = 'working')}>
      <span class="ico mini" class:spin={workingCount > 0}>{@html SPINNER}</span>{$tr('Working')} {#if workingCount}<span class="n">{workingCount}</span>{/if}
    </button>
  </div>

  <div class="list">
    {#if $agents.length === 0 && $modules.length === 0}
      <div class="empty">
        <div class="e-title">{$tr('No agents running')}</div>
        <div class="e-sub">{$tr('Start Claude Code, Codex, Gemini… in any tab')}</div>
      </div>
    {:else if filtering && moduleGroups.length === 0 && groups.length === 0}
      <div class="empty"><div class="e-sub">{$tr('No matches')}</div></div>
    {/if}

    {#each moduleGroups as g (g.mod.id)}
      {@const open = !g.mod.collapsed || filtering}
      <div
        class="module"
        role="group"
        aria-label={g.mod.name}
        oncontextmenu={(e) => openMenu(e, { kind: 'module', moduleId: g.mod.id })}
      >
        {#if $editingModule === g.mod.id}
          <span class="swatch" style:background={g.mod.color}></span>
          <input
            class="m-input"
            value={g.mod.name}
            maxlength="40"
            spellcheck="false"
            aria-label={$tr('Module name')}
            use:editName
            onblur={(e) => renameModule(g.mod.id, e.currentTarget.value)}
            onkeydown={(e) => {
              if (e.key === 'Escape') e.currentTarget.value = g.mod.name;
              if (e.key === 'Enter' || e.key === 'Escape') renameModule(g.mod.id, e.currentTarget.value);
            }}
          />
        {:else}
          <button
            class="m-head"
            aria-expanded={open}
            title={g.mod.cwd}
            onclick={() => updateModule(g.mod.id, { collapsed: !g.mod.collapsed })}
            ondblclick={() => editingModule.set(g.mod.id)}
          >
            <span class="swatch" style:background={g.mod.color}></span>
            <span class="m-name">{g.mod.name}</span>
            {#if !open && g.working}<span class="ico mini spin">{@html SPINNER}</span>{/if}
            {#if !open && g.unread}<span class="unread"></span>{/if}
            {#if g.total}<span class="m-count">{g.total}</span>{/if}
          </button>
          <span class="m-tools">
            <button title={$tr('New agent here')} aria-label={$tr('New agent here')} onclick={() => openLauncher(g.mod.id, g.mod.cwd)}>
              <span class="ico">{@html ICONS.compose}</span>
            </button>
            <button title={$tr('New terminal here')} aria-label={$tr('New terminal here')} onclick={() => openTerminalIn(g.mod)}>
              <span class="ico">{@html ICONS.plus}</span>
            </button>
            <button
              title={$tr('Rename, color, delete')}
              aria-label={$tr('Module options')}
              onclick={(e) => openMenu(e, { kind: 'module', moduleId: g.mod.id })}
            >
              <span class="ico">{@html ICONS.more}</span>
            </button>
          </span>
        {/if}
      </div>
      {#if open}
        <div class="m-rows">
          {#each g.agents as a (a.session.id)}
            {@render agentRow(a)}
          {/each}
          {#each g.terms as t (t.session.id)}
            {@render terminalRow(t)}
          {/each}
          {#if !g.total}
            <div class="m-empty">{$tr('Move agents here with their layers button, or right-click a tab')}</div>
          {/if}
        </div>
      {/if}
    {/each}

    {#each groups as [project, rows] (project)}
      <div class="group">{project}</div>
      {#each rows as a (a.session.id)}
        {@render agentRow(a)}
      {/each}
    {/each}
  </div>

  <div class="foot">
    <div class="launchers" role="toolbar" aria-label={$tr('Start an agent')}>
      {#each LAUNCHERS as cli (cli)}
        {@const logo = AI_LOGOS[cli]}
        {#if logo}
          <button
            class="launch"
            aria-label={$tr('Start {name}', { name: logo.label })}
            onmouseenter={(e) => hover(e, cli)}
            onmouseleave={() => (hoverCli = null)}
            onclick={() => {
              hoverCli = null;
              launchCli(cli);
            }}
          >
            {@html logo.svg}
          </button>
        {/if}
      {/each}
    </div>

    <button class="archived" onclick={() => archivedOpen.update((v) => !v)}>
      <span class="ico">{@html ICONS.archive}</span>
      <span>{$tr('Archived')}</span>
      <span class="count">{$archivedItems.length}</span>
    </button>
  </div>

  {#if hoverCli}
    <UsageCard cli={hoverCli} bottom={hoverPos.bottom} left={hoverPos.left} />
  {/if}

  {#if $archivedOpen}
    <button class="backdrop" aria-label={$tr('Close archived')} onclick={() => archivedOpen.set(false)}></button>
    <div class="archive-pop">
      <div class="pop-title">{$tr('Archived')}</div>
      {#if $archivedItems.length === 0}
        <div class="pop-empty">{$tr('Right-click a tab or an agent to move it here')}</div>
      {/if}
      <div class="pop-list">
        {#each $archivedItems.slice(0, 40) as item (item.id + item.closedAt)}
          {@const logo = item.agent ? AI_LOGOS[item.agent] : null}
          <button
            class="pop-item"
            title={item.cwd}
            onclick={(e) => openMenu(e, { kind: 'archived', item })}
            oncontextmenu={(e) => openMenu(e, { kind: 'archived', item })}
          >
            <span class="a-logo small">{#if logo}{@html logo.svg}{:else}{@html ICONS.terminal}{/if}</span>
            <span class="pi-body">
              <span class="pi-title">{item.title}</span>
              <span class="pi-sub">{item.project}{item.space?.panes.length > 1 ? ` · ${$tr('{n} panes', { n: item.space.panes.length })}` : ''} · {$tr('{time} ago', { time: timeAgo(item.closedAt) })}</span>
            </span>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</aside>

<style>
  .sidebar {
    max-width: 45vw;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    min-height: 0;
    position: relative;
  }

  .titlebar {
    height: 40px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 12px 0 14px;
  }

  .icon-btn {
    width: 26px;
    height: 26px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
  }

  .icon-btn:hover {
    background: var(--bg-hover);
    color: var(--text);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 8px 0;
  }

  .new {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 32px;
    padding: 0 8px;
    border-radius: 7px;
    color: var(--text);
    font-size: 13.5px;
    font-weight: 500;
  }

  .new:hover {
    background: var(--bg-hover);
  }

  .new .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: left;
  }

  kbd {
    font-size: 11.5px;
    color: var(--text-3);
    letter-spacing: 0.5px;
  }

  .search {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 32px;
    margin: 6px 8px 0;
    padding: 0 8px;
    border-radius: 7px;
    color: var(--text-3);
  }

  .search:focus-within {
    background: var(--bg-2);
  }

  .search input {
    flex: 1;
    min-width: 0;
    background: none;
    border: none;
    outline: none;
    font-size: 13.5px;
    color: var(--text);
  }

  .search input::placeholder {
    color: var(--text-2);
  }

  .search kbd {
    min-width: 18px;
    text-align: center;
  }

  .clear .ico {
    width: 13px;
    height: 13px;
  }

  .filters {
    display: flex;
    gap: 2px;
    margin: 10px 8px 4px;
  }

  .filters button {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 28px;
    border-radius: 7px;
    color: var(--text-2);
    font-size: 13px;
    white-space: nowrap;
  }

  .filters button:hover {
    color: var(--text);
  }

  .filters button.on {
    background: var(--bg-active);
    color: var(--text);
  }

  .filters .n {
    color: var(--text-3);
    font-variant-numeric: tabular-nums;
  }

  .filters .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--text-3);
  }

  .ico.mini {
    width: 11px;
    height: 11px;
  }

  .list {
    flex: 1;
    overflow-x: hidden;
    overflow-y: auto;
    padding: 10px 6px;
    min-height: 0;
  }

  .empty {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    text-align: center;
    padding: 0 12px;
  }

  .e-title {
    font-size: 14px;
    font-weight: 500;
  }

  .e-sub {
    font-size: 12px;
    color: var(--text-2);
  }

  .group {
    padding: 12px 8px 6px;
    font-size: 12.5px;
    color: var(--text-2);
  }

  .group:first-child {
    padding-top: 4px;
  }

  .keys {
    margin-left: auto;
    margin-right: -10px;
  }

  .module {
    display: flex;
    align-items: center;
    height: 30px;
    padding: 0 4px 0 8px;
    border-radius: 7px;
  }

  .m-rows + .module {
    margin-top: 8px;
  }

  .module:hover {
    background: var(--bg-hover);
  }

  .m-head {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 9px;
    text-align: left;
  }

  .swatch {
    width: 9px;
    height: 9px;
    border-radius: 3px;
    flex-shrink: 0;
  }

  .m-name {
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-count {
    margin-left: auto;
    padding: 0 4px;
    font-size: 12.5px;
    color: var(--text-3);
    font-variant-numeric: tabular-nums;
  }

  .m-input {
    flex: 1;
    min-width: 0;
    height: 24px;
    margin-left: 4px;
    padding: 0 5px;
    font-size: 13px;
    font-weight: 600;
    background: var(--bg-2);
    border: 1px solid var(--line-3);
    border-radius: 5px;
    outline: none;
  }

  .m-tools {
    display: none;
  }

  .module:hover .m-tools,
  .module:focus-within .m-tools {
    display: flex;
  }

  .m-tools button {
    width: 22px;
    height: 22px;
    border-radius: 5px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
  }

  .m-tools button:hover {
    background: var(--bg-3);
    color: var(--text);
  }

  .m-tools .ico {
    width: 13px;
    height: 13px;
  }

  .m-rows {
    padding-left: 8px;
  }

  .m-empty {
    padding: 4px 8px 6px 10px;
    font-size: 12px;
    color: var(--text-3);
  }

  .t-ico {
    color: var(--text-3);
    padding: 1px;
    margin: 0;
  }

  .t-cmd {
    flex: 1;
    min-width: 0;
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .live {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--ok);
  }

  .term .a-meta {
    align-self: center;
    margin: 0;
    height: 18px;
  }

  .agent {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 8px;
    border-radius: 8px;
    outline: none;
  }

  .agent:hover {
    background: var(--bg-hover);
  }

  .agent.selected {
    background: var(--bg-active);
  }

  .brand-row {
    padding: 4px 8px 12px;
  }

  .a-logo {
    position: relative;
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    display: inline-flex;
    align-self: flex-start;
    margin-top: 1px;
  }

  .a-logo :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }

  .a-logo.small {
    width: 15px;
    height: 15px;
    align-self: center;
    margin: 0;
  }

  .a-spin {
    position: absolute;
    right: -5px;
    top: -5px;
    width: 10px;
    height: 10px;
    color: var(--text);
    background: var(--bg);
    border-radius: 50%;
  }

  .a-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .a-title {
    font-size: 13.5px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .a-sub {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 12.5px;
    color: var(--text-2);
  }

  .a-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    margin-top: 2px;
  }

  .a-time {
    font-size: 12.5px;
    color: var(--text-2);
    font-variant-numeric: tabular-nums;
  }

  .unread {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
  }

  .a-close {
    display: none;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
  }

  .a-close .ico {
    width: 12px;
    height: 12px;
  }

  .agent:hover .a-time {
    display: none;
  }

  .agent:hover .a-close {
    display: flex;
  }

  .a-close:hover {
    background: var(--bg-3);
    color: var(--text);
  }

  .foot {
    flex-shrink: 0;
    padding: 0 8px 8px;
  }

  .launchers {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 8px 2px;
    border-top: 1px solid var(--line);
  }

  .launch {
    width: 28px;
    height: 28px;
    padding: 6px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .launch:hover {
    background: var(--bg-active);
  }

  .launch :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }

  .archived {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 30px;
    padding: 0 6px;
    border-top: 1px solid var(--line);
    color: var(--text-2);
    font-size: 13px;
  }

  .archived:hover {
    color: var(--text);
  }

  .archived .ico {
    width: 14px;
    height: 14px;
  }

  .archived .count {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
  }

  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 40;
  }

  .archive-pop {
    position: absolute;
    z-index: 41;
    left: 8px;
    right: 8px;
    bottom: 44px;
    max-height: 60%;
    display: flex;
    flex-direction: column;
    background: #0c0c0c;
    border: 1px solid var(--line-2);
    border-radius: 10px;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.6);
    padding: 6px;
  }

  .pop-title {
    padding: 6px 8px;
    font-size: 12px;
    color: var(--text-2);
  }

  .pop-empty {
    padding: 8px;
    color: var(--text-3);
    font-size: 12.5px;
  }

  .pop-list {
    overflow-y: auto;
  }

  .pop-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border-radius: 7px;
    text-align: left;
  }

  .pop-item:hover {
    background: var(--bg-active);
  }

  .pi-body {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .pi-title {
    font-size: 13px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pi-sub {
    font-size: 11.5px;
    color: var(--text-3);
  }
</style>
