<script>
  import { moduleMenu } from '../menu.ts';
  import {
    sections,
    modules,
    editingModule,
    createModule,
    assignModule,
    updateModule,
    deleteModule,
  } from '../stores.js';
  import { MODULE_COLORS } from '../domain/modules.ts';
  import { ICONS } from '../icons.ts';

  let el = $state();
  let pos = $state({ x: 0, y: 0 });

  const target = $derived($moduleMenu?.target);
  const section = $derived(target?.kind === 'section' ? $sections.find((s) => s.id === target.sectionId) : null);
  const mod = $derived(target?.kind === 'module' ? $modules.find((m) => m.id === target.moduleId) : null);

  // dentro de la ventana aunque se abra cerca del borde
  $effect(() => {
    if (!$moduleMenu || !el) return;
    const r = el.getBoundingClientRect();
    pos = {
      x: Math.max(8, Math.min($moduleMenu.x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min($moduleMenu.y, window.innerHeight - r.height - 8)),
    };
    el.querySelector('button')?.focus();
  });

  const close = () => moduleMenu.set(null);

  // la acción va primero: al cerrar, `section` y `mod` pasan a ser null
  function run(fn) {
    fn();
    close();
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if ($moduleMenu && e.key === 'Escape') close();
  }}
  onresize={close}
/>

{#if section || mod}
  <button
    class="backdrop"
    aria-label="Close menu"
    tabindex="-1"
    onclick={close}
    oncontextmenu={(e) => {
      e.preventDefault();
      close();
    }}
  ></button>
  <div class="menu" role="menu" bind:this={el} style:left={`${pos.x}px`} style:top={`${pos.y}px`}>
    {#if section}
      <div class="m-label">Move to module</div>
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
        <span class="ico">{@html ICONS.plus}</span><span class="m-name">New module</span>
      </button>
      {#if section.moduleId}
        <button role="menuitem" class="m-item" onclick={() => run(() => assignModule(section.id, null))}>
          <span class="ico">{@html ICONS.x}</span><span class="m-name">Remove from module</span>
        </button>
      {/if}
    {:else if mod}
      <button role="menuitem" class="m-item" onclick={() => run(() => editingModule.set(mod.id))}>
        <span class="m-name">Rename</span>
      </button>
      <div class="colors">
        {#each MODULE_COLORS as c (c)}
          <button
            class="color"
            class:on={mod.color === c}
            aria-label={`Color ${c}`}
            style:background={c}
            onclick={() => run(() => updateModule(mod.id, { color: c }))}
          ></button>
        {/each}
      </div>
      <button
        role="menuitem"
        class="m-item"
        title="Its tabs stay open"
        onclick={() => run(() => deleteModule(mod.id))}
      >
        <span class="m-name">Delete module</span>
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
