<script>
  import { sections, activeSectionId, cwd, toolsOpen, toggleTools, aiBySession } from '../stores.js';
  import { AI_LOGOS } from '../ai-logos.js';

  const section = $derived($sections.find((s) => s.id === $activeSectionId));
  const cwdShort = $derived(
    $cwd || '—'
  );
  const aiId = $derived(
    section?.activeSessionId ? $aiBySession[section.activeSessionId] ?? null : null
  );
  const aiLogo = $derived(aiId ? AI_LOGOS[aiId] ?? null : null);
</script>

<div class="status">
  <span class="badge" data-shell={section?.shellId ?? ''}>{section?.shellShort ?? '—'}</span>
  <span class="cwd" title={$cwd}>{cwdShort}</span>
  <span class="spacer"></span>

  <span class="ai" title={aiLogo ? `CLI de AI activa: ${aiLogo.label}` : 'Se activa al correr una CLI de AI (claude, codex, gemini...)'}>
    {#if aiLogo}
      <span class="ai-logo-live">{@html aiLogo.svg}</span>
      <span class="ai-label">{aiLogo.label}</span>
    {:else}
      <span class="ai-logo idle"></span>
      <span class="ai-label">AI: —</span>
    {/if}
  </span>

  <button class="tools-btn" class:on={$toolsOpen} onclick={toggleTools} title="Explorador + búsqueda (Ctrl+B)">
    <span class="ico">▤</span> Tools
    <kbd>Ctrl+B</kbd>
  </button>
</div>

<style>
  .status {
    display: flex;
    align-items: center;
    gap: 10px;
    height: var(--status-height);
    padding: 0 10px;
    background: var(--bg-panel);
    border-top: 1px solid var(--border);
    font-size: 11px;
    color: var(--text-dim);
    flex-shrink: 0;
    user-select: none;
  }

  .badge {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.5px;
    padding: 1px 5px;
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

  .cwd {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  .spacer {
    flex: 1;
  }

  .ai {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid var(--border);
  }

  .ai-logo {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: conic-gradient(from 180deg, #5b8cff, #bc8cff, #39c5cf, #5b8cff);
    opacity: 0.45;
  }

  .ai-logo.idle {
    background: #3a4160;
    opacity: 1;
  }

  .ai-logo-live {
    width: 13px;
    height: 13px;
    display: inline-flex;
    flex-shrink: 0;
  }

  .ai-logo-live :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }

  .ai-label {
    font-size: 10px;
  }

  .tools-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 3px 9px;
    border-radius: 6px;
    border: 1px solid var(--border);
    color: var(--text-dim);
    font-size: 11px;
    background: rgba(255, 255, 255, 0.03);
  }

  .tools-btn:hover {
    color: var(--text);
    background: var(--bg-hover);
  }

  .tools-btn.on {
    color: var(--accent);
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .ico {
    font-size: 12px;
  }

  kbd {
    font-family: inherit;
    font-size: 9px;
    padding: 1px 4px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid var(--border);
    color: var(--text-dim);
  }
</style>
