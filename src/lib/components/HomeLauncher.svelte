<script>
  import { onDestroy } from 'svelte';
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
    newTerminal,
    launchAgent,
  } from '../stores.js';
  import { AI_LOGOS } from '../ai-logos.js';
  import { ICONS } from '../icons.ts';
  import logo from '../../assets/logo.png';
  import { AGENT_SPECS, PERMISSION_LABELS } from '../domain/agents.ts';
  import { basename, displayPath } from '../domain/path.ts';
  import { readPaste } from '../paste.ts';
  import { tr } from '../i18n.ts';

  const saved = JSON.parse(localStorage.getItem('tm.launcher') ?? '{}');

  let prompt = $state('');
  let agentId = $state(saved.agentId ?? 'claude');
  let models = $state(saved.models ?? {});
  let mode = $state(saved.mode ?? 'ask');
  let menu = $state(null); // 'dir' | 'model' | 'mode' | null
  let customModel = $state('');
  let dirInput = $state('');
  let git = $state(null);
  let input = $state();
  let rowWidth = $state(0);
  /** adjuntos pegados: { path, name, preview } */
  let files = $state([]);
  let saving = $state(0);
  let pasteError = $state('');
  const long = $derived(prompt.length > 60 || prompt.includes('\n'));
  const ready = $derived(!saving && Boolean(prompt.trim() || files.length));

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

  // la caja crece con el texto, y al estrecharse el panel el texto ocupa más líneas
  $effect(() => {
    void prompt;
    void rowWidth;
    void long;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  });

  function submit() {
    if (saving) return; // la captura aún se está guardando
    launchAgent({ agentId: spec.id, prompt, attachments: files.map((f) => f.path), model, mode, cwd: dir });
    prompt = '';
    clearFiles();
  }

  function clearFiles() {
    files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
    files = [];
  }
  onDestroy(clearFiles);

  function removeFile(file) {
    if (file.preview) URL.revokeObjectURL(file.preview);
    files = files.filter((f) => f.path !== file.path);
    input?.focus();
  }

  async function onPaste(e) {
    // el texto normal lo pega el navegador; aquí solo capturas y archivos
    if (!e.clipboardData?.types.includes('Files')) return;
    e.preventDefault();
    pasteError = '';
    saving += 1;
    try {
      const pasted = await readPaste(e.clipboardData);
      if (pasted.kind === 'text') {
        input.setRangeText(pasted.text, input.selectionStart, input.selectionEnd, 'end');
        prompt = input.value;
      } else if (pasted.kind === 'paths') {
        const added = pasted.paths
          .filter((path) => !files.some((f) => f.path === path))
          .map((path) => {
            const name = basename(path);
            // un archivo copiado conserva su nombre; una captura es la única imagen pegada
            const image = pasted.images.find((i) => i.name === name) ?? (pasted.paths.length === 1 ? pasted.images[0] : null);
            return { path, name, preview: image ? URL.createObjectURL(image) : '' };
          });
        files = [...files, ...added];
      }
    } catch (err) {
      pasteError = $tr('Could not paste: {error}', { error: err });
    } finally {
      saving -= 1;
    }
  }

  function onKey(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      cycleAgent(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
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
      <button class="dir" title={dir} onclick={() => (menu = menu === 'dir' ? null : 'dir')}>
        <span class="ico">{@html ICONS.folder}</span>
        <span class="cut">{displayPath(dir, $cwdHome) || '~'}</span>
      </button>
      {#if git?.repo}
        <span class="branch"><span class="ico">{@html ICONS.branch}</span><span class="cut">{git.branch}</span></span>
      {/if}
      {#if mod}
        <span class="mod" title={$tr('Opens in this module')}><i style:background={mod.color}></i>{mod.name}</span>
      {/if}
      <span class="grow"></span>
      <button class="open-term" onclick={() => newTerminal({ cwd: dir })}>
        <span class="ico">{@html ICONS.terminal}</span>
        {$tr('Open terminal')}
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
            <input bind:value={dirInput} placeholder={$tr('Paste a folder path…')} spellcheck="false" />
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

    <div class="prompt-row" class:long bind:clientWidth={rowWidth}>
      <span class="p-logo">{@html AI_LOGOS[spec.id]?.svg ?? ''}</span>
      <textarea
        rows="1"
        bind:this={input}
        bind:value={prompt}
        onkeydown={onKey}
        onpaste={onPaste}
        placeholder={isHome ? $tr('What should we build?') : $tr('What should we build in {project}?', { project })}
        spellcheck="false"
      ></textarea>
    </div>

    {#if files.length}
      <div class="files">
        {#each files as f (f.path)}
          <div class="file" title={f.path}>
            {#if f.preview}
              <img src={f.preview} alt="" />
            {:else}
              <span class="ico">{@html ICONS.files}</span>
            {/if}
            <span class="f-name">{f.name}</span>
            <button aria-label={$tr('Remove')} title={$tr('Remove')} onclick={() => removeFile(f)}>
              <span class="ico">{@html ICONS.x}</span>
            </button>
          </div>
        {/each}
      </div>
    {/if}
    {#if pasteError}
      <div class="hint err">{pasteError}</div>
    {/if}

    <div class="opts">
      <button class="agent" title={$tr('Switch agent (Tab)')} onclick={() => cycleAgent()}>
        {AI_LOGOS[spec.id]?.label ?? spec.id}
        <span class="key ico">{@html ICONS.tab}</span>
      </button>

      <div class="anchor">
        <button class="opt" onclick={() => (menu = menu === 'model' ? null : 'model')}>
          {$tr(modelLabel)}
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
                <span class="ico check">{#if m.id === model}{@html ICONS.check}{/if}</span>{$tr(m.label)}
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
              <input bind:value={customModel} placeholder={$tr('Custom model id…')} spellcheck="false" />
            </form>
          </div>
        {/if}
      </div>

      <div class="anchor">
        <button class="opt" onclick={() => (menu = menu === 'mode' ? null : 'mode')}>
          <span class="ico">{@html mode === 'full' ? ICONS.shieldOff : ICONS.shield}</span>
          {$tr(PERMISSION_LABELS[mode])}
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
                <span class="ico check">{#if id === mode}{@html ICONS.check}{/if}</span>{$tr(label)}
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <span class="grow"></span>
      <button class="send" class:ready title={$tr('Start (Enter) · New line (Shift+Enter)')} onclick={submit}>
        <span class="ico">{@html ICONS.arrowUp}</span>
      </button>
    </div>

    {#if !installed.has(spec.id) && $aiProviders.length}
      <div class="hint">{$tr("{name} is not in your PATH — the command will fail until it's installed.", { name: AI_LOGOS[spec.id]?.label })}</div>
    {/if}
  </div>

  {#if menu}
    <button class="backdrop" aria-label={$tr('Close menu')} onclick={() => (menu = null)}></button>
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
    container: launcher / inline-size;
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
    min-width: 0;
    white-space: nowrap;
    color: var(--text-2);
  }

  .open-term {
    flex-shrink: 0;
  }

  .cut {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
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
    align-items: flex-start;
    gap: 14px;
  }

  .p-logo {
    width: 26px;
    height: 26px;
    margin-top: 6px;
    flex-shrink: 0;
    display: inline-flex;
  }

  .long .p-logo {
    margin-top: 0;
  }

  .p-logo :global(svg) {
    width: 100%;
    height: 100%;
  }

  .prompt-row textarea {
    flex: 1;
    min-width: 0;
    max-height: 40vh;
    resize: none;
    overflow-y: auto;
    line-height: 1.3;
    background: none;
    border: none;
    outline: none;
    font-size: 30px;
    font-weight: 400;
    letter-spacing: -0.4px;
    color: var(--text);
    caret-color: var(--accent);
  }

  .prompt-row.long textarea {
    font-size: 18px;
    letter-spacing: 0;
    line-height: 1.45;
  }

  .prompt-row textarea::placeholder {
    color: #8a8a8a;
  }

  .files {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-left: 40px;
  }

  .file {
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: 240px;
    padding: 5px 7px;
    border: 1px solid var(--line-2);
    border-radius: 8px;
    background: var(--bg-2);
    color: var(--text-2);
    font-size: 12.5px;
  }

  .file img {
    width: 34px;
    height: 34px;
    object-fit: cover;
    border-radius: 5px;
    flex-shrink: 0;
  }

  .f-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file button:hover {
    color: var(--text);
  }

  .file button .ico {
    width: 12px;
    height: 12px;
  }

  .hint.err {
    color: var(--danger);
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
    white-space: nowrap;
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
    white-space: nowrap;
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
    flex-shrink: 0;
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
    width: min(420px, 100%);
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

  /* con el editor y el explorador abiertos queda poco ancho: las filas se reparten en varias líneas */
  @container launcher (max-width: 560px) {
    .col {
      gap: 18px;
    }

    .ctx {
      flex-wrap: wrap;
      gap: 10px 16px;
    }

    .dir,
    .branch {
      max-width: 100%;
    }

    .ctx .grow {
      display: none;
    }

    .prompt-row textarea {
      font-size: 20px;
    }

    .p-logo {
      width: 22px;
      height: 22px;
      margin-top: 2px;
    }

    .opts {
      flex-wrap: wrap;
      gap: 12px 16px;
    }

    .opts,
    .files,
    .hint {
      padding-left: 0;
    }
  }
</style>
