import { get, writable } from 'svelte/store';
import { invoke } from '@tauri-apps/api/core';
import { basicSetup } from 'codemirror';
import { Compartment, EditorState, type StateEffect, type Text, type TransactionSpec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { indentUnit, LanguageDescription } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { oneDark } from '@codemirror/theme-one-dark';
import { basename } from './domain/path.ts';
import { loadJson, saveJson } from './persisted.ts';
import { EDITOR_ES } from './domain/i18n.ts';
import { language as uiLanguage, say, sayError } from './i18n.ts';
import { detectEol, detectIndent, imageType, languageName, type Eol } from './domain/files.ts';

export type OpenFile = {
  path: string;
  name: string;
  kind: 'loading' | 'text' | 'image' | 'unsupported';
  /** motivo por el que no se puede mostrar (kind = unsupported) */
  reason: string;
  dirty: boolean;
  /** el archivo cambió o desapareció en disco con cambios sin guardar aquí */
  conflict: '' | 'changed' | 'deleted';
  error: string;
  eol: Eol;
  image: string;
};

type TextFile = { content: string; bom: boolean; version: string };

/** Lo que no necesita la UI: documento, versión en disco y scroll. */
type Buffer = {
  state: EditorState;
  saved: Text;
  version: string;
  bom: boolean;
  saving: boolean;
  scroll?: StateEffect<unknown>;
};

export const openFiles = writable<OpenFile[]>([]);
export const activeFile = writable<string | null>(null);
/** archivos con cambios por los que se está preguntando antes de cerrar */
export const closing = writable<{ paths: string[]; done: () => void } | null>(null);

const buffers = new Map<string, Buffer>();
const POLL_MS = 2000;
let view: EditorView | null = null;
/** archivo cuyo estado está puesto en `view` */
let shown: string | null = null;

const theme = EditorView.theme(
  {
    '&': { height: '100%', fontSize: '13px', backgroundColor: '#000' },
    '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.55' },
    '.cm-gutters': { backgroundColor: '#000', color: '#5c5c5c', border: 'none' },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: '#ffffff0a' },
    '.cm-panels': { backgroundColor: '#0c0c0c', color: 'var(--text)' },
    '&.cm-focused': { outline: 'none' },
  },
  { dark: true }
);

const find = (path: string | null) => get(openFiles).find((f) => f.path === path);

function patch(path: string, next: Partial<OpenFile>): void {
  openFiles.update((list) => list.map((f) => (f.path === path ? { ...f, ...next } : f)));
}

function createState(path: string, content: string, language: Compartment): EditorState {
  return EditorState.create({
    doc: content,
    extensions: [
      keymap.of([{ key: 'Mod-s', run: () => (void saveFile(path), true) }, indentWithTab]),
      basicSetup,
      EditorState.phrases.of(get(uiLanguage) === 'es' ? EDITOR_ES : {}),
      theme,
      oneDark,
      indentUnit.of(detectIndent(content)),
      language.of([]),
      EditorView.updateListener.of((u) => {
        const buf = buffers.get(path);
        if (!buf) return;
        buf.state = u.state;
        if (u.docChanged) markDirty(path);
      }),
    ],
  });
}

function markDirty(path: string): void {
  const buf = buffers.get(path);
  if (!buf) return;
  const dirty = !buf.state.doc.eq(buf.saved);
  if (find(path)?.dirty !== dirty) patch(path, { dirty });
}

/** Aplica una transacción al archivo, esté o no a la vista. */
function apply(path: string, spec: TransactionSpec): void {
  const buf = buffers.get(path);
  if (!buf) return;
  if (view && shown === path) view.dispatch(spec);
  else buf.state = buf.state.update(spec).state;
}

async function loadLanguage(path: string, slot: Compartment): Promise<void> {
  const desc = LanguageDescription.matchFilename(languages, languageName(basename(path)));
  if (!desc) return;
  const support = await desc.load();
  apply(path, { effects: slot.reconfigure(support) });
}

