// Pegado y arrastre en la terminal: texto, capturas y archivos.
import type { Terminal } from '@xterm/xterm';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { get } from 'svelte/store';
import { aiBySession, sections } from './stores.js';
import { shellFamily } from './domain/agents.ts';
import { formatPaths, pickPaste } from './domain/paste.ts';

const IS_MAC = /Mac/i.test(navigator.platform);

function insertPaths(term: Terminal, sessionId: string, paths: string[]): void {
  const sec = get(sections).find((s) => s.sessions.some((x) => x.id === sessionId));
  const inAgent = Boolean(get(aiBySession)[sessionId]);
  term.paste(formatPaths(paths, shellFamily(sec?.shellId ?? ''), inAgent));
  term.focus();
}

function insertText(term: Terminal, text: string): void {
  // Sin bracketed paste, un texto multilínea se ejecutaría línea a línea: se deja
  // que el shell lea el portapapeles con su propio Ctrl+V (PSReadLine).
  if (!IS_MAC && /[\r\n]/.test(text) && !term.modes.bracketedPasteMode) term.input('\x16');
  else term.paste(text);
}

async function saveImage(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return invoke<string>('save_pasted_image', bytes, { headers: { 'x-image-type': file.type } });
}

export type Pasted =
  | { kind: 'paths'; paths: string[]; images: File[] }
  | { kind: 'text'; text: string }
  | { kind: 'none' };

/** Contenido pegado: texto, o rutas en disco (las capturas se guardan primero). */
export async function readPaste(data: DataTransfer): Promise<Pasted> {
  // DataTransfer se vacía al terminar el evento: leer todo antes del primer await
  const text = data.getData('text/plain');
  const hasFiles = data.types.includes('Files');
  const images = Array.from(data.files).filter((f) => f.type.startsWith('image/'));

  const paths = hasFiles ? await invoke<string[]>('clipboard_files').catch(() => []) : [];
  switch (pickPaste(paths ?? [], text, images.length)) {
    case 'files':
      return { kind: 'paths', paths, images };
    case 'text':
      return { kind: 'text', text };
    case 'image':
      return { kind: 'paths', paths: await Promise.all(images.map(saveImage)), images };
    default:
      return { kind: 'none' };
  }
}

async function handlePaste(term: Terminal, sessionId: string, data: DataTransfer): Promise<void> {
  const pasted = await readPaste(data);
  if (pasted.kind === 'paths') insertPaths(term, sessionId, pasted.paths);
  else if (pasted.kind === 'text') insertText(term, pasted.text);
}

export function enablePaste(term: Terminal, sessionId: string, host: HTMLElement): void {
  host.dataset.session = sessionId;

  // xterm convierte Ctrl+V en ^V y anula el evento `paste`; se le cede al navegador.
  // En macOS se pega con Cmd+V, y Ctrl+V debe seguir llegando al programa.
  term.attachCustomKeyEventHandler(
    (e) => IS_MAC || !(e.ctrlKey && !e.altKey && !e.metaKey && e.code === 'KeyV')
  );

  host.addEventListener(
    'paste',
    (e) => {
      if (!e.clipboardData) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      handlePaste(term, sessionId, e.clipboardData).catch((err) => {
        console.error('No se pudo pegar', err);
      });
    },
    true
  );
}

type DropPayload = { paths: string[]; position: { x: number; y: number } };

/** Arrastrar archivos desde el Explorador: inserta sus rutas en el panel bajo el cursor. */
export function wireFileDrop(termOf: (sessionId: string) => Terminal | undefined): void {
  listen<DropPayload>('tauri://drag-drop', ({ payload }) => {
    if (!payload.paths?.length) return;
    const k = window.devicePixelRatio || 1; // la posición llega en píxeles físicos
    const host = document
      .elementFromPoint(payload.position.x / k, payload.position.y / k)
      ?.closest<HTMLElement>('.tm-host');
    const id = host?.dataset.session;
    const term = id ? termOf(id) : undefined;
    if (id && term) insertPaths(term, id, payload.paths);
  }).catch(() => {});
}
