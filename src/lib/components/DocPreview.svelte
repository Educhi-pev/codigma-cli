<script>
  // Vista de un documento (.md o .svg) tal como queda. El HTML del archivo se limpia
  // siempre: desde esta ventana se puede escribir en disco y ejecutar comandos.
  import { onDestroy } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { marked } from 'marked';
  import DOMPurify from 'dompurify';
  import { docKind, resolveDocPath, slugify } from '../domain/docs.ts';
  import { imageType } from '../domain/files.ts';
  import { openInEditor } from '../editor.ts';
  import { say, sayError, tr } from '../i18n.ts';

  let { path, text } = $props();

  let scroller;
  let page;
  let lastPath = '';
  let urls = [];
  let run = 0;

  onDestroy(() => {
    run += 1;
    urls.forEach((u) => URL.revokeObjectURL(u));
  });

  function blobUrl(data, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    urls.push(url);
    return url;
  }

  async function loadImage(img, file, id) {
    try {
      const svg = docKind(file) === 'svg';
      const data = svg ? (await invoke('read_file', { path: file })).content : await invoke('read_image', { path: file });
      if (id === run) img.src = blobUrl(data, svg ? 'image/svg+xml' : (imageType(file) ?? ''));
    } catch (e) {
      if (id !== run) return;
      const note = document.createElement('span');
      note.className = 'missing';
      note.textContent = say('Could not load the image: {name}', { name: img.alt || file });
      note.title = `${file}\n${sayError(e)}`;
      img.replaceWith(note);
    }
  }

  function renderMarkdown(source, docPath, id) {
    const body = DOMPurify.sanitize(marked.parse(source, { gfm: true, async: false }), {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'audio', 'video', 'source'],
      FORBID_ATTR: ['style', 'class', 'srcset', 'background'],
      RETURN_DOM_FRAGMENT: true,
    });

    const seen = new Map();
    for (const h of body.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
      const slug = slugify(h.textContent);
      const n = seen.get(slug) ?? 0;
      seen.set(slug, n + 1);
      h.dataset.anchor = n ? `${slug}-${n}` : slug;
    }
    for (const input of body.querySelectorAll('input')) {
      if (input.type === 'checkbox') input.disabled = true;
      else input.remove();
    }
    const local = [];
    for (const img of body.querySelectorAll('img')) {
      const file = resolveDocPath(docPath, img.getAttribute('src') ?? '');
      if (!file) continue;
      img.removeAttribute('src');
      local.push([img, file]);
    }
    page.replaceChildren(body);
    local.forEach(([img, file]) => void loadImage(img, file, id));
  }

  function renderSvg(source) {
    // dentro de <img> un SVG no puede ejecutar scripts
    const img = document.createElement('img');
    img.alt = '';
    img.src = blobUrl(source, 'image/svg+xml');
    page.replaceChildren(img);
  }

  $effect(() => {
    const id = ++run;
    const old = urls;
    urls = [];
    if (docKind(path) === 'svg') renderSvg(text);
    else renderMarkdown(text, path, id);
    old.forEach((u) => URL.revokeObjectURL(u));
    if (path !== lastPath) {
      scroller.scrollTop = 0;
      scroller.focus(); // si no, se seguiría escribiendo en la terminal o el editor oculto
    }
    lastPath = path;
  });

  /** Los enlaces nunca navegan esta ventana: ancla, archivo del proyecto o navegador. */
  function onClick(e) {
    const link = e.target.closest?.('a');
    if (!link) return;
    e.preventDefault();
    const href = link.getAttribute('href') ?? '';
    if (href.startsWith('#')) {
      let name = href.slice(1);
      try {
        name = decodeURIComponent(name);
      } catch {
        /* ancla mal codificada */
      }
      [...page.querySelectorAll('[data-anchor]')].find((h) => h.dataset.anchor === name.toLowerCase())?.scrollIntoView();
      return;
    }
    if (/^https?:/i.test(href)) {
      window.open(href, '_blank', 'noopener');
      return;
    }
    const file = resolveDocPath(path, href);
    if (file) void openInEditor(file);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div
  class="scroller"
  class:svg={docKind(path) === 'svg'}
  role="document"
  aria-label={$tr('Document preview')}
  tabindex="0"
  bind:this={scroller}
  onclick={onClick}
  onauxclick={onClick}
>
  <div class="page" bind:this={page}></div>
</div>

<style>
  .scroller {
    position: absolute;
    inset: 0 3px 0 0;
    overflow: auto;
    padding: 20px 24px 40px;
    outline: none;
    user-select: text;
  }

  .page {
    max-width: 820px;
    margin: 0 auto;
    font-size: 14px;
    line-height: 1.65;
    overflow-wrap: break-word;
  }

  .svg {
    display: grid;
    place-items: center;
    padding: 20px;
    /* damero: deja ver las zonas transparentes y los trazos negros */
    background: repeating-conic-gradient(#8a8a8a 0 25%, #a3a3a3 0 50%) 0 0 / 20px 20px;
  }

  .svg .page {
    width: 100%;
    text-align: center;
  }

  .page :global(img) {
    max-width: 100%;
    height: auto;
    vertical-align: middle;
  }

  .page :global(:is(p, ul, ol, pre, table, blockquote, details)) {
    margin: 0 0 14px;
  }

  .page :global(:is(h1, h2, h3, h4, h5, h6)) {
    margin: 26px 0 12px;
    line-height: 1.3;
    font-weight: 600;
  }

  .page :global(> :first-child) {
    margin-top: 0;
  }

  .page :global(h1) {
    font-size: 25px;
  }

  .page :global(h2) {
    font-size: 19px;
  }

  .page :global(:is(h1, h2)) {
    padding-bottom: 7px;
    border-bottom: 1px solid var(--line-2);
  }

  .page :global(h3) {
    font-size: 16px;
  }

  .page :global(:is(ul, ol)) {
    padding-left: 24px;
  }

  .page :global(li > :is(ul, ol)) {
    margin-bottom: 0;
  }

  .page :global(li:has(> input)) {
    list-style: none;
  }

  .page :global(li > input) {
    margin: 0 7px 0 -20px;
    vertical-align: middle;
  }

  .page :global(a) {
    color: var(--accent);
    text-decoration: none;
  }

  .page :global(a:hover) {
    text-decoration: underline;
  }

  .page :global(code) {
    padding: 2px 5px;
    border-radius: 5px;
    background: var(--bg-3);
    font-family: var(--font-mono);
    font-size: 12.5px;
  }

  .page :global(pre) {
    padding: 12px 14px;
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg-1);
    line-height: 1.5;
  }

  .page :global(pre code) {
    padding: 0;
    background: none;
  }

  .page :global(blockquote) {
    padding-left: 14px;
    border-left: 3px solid var(--line-3);
    color: var(--text-2);
  }

  .page :global(table) {
    display: block;
    width: max-content;
    max-width: 100%;
    overflow-x: auto;
    border-collapse: collapse;
  }

  .page :global(:is(th, td)) {
    padding: 6px 12px;
    border: 1px solid var(--line-2);
  }

  .page :global(th) {
    background: var(--bg-2);
    font-weight: 600;
  }

  .page :global(hr) {
    margin: 22px 0;
    border: none;
    border-top: 1px solid var(--line-2);
  }

  .page :global(.missing) {
    padding: 3px 8px;
    border: 1px dashed var(--line-3);
    border-radius: 6px;
    color: var(--text-2);
    font-size: 12.5px;
  }
</style>