export async function openInEditor(path: string): Promise<void> {
  activeFile.set(path);
  if (find(path)) {
    show();
    return;
  }
  const blank = { reason: '', dirty: false, conflict: '', error: '', eol: '\n', image: '' } as const;
  openFiles.update((list) => [...list, { ...blank, path, name: basename(path), kind: 'loading' }]);
  try {
    const mime = imageType(path);
    if (mime) {
      const bytes = await invoke<ArrayBuffer>('read_image', { path });
      if (find(path)) patch(path, { kind: 'image', image: URL.createObjectURL(new Blob([bytes], { type: mime })) });
      return;
    }
    const file = await invoke<TextFile>('read_file', { path });
    if (!find(path)) return; // se cerró mientras cargaba
    const language = new Compartment();
    const state = createState(path, file.content, language);
    buffers.set(path, { state, saved: state.doc, version: file.version, bom: file.bom, saving: false });
    patch(path, { kind: 'text', eol: detectEol(file.content) });
    show();
    loadLanguage(path, language).catch((e) => console.warn('language failed:', e));
  } catch (e) {
    patch(path, { kind: 'unsupported', reason: sayError(e) });
  }
}

const OPEN_KEY = 'tm.openFiles';
type SavedFiles = { paths: string[]; active: string | null };

/** Reabre los archivos de la última vez y, desde ahí, recuerda los que haya abiertos. */
export function restoreOpenFiles(): void {
  const saved = loadJson<SavedFiles | null>(OPEN_KEY, null);
  const paths = Array.isArray(saved?.paths) ? saved.paths.filter((p) => typeof p === 'string') : [];
  for (const path of paths) void openInEditor(path);
  if (saved?.active && paths.includes(saved.active)) activeFile.set(saved.active);
  openFiles.subscribe(rememberFiles);
  activeFile.subscribe(rememberFiles);
}

let lastFiles = '';

function rememberFiles(): void {
  const saved: SavedFiles = { paths: get(openFiles).map((f) => f.path), active: get(activeFile) };
  const key = JSON.stringify(saved);
  if (key !== lastFiles) saveJson(OPEN_KEY, saved);
  lastFiles = key;
}

/** Cierra la ventana: pregunta por los cambios sin guardar, pero los archivos se reabrirán. */
export function leaveFiles(done: () => void): void {
  const paths = get(openFiles).map((f) => f.path);
  const active = get(activeFile);
  closeFiles(paths, () => {
    saveJson(OPEN_KEY, { paths, active });
    done();
  });
}

/** Pone en la vista el archivo activo, conservando cursor y scroll del anterior. */
function show(): void {
  if (!view) return;
  const path = get(activeFile);
  const next = path ? buffers.get(path) : undefined;
  if (path === shown || !next) {
    if (next) view.focus();
    return;
  }
  const prev = shown ? buffers.get(shown) : undefined;
  if (prev) prev.scroll = view.scrollSnapshot();
  shown = path;
  view.setState(next.state);
  if (next.scroll) view.dispatch({ effects: next.scroll });
  view.focus();
}

export function selectFile(path: string): void {
  activeFile.set(path);
  show();
}

/** Monta el editor en `el`; los archivos abiertos sobreviven a desmontarlo. */
export function mountEditor(el: HTMLElement): () => void {
  view = new EditorView({ parent: el });
  shown = null;
  show();
  const timer = setInterval(() => void checkDisk(), POLL_MS);
  return () => {
    clearInterval(timer);
    view?.destroy();
    view = null;
    shown = null;
  };
}

