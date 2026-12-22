<script>
  import {
    cwd,
    cwdHome,
    recentDirs,
    launcherDir,
    launcherModule,
    modules,
    aiProviders,
    sections,
    showLauncher,
    fetchGit,
    createSection,
    launchAgent,
  } from '../stores.js';
  import { AI_LOGOS } from '../ai-logos.js';
  import { ICONS } from '../icons.ts';
  import logo from '../../assets/logo.png';
  import { AGENT_SPECS, PERMISSION_LABELS } from '../domain/agents.ts';
  import { basename, displayPath } from '../domain/path.ts';

  const saved = JSON.parse(localStorage.getItem('tm.launcher') ?? '{}');

  let prompt = $state('');
  let agentId = $state(saved.agentId ?? 'claude');
  let models = $state(saved.models ?? {});
  let mode = $state(saved.mode ?? 'ask');
  let menu = $state(null); // 'dir' | 'model' | 'mode' | null
  let customModel = $state('');
  let dirInput = $state('');
  let git = $state(null);
  let input;

  const installed = $derived(new Set($aiProviders.filter((p) => p.installed).map((p) => p.id)));
  const specs = $derived.by(() => {
    const list = AGENT_SPECS.filter((s) => installed.has(s.id));
    return list.length ? list : AGENT_SPECS;
  });
  const spec = $derived(specs.find((s) => s.id === agentId) ?? specs[0]);
  const model = $derived(models[spec.id] ?? 'default');
  const modelLabel = $derived(spec.models.find((m) => m.id === model)?.label ?? model);
  const dir = $derived($launcherDir || $cwd || $cwdHome);
  const project = $derived(basename(dir));
  const mod = $derived($modules.find((m) => m.id === $launcherModule));
  const isHome = $derived(!dir || dir === $cwdHome);

  $effect(() => {
    localStorage.setItem('tm.launcher', JSON.stringify({ agentId: spec.id, models, mode }));
  });

  $effect(() => {
    const d = dir;
    git = null;
    if (d) fetchGit(d).then((g) => d === dir && (git = g));
  });

  $effect(() => {
    requestAnimationFrame(() => input?.focus());
  });

  function cycleAgent(step = 1) {
    const i = specs.findIndex((s) => s.id === spec.id);
    agentId = specs[(i + step + specs.length) % specs.length].id;
  }

  function submit() {
    launchAgent({ agentId: spec.id, prompt, model, mode, cwd: dir });
    prompt = '';
  }

  function onKey(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      cycleAgent(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    } else if (e.key === 'Escape') {
      if (menu) menu = null;
      else if ($sections.length) showLauncher.set(false);
    }
  }

  function chooseDir(d) {
    launcherDir.set(d);
    menu = null;
    input?.focus();
  }
</script>

