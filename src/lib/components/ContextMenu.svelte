<script>
  import { contextMenu, archivedOpen } from '../menu.ts';
  import {
    sections,
    modules,
    editingModule,
    createModule,
    assignModule,
    updateModule,
    deleteModule,
    archive,
    unarchive,
    deleteArchived,
    closeSection,
    closeSession,
  } from '../stores.js';
  import { MODULE_COLORS } from '../domain/modules.ts';
  import { ICONS } from '../icons.ts';
  import { tr } from '../i18n.ts';

  let el = $state();
  let pos = $state({ x: 0, y: 0 });

  const target = $derived($contextMenu?.target);
  const section = $derived(target?.kind === 'section' ? $sections.find((s) => s.id === target.sectionId) : null);
  const mod = $derived(target?.kind === 'module' ? $modules.find((m) => m.id === target.moduleId) : null);

  const archived = $derived(target?.kind === 'archived' ? target.item : null);
  // clic en un panel de una pestaña dividida: archivar y cerrar solo le afectan a él
  const pane = $derived(section && section.sessions.length > 1 ? target.sessionId : undefined);

  // dentro de la ventana aunque se abra cerca del borde
  $effect(() => {
    if (!$contextMenu || !el) return;
    const r = el.getBoundingClientRect();
    pos = {
      x: Math.max(8, Math.min($contextMenu.x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min($contextMenu.y, window.innerHeight - r.height - 8)),
    };
  });

  // El foco sale de la terminal mientras el menú está abierto y vuelve al cerrarlo
  let before = null;
  $effect(() => {
    if (!$contextMenu) return;
    // tras el clic, el panel pulsado aún puede pedir el foco en el siguiente fotograma
    const timer = setTimeout(() => {
      before = document.activeElement;
      el?.querySelector('button')?.focus();
    }, 40);
    return () => clearTimeout(timer);
  });

  function close() {
    if (!$contextMenu) return;
    contextMenu.set(null);
    before?.focus?.();
    before = null;
  }

  // la acción va primero: al cerrar, `section` y `mod` pasan a ser null
  function run(fn) {
    fn();
    close();
  }
</script>

<svelte:window
  onkeydowncapture={(e) => {
    if (!$contextMenu || e.key !== 'Escape') return;
    // que no llegue a la terminal: ahí Esc interrumpe al agente
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
  }}
  onresize={close}
/>

{#if section || mod || archived}
  <button
    class="backdrop"
    aria-label={$tr('Close menu')}
    tabindex="-1"
    onclick={close}
    oncontextmenu={(e) => {
      e.preventDefault();
      close();
    }}
  ></button>
  <div class="menu" role="menu" bind:this={el} style:left={`${pos.x}px`} style:top={`${pos.y}px`}>
    {#if section}
      <div class="m-label">{$tr('Move to module')}</div>
      <div class="m-scroll">
        {#each $modules as m (m.id)}
          <button role="menuitem" class="m-item" onclick={() => run(() => assignModule(section.id, m.id))}>
            <span class="swatch" style:background={m.color}></span>
            <span class="m-name">{m.name}</span>
            {#if section.moduleId === m.id}<span class="ico">{@html ICONS.check}</span>{/if}
          </button>
        {/each}
      </div>
      <button role="menuitem" class="m-item" onclick={() => run(() => createModule(section.id))}>
        <span class="ico">{@html ICONS.plus}</span><span class="m-name">{$tr('New module')}</span>
      </button>
      {#if section.moduleId}
        <button role="menuitem" class="m-item" onclick={() => run(() => assignModule(section.id, null))}>
          <span class="ico">{@html ICONS.x}</span><span class="m-name">{$tr('Remove from module')}</span>
        </button>
      {/if}
      <div class="m-sep"></div>
      <button
        role="menuitem"
        class="m-item"
        title={$tr('Closes it and keeps it in Archived')}
        onclick={() => run(() => archive(section.id, pane))}
      >
        <span class="ico">{@html ICONS.archive}</span>
        <span class="m-name">{pane ? $tr('Move pane to archived') : $tr('Move to archived')}</span>
      </button>
      <button
        role="menuitem"
        class="m-item"
        onclick={() => run(() => (pane ? closeSession(section.id, pane) : closeSection(section.id)))}
      >
        <span class="ico">{@html ICONS.x}</span><span class="m-name">{pane ? $tr('Close pane') : $tr('Close')}</span>
      </button>
    {:else if archived}
      <button
        role="menuitem"
        class="m-item"
        onclick={() =>
          run(() => {
            archivedOpen.set(false);
            unarchive(archived);
          })}
      >
        <span class="ico">{@html ICONS.archive}</span><span class="m-name">{$tr('Remove from archived')}</span>
      </button>
      <button role="menuitem" class="m-item" onclick={() => run(() => deleteArchived(archived))}>
        <span class="ico">{@html ICONS.x}</span><span class="m-name">{$tr('Delete permanently')}</span>
      </button>
    {:else if mod}
      <button role="menuitem" class="m-item" onclick={() => run(() => editingModule.set(mod.id))}>
        <span class="m-name">{$tr('Rename')}</span>
      </button>
      <div class="colors">
        {#each MODULE_COLORS as c (c)}
          <button
            class="color"
            class:on={mod.color === c}
            aria-label={$tr('Color {color}', { color: c })}
            style:background={c}
            onclick={() => run(() => updateModule(mod.id, { color: c }))}
          ></button>
        {/each}
      </div>
      <button
        role="menuitem"
        class="m-item"
        title={$tr('Its tabs stay open')}
        onclick={() => run(() => deleteModule(mod.id))}
      >
        <span class="m-name">{$tr('Delete module')}</span>
      </button>
    {/if}
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
  }

  .menu {
    position: fixed;
    z-index: 61;
    width: 210px;
    padding: 5px;
    background: #0c0c0c;
    border: 1px solid var(--line-2);
    border-radius: 10px;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.6);
  }

  .m-label {
    padding: 5px 8px;
    font-size: 12px;
    color: var(--text-3);
  }

  .m-sep {
    height: 1px;
    margin: 5px 3px;
    background: var(--line-2);
  }

  .m-scroll {
    max-height: 240px;
    overflow-y: auto;
  }

  .m-item {
    width: 100%;
    height: 30px;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 0 8px;
    border-radius: 6px;
    text-align: left;
    font-size: 13px;
    outline: none;
  }

  .m-item:hover,
  .m-item:focus-visible {
    background: var(--bg-active);
  }

  .m-item .ico {
    width: 13px;
    height: 13px;
    color: var(--text-2);
  }

  .m-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .swatch {
    width: 8px;
    height: 8px;
    margin: 0 2.5px;
    border-radius: 3px;
    flex-shrink: 0;
  }

  .colors {
    display: flex;
    justify-content: space-between;
    padding: 7px 8px;
  }

  .color {
    width: 15px;
    height: 15px;
    border-radius: 5px;
  }

  .color.on {
    outline: 1.5px solid var(--text);
    outline-offset: 2px;
  }
</style>
