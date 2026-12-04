<script>
  import {
    shells,
    sections,
    activeSectionId,
    createSection,
    setActiveSection,
    closeSection,
  } from '../stores.js';

  let picking = $state(false);

  async function pick(shellId) {
    picking = false;
    await createSection(shellId);
  }

  function requestClose(e, id) {
    e.stopPropagation();
    closeSection(id);
  }

  function onTabKey(e, id) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setActiveSection(id);
    }
  }
</script>

<div class="tabbar">
  {#each $sections as section (section.id)}
    <div
      class="tab"
      class:active={section.id === $activeSectionId}
      role="tab"
      tabindex="0"
      aria-selected={section.id === $activeSectionId}
      onclick={() => setActiveSection(section.id)}
      onkeydown={(e) => onTabKey(e, section.id)}
    >
      <span class="badge" data-shell={section.shellId}>{section.shellShort}</span>
      <span class="name">{section.shellName}</span>
      <button
        class="x"
        title="Cerrar sección"
        onclick={(e) => requestClose(e, section.id)}
        onkeydown={(e) => e.key === 'Enter' && requestClose(e, section.id)}
      >
        &times;
      </button>
    </div>
  {/each}

  <div class="add-wrap">
    <button class="add" title="Nueva sección" onclick={() => (picking = !picking)}>+</button>
    {#if picking}
      <button class="backdrop" aria-label="Cerrar menú" onclick={() => (picking = false)}></button>
      <div class="popover">
        <div class="popover-title">Nueva sección — elegir shell</div>
        {#each $shells as sh (sh.id)}
          <button class="shell-opt" onclick={() => pick(sh.id)}>
            <span class="badge" data-shell={sh.id}>{sh.short}</span>
            <span>{sh.name}</span>
          </button>
        {/each}
        {#if $shells.length === 0}
          <div class="empty">No se detectaron shells</div>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .tabbar {
    display: flex;
    align-items: stretch;
    height: var(--tab-height);
    background: var(--bg-panel);
    border-bottom: 1px solid var(--border);
    padding: 0 6px;
    gap: 4px;
    overflow-x: auto;
    overflow-y: hidden;
    flex-shrink: 0;
  }

  .tabbar::-webkit-scrollbar {
    height: 0;
  }

  .tab {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px 0 12px;
    border-radius: 7px;
    cursor: pointer;
    color: var(--text-dim);
    white-space: nowrap;
    border: 1px solid transparent;
    margin-top: 5px;
    max-width: 240px;
    user-select: none;
  }

  .tab:hover {
    background: var(--bg-hover);
    color: var(--text);
  }

  .tab.active {
    background: var(--bg-elevated);
    border-color: var(--border);
    color: var(--text);
  }

  .tab:focus-visible {
    outline: 1px solid var(--accent);
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .badge {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.5px;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.06);
    color: var(--text-dim);
    flex-shrink: 0;
  }

  .badge[data-shell='powershell'] {
    color: #7cb0ff;
    background: rgba(83, 144, 236, 0.18);
  }

  .badge[data-shell='pwsh'] {
    color: #a78bfa;
    background: rgba(124, 92, 255, 0.18);
  }

  .badge[data-shell='cmd'] {
    color: #9aa4b2;
    background: rgba(139, 148, 158, 0.16);
  }

  .badge[data-shell='zsh'] {
    color: #56d364;
    background: rgba(63, 185, 80, 0.16);
  }

  .badge[data-shell='bash'] {
    color: #e3b341;
    background: rgba(227, 179, 65, 0.16);
  }

  .x {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 4px;
    font-size: 15px;
    line-height: 1;
    color: var(--text-dim);
    opacity: 0;
    flex-shrink: 0;
  }

  .tab:hover .x,
  .tab.active .x {
    opacity: 1;
  }

  .x:hover {
    background: rgba(248, 81, 73, 0.25);
    color: var(--danger);
  }

  .add-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .add {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    font-size: 18px;
    color: var(--text-dim);
    align-self: center;
  }

  .add:hover {
    background: var(--bg-hover);
    color: var(--text);
  }

  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 30;
    cursor: default;
  }

  .popover {
    position: absolute;
    top: 34px;
    left: 0;
    z-index: 31;
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 6px;
    min-width: 210px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .popover-title {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: var(--text-dim);
    padding: 4px 8px 6px;
  }

  .shell-opt {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 6px;
    text-align: left;
  }

  .shell-opt:hover {
    background: var(--accent-soft);
  }

  .empty {
    padding: 8px 10px;
    color: var(--text-dim);
  }
</style>