export async function saveFile(path: string, force = false): Promise<boolean> {
  const buf = buffers.get(path);
  const file = find(path);
  if (!buf || !file || buf.saving) return false;
  if (!file.dirty && !force) return true;
  const doc = buf.state.doc;
  buf.saving = true;
  try {
    buf.version = await invoke<string>('write_file', {
      path,
      content: doc.sliceString(0, doc.length, file.eol),
      bom: buf.bom,
      expected: force ? null : buf.version,
    });
    buf.saved = doc; // lo tecleado mientras guardaba sigue pendiente
    patch(path, { conflict: '', error: '' });
    markDirty(path);
    return true;
  } catch (e) {
    if (String(e) === 'conflict') await flagConflict(path);
    else patch(path, { error: say('Could not save: {error}', { error: sayError(e) }) });
    return false;
  } finally {
    buf.saving = false;
  }
}

async function flagConflict(path: string): Promise<void> {
  const version = await invoke<string | null>('file_version', { path }).catch(() => null);
  patch(path, { conflict: version ? 'changed' : 'deleted' });
}

/** Trae la versión del disco, descartando lo que hubiera aquí. */
export async function reloadFile(path: string): Promise<void> {
  const before = buffers.get(path)?.state.doc;
  try {
    const file = await invoke<TextFile>('read_file', { path });
    const buf = buffers.get(path);
    if (!buf || !before) return;
    // se tecleó algo mientras se leía: no pisarlo
    if (!buf.state.doc.eq(before)) return;
    const { state } = buf;
    const doc = state.toText(file.content);
    const at = Math.min(state.selection.main.head, doc.length);
    buf.saved = doc;
    buf.version = file.version;
    buf.bom = file.bom;
    apply(path, { changes: { from: 0, to: state.doc.length, insert: doc }, selection: { anchor: at } });
    patch(path, { conflict: '', error: '', eol: detectEol(file.content) });
    markDirty(path);
  } catch (e) {
    patch(path, { error: say('Could not reload: {error}', { error: sayError(e) }) });
  }
}

/** Un agente puede estar editando lo mismo: sin cambios aquí se recarga; con cambios, se avisa. */
async function checkDisk(): Promise<void> {
  for (const [path, buf] of [...buffers]) {
    if (buf.saving || find(path)?.conflict) continue;
    const seen = buf.version;
    let version: string | null;
    try {
      version = await invoke<string | null>('file_version', { path });
    } catch {
      continue;
    }
    if (buf.saving || buf.version !== seen || version === seen || !buffers.has(path)) continue;
    if (!version) patch(path, { conflict: 'deleted' });
    else if (find(path)?.dirty) patch(path, { conflict: 'changed' });
    else await reloadFile(path);
  }
}

function drop(path: string): void {
  const list = get(openFiles);
  const idx = list.findIndex((f) => f.path === path);
  if (idx < 0) return;
  if (list[idx].image) URL.revokeObjectURL(list[idx].image);
  buffers.delete(path);
  if (shown === path) shown = null; // si se reabre, hay que volver a ponerlo en la vista
  const rest = list.filter((f) => f.path !== path);
  openFiles.set(rest);
  if (get(activeFile) === path) {
    activeFile.set(rest[Math.min(idx, rest.length - 1)]?.path ?? null);
    show();
  }
}

/** Cierra archivos; si alguno tiene cambios, pregunta antes. */
export function closeFiles(paths: string[], done: () => void = () => {}): void {
  const dirty = paths.filter((p) => find(p)?.dirty);
  const finish = () => {
    paths.forEach(drop);
    done();
  };
  if (!dirty.length) {
    finish();
    return;
  }
  selectFile(dirty[0]);
  closing.set({ paths: dirty, done: finish });
}

export async function answerClosing(answer: 'save' | 'discard' | 'cancel'): Promise<void> {
  const req = get(closing);
  if (!req) return;
  if (answer === 'save') {
    for (const path of req.paths) {
      if (await saveFile(path)) continue;
      closing.set(null); // el aviso del archivo explica por qué no se guardó
      selectFile(path);
      return;
    }
  }
  if (get(closing) !== req) return;
  closing.set(null);
  if (answer !== 'cancel') req.done();
  else view?.focus();
}