<div class="launcher">
  <div class="col">
    <div class="brand"><img src={logo} alt="" />Codigma CLI</div>
    <div class="ctx">
      <button class="dir" onclick={() => (menu = menu === 'dir' ? null : 'dir')}>
        <span class="ico">{@html ICONS.folder}</span>
        <span>{displayPath(dir, $cwdHome) || '~'}</span>
      </button>
      {#if git?.repo}
        <span class="branch"><span class="ico">{@html ICONS.branch}</span>{git.branch}</span>
      {/if}
      {#if mod}
        <span class="mod" title="Opens in this module"><i style:background={mod.color}></i>{mod.name}</span>
      {/if}
      <span class="grow"></span>
      <button class="open-term" onclick={() => createSection({ cwd: dir })}>
        <span class="ico">{@html ICONS.terminal}</span>
        Open terminal
      </button>

      {#if menu === 'dir'}
        <div class="menu dir-menu">
          <form
            class="dir-form"
            onsubmit={(e) => {
              e.preventDefault();
              if (dirInput.trim()) chooseDir(dirInput.trim());
            }}
          >
            <input bind:value={dirInput} placeholder="Paste a folder path…" spellcheck="false" />
          </form>
          <button class="m-item" onclick={() => chooseDir($cwdHome)}>
            <span class="ico">{@html ICONS.folder}</span>~
          </button>
          {#each $recentDirs as d (d)}
            <button class="m-item" onclick={() => chooseDir(d)} title={d}>
              <span class="ico">{@html ICONS.folder}</span>{displayPath(d, $cwdHome)}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="prompt-row">
      <span class="p-logo">{@html AI_LOGOS[spec.id]?.svg ?? ''}</span>
      <input
        bind:this={input}
        bind:value={prompt}
        onkeydown={onKey}
        placeholder={isHome ? 'What should we build?' : `What should we build in ${project}?`}
        spellcheck="false"
      />
    </div>

    <div class="opts">
      <button class="agent" title="Switch agent (Tab)" onclick={() => cycleAgent()}>
        {AI_LOGOS[spec.id]?.label ?? spec.id}
        <span class="key ico">{@html ICONS.tab}</span>
      </button>

      <div class="anchor">
        <button class="opt" onclick={() => (menu = menu === 'model' ? null : 'model')}>
          {modelLabel}
          <span class="ico chev">{@html ICONS.chevronDown}</span>
        </button>
        {#if menu === 'model'}
          <div class="menu">
            {#each spec.models as m (m.id)}
              <button
                class="m-item"
                onclick={() => {
                  models = { ...models, [spec.id]: m.id };
                  menu = null;
                }}
              >
                <span class="ico check">{#if m.id === model}{@html ICONS.check}{/if}</span>{m.label}
              </button>
            {/each}
            <form
              class="dir-form"
              onsubmit={(e) => {
                e.preventDefault();
                if (customModel.trim()) models = { ...models, [spec.id]: customModel.trim() };
                customModel = '';
                menu = null;
              }}
            >
              <input bind:value={customModel} placeholder="Custom model id…" spellcheck="false" />
            </form>
          </div>
        {/if}
      </div>

      <div class="anchor">
        <button class="opt" onclick={() => (menu = menu === 'mode' ? null : 'mode')}>
          <span class="ico">{@html mode === 'full' ? ICONS.shieldOff : ICONS.shield}</span>
          {PERMISSION_LABELS[mode]}
        </button>
        {#if menu === 'mode'}
          <div class="menu">
            {#each Object.entries(PERMISSION_LABELS) as [id, label] (id)}
              <button
                class="m-item"
                onclick={() => {
                  mode = id;
                  menu = null;
                }}
              >
                <span class="ico check">{#if id === mode}{@html ICONS.check}{/if}</span>{label}
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <span class="grow"></span>
      <button class="send" class:ready={prompt.trim()} title="Start (Enter)" onclick={submit}>
        <span class="ico">{@html ICONS.arrowUp}</span>
      </button>
    </div>

    {#if !installed.has(spec.id) && $aiProviders.length}
      <div class="hint">{AI_LOGOS[spec.id]?.label} is not in your PATH — the command will fail until it's installed.</div>
    {/if}
  </div>

  {#if menu}
    <button class="backdrop" aria-label="Close menu" onclick={() => (menu = null)}></button>
  {/if}
</div>

<style>
  .mod {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    max-width: 180px;
    overflow: hidden;
    white-space: nowrap;
    color: var(--text-2);
  }

  .mod i {
    width: 8px;
    height: 8px;
    border-radius: 3px;
    flex-shrink: 0;
  }

  .launcher {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    padding-bottom: 12vh;
    background: var(--bg);
    z-index: 5;
  }

  .col {
    width: min(800px, 100%);
    display: flex;
    flex-direction: column;
    gap: 22px;
    position: relative;
    z-index: 2;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 10px;
    font-size: 17px;
    font-weight: 600;
    color: var(--text);
  }

  .brand img {
    width: 40px;
    height: 40px;
  }

  .ctx {
    position: relative;
    display: flex;
    align-items: center;
    gap: 18px;
    padding-left: 2px;
    color: var(--text-2);
    font-size: 13.5px;
  }

  .dir,
  .branch,
  .open-term {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    color: var(--text-2);
  }

  .dir:hover,
  .open-term:hover {
    color: var(--text);
  }

  .branch {
    gap: 6px;
  }

  .ctx .ico {
    width: 15px;
    height: 15px;
  }

  .grow {
    flex: 1;
  }

  .prompt-row {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .p-logo {
    width: 26px;
    height: 26px;
    flex-shrink: 0;
    display: inline-flex;
  }

  .p-logo :global(svg) {
    width: 100%;
    height: 100%;
  }

  .prompt-row input {
    flex: 1;
    min-width: 0;
    background: none;
    border: none;
    outline: none;
    font-size: 30px;
    font-weight: 400;
    letter-spacing: -0.4px;
    color: var(--text);
    caret-color: var(--accent);
  }

  .prompt-row input::placeholder {
    color: #8a8a8a;
  }

  .opts {
    display: flex;
    align-items: center;
    gap: 24px;
    padding-left: 40px;
    font-size: 14px;
  }

  .agent {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: var(--text);
    font-weight: 600;
  }

  .key {
    width: 20px;
    height: 18px;
    padding: 2px;
    border: 1px solid var(--line-3);
    border-radius: 4px;
    color: var(--text-2);
  }

  .anchor {
    position: relative;
  }

  .opt {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: var(--text-2);
  }

  .opt:hover {
    color: var(--text);
  }

  .opt .ico {
    width: 15px;
    height: 15px;
  }

  .opt .chev {
    width: 13px;
    height: 13px;
  }

  .send {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg-3);
    color: var(--text-3);
  }

  .send.ready {
    background: var(--text);
    color: #000;
  }

  .send .ico {
    width: 15px;
    height: 15px;
  }

  .hint {
    padding-left: 40px;
    color: var(--text-3);
    font-size: 12.5px;
  }

  .menu {
    position: absolute;
    top: calc(100% + 8px);
    left: -8px;
    z-index: 10;
    min-width: 220px;
    max-height: 320px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    padding: 5px;
    background: #0c0c0c;
    border: 1px solid var(--line-2);
    border-radius: 10px;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.6);
    font-size: 13px;
  }

  .dir-menu {
    left: 0;
    width: 420px;
  }

  .m-item {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 7px 8px;
    border-radius: 6px;
    color: var(--text);
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .m-item:hover {
    background: var(--bg-active);
  }

  .m-item .ico {
    width: 14px;
    height: 14px;
    color: var(--text-2);
  }

  .dir-form input {
    width: 100%;
    margin-bottom: 4px;
    padding: 7px 8px;
    border-radius: 6px;
    border: 1px solid var(--line-2);
    background: var(--bg);
    outline: none;
    font-size: 12.5px;
  }

  .dir-form input:focus {
    border-color: var(--line-3);
  }

  .backdrop {
    position: absolute;
    inset: 0;
    z-index: 1;
  }
</style>
