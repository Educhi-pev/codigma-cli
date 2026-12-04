<script>
  import {
    sections,
    activeSectionId,
    setActiveSession,
    addSession,
    closeSession,
    aiBySession,
  } from '../stores.js';
  import { AI_LOGOS } from '../ai-logos.js';

  const section = $derived($sections.find((s) => s.id === $activeSectionId));

  function logoFor(sessionId) {
    const cli = $aiBySession[sessionId];
    return cli ? AI_LOGOS[cli] ?? null : null;
  }
</script>

{#if section}
  <div class="subtabs" role="tablist">
    {#each section.sessions as session (session.id)}
      {@const logo = logoFor(session.id)}
      <div
        class="subtab"
        class:active={session.id === section.activeSessionId}
        role="tab"
        tabindex="0"
        aria-selected={session.id === section.activeSessionId}
        onclick={() => setActiveSession(section.id, session.id)}
        onkeydown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setActiveSession(section.id, session.id);
          }
        }}
      >
        <span class="dot" class:exited={session.exited}></span>
        {#if logo}
          <span class="ai-ico" title={logo.label}>{@html logo.svg}</span>
        {/if}
        <span class="label">sesión {session.title}</span>
        <button
          class="x"
          title="Cerrar sesión"
          onclick={(e) => {
            e.stopPropagation();
            closeSession(section.id, session.id);
          }}
          onkeydown={(e) => e.key === 'Enter' && closeSession(section.id, session.id)}
        >
          &times;
        </button>
      </div>
    {/each}
    <button
      class="add"
      title="Nueva sesión (Ctrl+Shift+T)"
      onclick={() => addSession(section.id)}
    >
      +
    </button>
  </div>
{/if}

<style>
  .subtabs {
    display: flex;
    align-items: stretch;
    height: var(--subtab-height);
    background: var(--bg);
    border-bottom: 1px solid var(--border);
    padding: 0 8px;
    gap: 4px;
    flex-shrink: 0;
    overflow-x: auto;
  }

  .subtabs::-webkit-scrollbar {
    height: 0;
  }

  .subtab {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 6px 0 10px;
    font-size: 12px;
    color: var(--text-dim);
    cursor: pointer;
    border-radius: 6px;
    margin-top: 4px;
    white-space: nowrap;
    user-select: none;
    border: 1px solid transparent;
  }

  .subtab:hover {
    background: var(--bg-hover);
    color: var(--text);
  }

  .subtab.active {
    background: var(--bg-panel);
    border-color: var(--border);
    color: var(--text);
  }

  .subtab:focus-visible {
    outline: 1px solid var(--accent);
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--ok);
    flex-shrink: 0;
  }

  .dot.exited {
    background: var(--text-dim);
    opacity: 0.6;
  }

  .ai-ico {
    width: 13px;
    height: 13px;
    display: inline-flex;
    flex-shrink: 0;
  }

  .ai-ico :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }

  .x {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    font-size: 14px;
    line-height: 1;
    opacity: 0;
    color: var(--text-dim);
  }

  .subtab:hover .x,
  .subtab.active .x {
    opacity: 1;
  }

  .x:hover {
    background: rgba(248, 81, 73, 0.25);
    color: var(--danger);
  }

  .add {
    width: 26px;
    font-size: 16px;
    color: var(--text-dim);
    border-radius: 6px;
    align-self: center;
    height: 26px;
    margin-top: 0;
  }

  .add:hover {
    background: var(--bg-hover);
    color: var(--text);
  }
</style>
