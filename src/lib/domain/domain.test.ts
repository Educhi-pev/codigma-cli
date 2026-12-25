import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import { basename, displayPath, parentDir, parseOsc7Path, pathTrail, resolveCdPath } from './path.ts';
import { docKind, resolveDocPath, slugify } from './docs.ts';
import { detectEol, detectIndent, imageType, languageName } from './files.ts';
import { formatReset, formatTokens, percentLeft } from './usage.ts';
import { cleanAgentTitle, derivePromptTitle, formatElapsed } from './agentTitle.ts';
import {
  leaf,
  leafIds,
  insertBeside,
  removeLeaf,
  moveLeaf,
  resizeAt,
  computeLayout,
  dropZone,
  neighbor,
  type LayoutNode,
} from './layout.ts';
import { AGENT_SPECS, PERMISSION_LABELS, buildCommand, quoteArg, shellFamily, titleFromPrompt } from './agents.ts';
import { extendSpan, isRealWork } from './activity.ts';
import { cleanName, MODULE_COLORS, nextColor, stripInputEscapes, type WorkModule } from './modules.ts';
import { formatPaths, pickPaste } from './paste.ts';
import {
  ACTIONS,
  activeBindings,
  assign,
  formatCombo,
  matchShortcut,
  presetBindings,
  recordCombo,
  type PresetId,
} from './shortcuts.ts';
import { backendError, detectLang, EDITOR_ES, ES, translate } from './i18n.ts';
import { parseWorkspace, relabel, restoreLayout, resumeCommand, type SavedPane, type SavedSpace } from './workspace.ts';

describe('path domain helpers', () => {
  it('extracts basename for Windows and Unix paths', () => {
    assert.equal(basename('C:\\Users\\dev\\Dev\\mi-proyecto\\'), 'mi-proyecto');
    assert.equal(basename('/Users/midu/Dev/mi-proyecto'), 'mi-proyecto');
    assert.equal(basename(''), '');
  });

  it('formats home directory prefix as tilde like the video header', () => {
    assert.equal(
      displayPath('C:\\Users\\dev\\Dev\\mi-proyecto', 'C:\\Users\\dev'),
      '~/Dev/mi-proyecto'
    );
    assert.equal(displayPath('/Users/alex/Dev/mi-proyecto', '/Users/alex'), '~/Dev/mi-proyecto');
    assert.equal(displayPath('C:\\Users\\dev', 'C:\\Users\\dev'), '~');
  });

  it('resolves cd commands across relative, parent, home, and absolute paths', () => {
    const home = 'C:\\Users\\dev';
    assert.equal(resolveCdPath('C:\\Users\\dev', 'cd Dev/mi-proyecto', home), 'C:\\Users\\dev\\Dev\\mi-proyecto');
    assert.equal(resolveCdPath('C:\\Users\\dev\\Dev', 'cd ..', home), 'C:\\Users\\dev');
    assert.equal(resolveCdPath('D:\\work', 'cd ~/Dev', home), 'C:\\Users\\dev\\Dev');
    assert.equal(resolveCdPath('/Users/alex', 'cd /tmp/app', '/Users/alex'), '/tmp/app');
    assert.equal(resolveCdPath('C:\\Users\\dev', 'cd', home), null);
    assert.equal(resolveCdPath('C:\\Users\\dev', 'ls -la', home), null);
  });

  it('parses OSC 7 file URIs for Unix and Windows', () => {
    assert.equal(
      parseOsc7Path('\x1b]7;file://MacBook.local/Users/alex/Dev/mi-proyecto\x07'),
      '/Users/alex/Dev/mi-proyecto'
    );
    assert.equal(
      parseOsc7Path('prompt\x1b]7;file:///C:/Users/dev/My%20Projects\x1b\\$ '),
      'C:\\Users\\dev\\My Projects'
    );
    assert.equal(parseOsc7Path('plain terminal output'), null);
  });
});

describe('agent title and elapsed time helpers', () => {
  it('derives readable short titles from agent prompts', () => {
    assert.equal(
      derivePromptTitle('Haz commit y push de todos los cambios', 'Antigravity'),
      'Haz commit y push de todos los...'
    );
    assert.equal(derivePromptTitle('git status', '1'), '1');
    assert.equal(derivePromptTitle('fix sidebar layout', '1'), 'Fix sidebar layout');
  });

  it('formats elapsed durations into s, m, h', () => {
    assert.equal(formatElapsed(1000, 11_000), '10s');
    assert.equal(formatElapsed(0, 125_000), '2m');
    assert.equal(formatElapsed(0, 7_200_000), '2h');
  });
});

describe('pane layout tree', () => {
  it('splits right and down, building nested splits', () => {
    let t: LayoutNode = leaf('a');
    t = insertBeside(t, 'a', 'b', 'right');
    assert.deepEqual(leafIds(t), ['a', 'b']);
    assert.equal(t.type === 'split' && t.dir, 'row');
    t = insertBeside(t, 'b', 'c', 'bottom');
    assert.deepEqual(leafIds(t), ['a', 'b', 'c']);
    const { panes } = computeLayout(t);
    const c = panes.find((p) => p.id === 'c')!.rect;
    assert.deepEqual(c, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
  });

  it('adds into an existing split with the same direction', () => {
    let t: LayoutNode = insertBeside(leaf('a'), 'a', 'b', 'right');
    t = insertBeside(t, 'b', 'c', 'right');
    assert.equal(t.type, 'split');
    if (t.type === 'split') {
      assert.equal(t.children.length, 3);
      assert.deepEqual(t.weights, [0.5, 0.25, 0.25]);
    }
  });

  it('removes leaves and collapses single-child splits', () => {
    let t: LayoutNode | null = insertBeside(insertBeside(leaf('a'), 'a', 'b', 'right'), 'b', 'c', 'bottom');
    t = removeLeaf(t, 'c');
    assert.deepEqual(leafIds(t), ['a', 'b']);
    t = removeLeaf(t, 'a');
    assert.deepEqual(t, leaf('b'));
    assert.equal(removeLeaf(t, 'b'), null);
  });

  it('moves a pane to another edge or swaps on center', () => {
    const t = insertBeside(leaf('a'), 'a', 'b', 'right');
    const stacked = moveLeaf(t, 'b', 'a', 'top');
    assert.equal(stacked.type === 'split' && stacked.dir, 'col');
    assert.deepEqual(leafIds(stacked), ['b', 'a']);
    assert.deepEqual(leafIds(moveLeaf(t, 'a', 'b', 'center')), ['b', 'a']);
  });

  it('resizes adjacent children with a minimum fraction', () => {
    const t = insertBeside(leaf('a'), 'a', 'b', 'right');
    const r = resizeAt(t, [], 0, 0.2);
    assert.ok(r.type === 'split' && Math.abs(r.weights[0] - 0.7) < 1e-9);
    const clamped = resizeAt(t, [], 0, 0.9);
    assert.ok(clamped.type === 'split' && Math.abs(clamped.weights[1] - 0.12) < 1e-9);
  });

  it('exposes one divider per adjacent pair', () => {
    const t = insertBeside(insertBeside(leaf('a'), 'a', 'b', 'right'), 'b', 'c', 'bottom');
    const { dividers } = computeLayout(t);
    assert.equal(dividers.length, 2);
  });

  it('picks the drop zone from the closest edge', () => {
    assert.equal(dropZone(0.05, 0.5), 'left');
    assert.equal(dropZone(0.5, 0.95), 'bottom');
    assert.equal(dropZone(0.5, 0.5), 'center');
  });
});

describe('agent launch commands', () => {
  it('quotes prompts per shell family', () => {
    assert.equal(quoteArg('powershell', "it's ok"), "'it''s ok'");
    assert.equal(quoteArg('posix', "it's ok"), String.raw`'it'\''s ok'`);
    assert.equal(quoteArg('cmd', 'say "hi"'), `"say 'hi'"`);
    assert.equal(quoteArg('fish', "it's"), String.raw`'it\'s'`);
    assert.equal(quoteArg('posix', 'opus'), 'opus');
    // saltos de línea: siempre un comando de una sola línea
    assert.equal(quoteArg('powershell', "a\n\nit's"), "('a','','it''s' -join [char]10)");
    assert.equal(quoteArg('posix', 'a b\r\nc'), String.raw`"$(printf '%s\n' 'a b' 'c')"`);
    assert.equal(quoteArg('fish', 'a\nb'), String.raw`'a'\n'b'`);
    assert.equal(quoteArg('cmd', 'a\n\nb'), '"a b"');
    assert.equal(parentDir('C:\\Users\\x'), 'C:\\Users');
    assert.equal(parentDir('C:\\Users'), 'C:\\');
    assert.equal(parentDir('C:\\'), 'C:\\');
    assert.equal(parentDir('/home'), '/');
    assert.equal(parentDir('/'), '/');
  });

  it('builds claude/codex/gemini argv with model and permissions', () => {
    const [claude, codex, gemini] = AGENT_SPECS;
    assert.equal(
      buildCommand(claude.argv('fix the bug', 'opus', 'full'), shellFamily('powershell')),
      "claude --model opus --dangerously-skip-permissions 'fix the bug'"
    );
    assert.equal(buildCommand(codex.argv('', 'default', 'auto'), 'posix'), 'codex --full-auto');
    assert.equal(
      buildCommand(gemini.argv('hola mundo', 'default', 'ask'), 'posix'),
      "gemini -i 'hola mundo'"
    );
  });

  it('derives title-case session titles from prompts', () => {
    assert.equal(titleFromPrompt('Haz commit y push de todos los cambios'), 'Haz Commit Push Cambios');
    assert.equal(titleFromPrompt('fix sidebar layout'), 'Fix Sidebar Layout');
  });
});

describe('paste', () => {
  it('formats paths for agents and shells', () => {
    const plain = 'C:\\Users\\a\\captura-1.png';
    const spaced = 'C:\\Mis fotos\\a.png';
    assert.equal(formatPaths([plain, spaced], 'powershell', true), `${plain} "${spaced}"`);
    assert.equal(formatPaths([plain], 'powershell', false), `${plain} `);
    assert.equal(formatPaths([spaced], 'powershell', false), `'${spaced}' `);
    assert.equal(formatPaths([spaced], 'cmd', false), `"${spaced}" `);
    assert.equal(formatPaths([plain], 'posix', false), `'${plain}' `);
  });

  it('prefers real files, then text, then screenshots', () => {
    assert.equal(pickPaste(['a'], 'a', 1), 'files');
    assert.equal(pickPaste([], 'celda', 1), 'text');
    assert.equal(pickPaste([], '', 1), 'image');
    assert.equal(pickPaste([], '', 0), 'none');
  });
});

describe('work modules', () => {
  const mod = (color: string): WorkModule => ({ id: color, name: 'x', color, cwd: '', collapsed: false });

  it('picks the first free color and rotates when all are taken', () => {
    assert.equal(nextColor([]), MODULE_COLORS[0]);
    assert.equal(nextColor([mod(MODULE_COLORS[0]), mod(MODULE_COLORS[2])]), MODULE_COLORS[1]);
    assert.equal(nextColor(MODULE_COLORS.map(mod)), MODULE_COLORS[0]);
  });

  it('keeps the previous name when the new one is blank', () => {
    assert.equal(cleanName('  Tienda   web ', 'old'), 'Tienda web');
    assert.equal(cleanName('   ', 'old'), 'old');
  });

  it('drops arrow keys, focus reports and paste markers from typed text', () => {
    assert.equal(stripInputEscapes('\x1b[A\x1b[Inpm\x1bOC run\x1b[200~ dev\x1b[201~'), 'npm run dev');
    assert.equal(stripInputEscapes('a[1]\r'), 'a[1]\r');
  });
});

describe('agent activity', () => {
  const feed = (times: number[]) =>
    times.reduce<ReturnType<typeof extendSpan> | undefined>((s, t) => extendSpan(s, t, 2500), undefined);

  it('counts continuous output as work', () => {
    assert.equal(isRealWork(feed([0, 1000, 2000, 3000, 4000, 5000])), true);
  });

  it('ignores short redraws and restarts after silence', () => {
    assert.equal(isRealWork(undefined), false);
    assert.equal(isRealWork(feed([0, 300])), false);
    assert.equal(isRealWork(feed([0, 1000, 60000, 60200])), false);
  });
});

describe('agent titles', () => {
  it('ignores mouse reports, which used to become titles like "5m 35 35"', () => {
    assert.equal(stripInputEscapes('\x1b[<35;5;5m\x1b[<35;35;12Mhola'), 'hola');
  });

  it('keeps the task and drops spinners and generic names', () => {
    assert.equal(cleanAgentTitle('✳ Arreglar el carrito'), 'Arreglar el carrito');
    assert.equal(cleanAgentTitle('⠐ Claude Code'), '');
    assert.equal(cleanAgentTitle('OC | Migrar base'), 'Migrar base');
    assert.equal(cleanAgentTitle('C:\\Windows\\System32\\cmd.exe'), '');
    assert.equal(cleanAgentTitle('terminal-x', ['terminal-x']), '');
  });
});

describe('token usage', () => {
  it('formats counts', () => {
    assert.deepEqual([0, 950, 12_345, 999_900, 4_200_000].map(formatTokens), ['0', '950', '12.3K', '1M', '4.2M']);
  });

  it('reports what is left and treats an expired window as full', () => {
    const l = { label: '5h', used: 23.4, resetsAt: 1000 };
    assert.equal(percentLeft(l, 500_000), 77);
    assert.equal(percentLeft(l, 1_000_000), 100);
    assert.equal(formatReset(1000, 1_000_000, (t, v) => translate('en', t, v)), 'reset');
    assert.equal(formatReset(9000, 0, (t, v) => translate('en', t, v)), 'resets in 2h 30m');
  });
});

describe('files panel and editor', () => {
  it('builds the folder trail from the root', () => {
    assert.deepEqual(pathTrail('C:\\Users\\x'), [
      { label: 'C:', path: 'C:\\' },
      { label: 'Users', path: 'C:\\Users' },
      { label: 'x', path: 'C:\\Users\\x' },
    ]);
    assert.deepEqual(pathTrail('/home/x').map((c) => c.path), ['/', '/home', '/home/x']);
    assert.deepEqual(pathTrail('\\\\pc\\docs\\a').map((c) => c.path), ['\\\\pc\\docs', '\\\\pc\\docs\\a']);
    assert.equal(pathTrail('C:\\').length, 1);
  });

  it('keeps line endings and indentation', () => {
    assert.equal(detectEol('a\r\nb\r\nc\n'), '\r\n');
    assert.equal(detectEol('a\nb'), '\n');
    assert.equal(detectEol(''), '\n');
    assert.equal(detectIndent('a\n\tb'), '\t');
    assert.equal(detectIndent('a:\n    b'), '    ');
    assert.equal(detectIndent('a {\n  b'), '  ');
  });

  it('recognizes .env files and images', () => {
    for (const n of ['.env', '.env.local', 'prod.env']) assert.equal(languageName(n), 'x.properties');
    assert.equal(languageName('main.ts'), 'main.ts');
    assert.equal(imageType('C:\\a\\Foto.PNG'), 'image/png');
    assert.equal(imageType('.env'), null);
  });

  it('resolves links and images of a document', () => {
    assert.equal(docKind('C:\\a\\README.MD'), 'markdown');
    assert.equal(docKind('logo.svg'), 'svg');
    assert.equal(docKind('main.ts'), null);
    const doc = 'C:\\p\\docs\\a.md';
    assert.equal(resolveDocPath(doc, '../img/mi%20foto.png?raw=1#x'), 'C:\\p\\img\\mi foto.png');
    assert.equal(resolveDocPath('/p/a.md', './b.png'), '/p/b.png');
    // nunca sale a otro equipo de la red
    assert.equal(resolveDocPath(doc, '//host/x.png'), 'C:\\p\\docs\\host\\x.png');
    for (const u of ['https://a.b/c.png', '#titulo', 'data:image/png;base64,x', '']) assert.equal(resolveDocPath(doc, u), null);
    assert.equal(slugify('Cómo usar: v2'), 'cómo-usar-v2');
  });
});

/** Pulsación; `mods` usa c, a, s y m (cmd). */
const press = (key: string, code: string, mods = '') => ({
  key,
  code,
  ctrlKey: mods.includes('c'),
  altKey: mods.includes('a'),
  shiftKey: mods.includes('s'),
  metaKey: mods.includes('m'),
});

describe('shortcuts', () => {
  const ghosttyMac = presetBindings('ghostty', true);
  const kittyMac = presetBindings('kitty', true);
  const action = (e: ReturnType<typeof press>, b = ghosttyMac) => matchShortcut(e, b)?.action ?? null;

  it('no preset uses a combination twice', () => {
    for (const id of ['codigma', 'ghostty', 'kitty'] as PresetId[]) {
      for (const mac of [true, false]) {
        const all = Object.values(presetBindings(id, mac)).flat();
        assert.equal(new Set(all).size, all.length, `${id} mac=${mac}`);
        // orden canónico de modificadores: si no, nunca coincidiría
        for (const c of all) assert.match(c, /^(ctrl\+)?(alt\+)?(shift\+)?(cmd\+)?[^+]+$/);
      }
    }
  });

  it('keeps the shortcuts the app always had', () => {
    const win = presetBindings('codigma', false);
    assert.equal(action(press('T', 'KeyT', 'cs'), win), 'newTerminal');
    assert.equal(action(press('D', 'KeyD', 'cs'), win), 'splitRight');
    assert.equal(action(press('b', 'KeyB', 'c'), win), 'toggleFiles');
    assert.equal(action(press('Tab', 'Tab', 'cs'), win), 'prevTab');
    assert.equal(action(press('t', 'KeyT', 'c'), win), null);
    assert.equal(action(press('t', 'KeyT', 'm'), presetBindings('codigma', true)), 'newTerminal');
  });

  it('tells Ghostty from Kitty', () => {
    assert.equal(action(press('d', 'KeyD', 'm')), 'splitRight');
    assert.equal(action(press('d', 'KeyD', 'sm')), 'splitDown');
    assert.equal(action(press('w', 'KeyW', 'm')), 'closePane');
    assert.equal(action(press('d', 'KeyD', 'sm'), kittyMac), 'closePane');
    assert.equal(action(press('w', 'KeyW', 'm'), kittyMac), 'closeTab');
    assert.deepEqual(matchShortcut(press('3', 'Digit3', 'm'), ghosttyMac), { action: 'goToTab', digit: 3 });
    assert.deepEqual(matchShortcut(press('!', 'Digit1', 'cs'), kittyMac), { action: 'goToPane', digit: 1 });
  });

  it('survives Shift, Alt and non-US layouts', () => {
    assert.equal(action(press('{', 'BracketLeft', 'sm')), 'prevTab');
    assert.equal(action(press('*', 'BracketRight', 'sm')), 'nextTab'); // teclado español
    assert.equal(action(press('∑', 'KeyW', 'am')), 'closeTab');
    assert.equal(action(press('d', 'KeyH', 'm')), 'splitRight'); // Dvorak: manda la letra
    assert.equal(action(press('h', 'KeyD', 'm')), null);
    assert.equal(action(press('d', 'KeyD')), null);
    assert.equal(action(press('Shift', 'ShiftLeft', 'sm')), null);
  });

  it('records and assigns custom shortcuts', () => {
    assert.equal(recordCombo(press('Meta', 'MetaLeft', 'm'), 'splitRight', true), null);
    assert.deepEqual(recordCombo(press('{', 'BracketLeft', 'sm'), 'splitRight', true), { combo: 'shift+cmd+[' });
    assert.deepEqual(recordCombo(press('F5', 'F5'), 'splitRight', true), { combo: 'f5' });
    assert.deepEqual(recordCombo(press('4', 'Digit4', 'c'), 'goToTab', true), { combo: 'ctrl+#' });
    for (const bad of [press('a', 'KeyA'), press('c', 'KeyC', 'm'), press('A', 'KeyA', 's')]) {
      assert.ok('error' in recordCombo(bad, 'splitRight', true)!);
    }

    const { bindings, stolen } = assign(ghosttyMac, 'toggleFiles', 'cmd+d');
    assert.equal(stolen, 'splitRight');
    assert.deepEqual([bindings.toggleFiles, bindings.splitRight], [['cmd+d'], []]);
    assert.deepEqual(ghosttyMac.splitRight, ['cmd+d']); // el preset no se toca
    assert.equal(assign(ghosttyMac, 'zoomPane', 'cmd+4').stolen, 'goToTab');
    assert.equal(assign(ghosttyMac, 'zoomPane', null).stolen, null);
    assert.equal(Object.keys(bindings).length, ACTIONS.length);
  });

  it('formats and falls back safely', () => {
    assert.equal(formatCombo('shift+cmd+d', true), '⇧⌘D');
    assert.equal(formatCombo('ctrl+shift+right', false), 'Ctrl+Shift+→');
    assert.equal(formatCombo('cmd++', true), '⌘+');
    assert.equal(formatCombo('alt+#', false), 'Alt+1–9');
    assert.equal(activeBindings({ mode: 'nope' as PresetId, custom: null }, true), presetBindings('codigma', true));
    assert.equal(activeBindings({ mode: 'custom', custom: null }, true), presetBindings('codigma', true));
  });
});

describe('saved workspace', () => {
  const pane = (id: string, more: Partial<SavedPane> = {}): SavedPane => ({
    id,
    cwd: '/p',
    title: '',
    titled: false,
    task: '',
    agent: null,
    resume: null,
    ...more,
  });
  const layout = insertBeside(insertBeside(leaf('a'), 'a', 'b', 'right'), 'b', 'c', 'bottom');
  const space: SavedSpace = {
    id: 's',
    shellId: 'zsh',
    project: 'p',
    moduleId: null,
    layout,
    activeSessionId: 'b',
    maximizedSessionId: null,
    panes: [pane('a'), pane('b'), pane('c')],
  };

  it('reopening gives the same layout with new sessions', () => {
    const ids = new Map([['a', '1'], ['b', '2'], ['c', '3']]);
    const back = new Map([...ids].map(([k, v]) => [v, k]));
    const next = restoreLayout(space, ids);
    assert.deepEqual(leafIds(next), ['1', '2', '3']);
    assert.deepEqual(relabel(next, back), layout);
    // guardar y leer no cambia nada, las veces que haga falta
    const saved = { spaces: [space], active: 's' };
    assert.deepEqual(parseWorkspace(JSON.parse(JSON.stringify(saved))), saved);
  });

  it('never loses a pane nor trusts damaged data', () => {
    const ids = new Map([['a', '1'], ['b', '2']]);
    assert.deepEqual(leafIds(restoreLayout({ ...space, layout: null }, ids)).sort(), ['1', '2']);
    assert.deepEqual(leafIds(restoreLayout({ ...space, layout: leaf('b') }, ids)).sort(), ['1', '2']);
    for (const bad of [null, 'x', 3, {}, { spaces: 'x' }, { spaces: [null, {}, { id: 'a', panes: [] }] }]) {
      assert.deepEqual(parseWorkspace(bad).spaces, []);
    }
    assert.equal(parseWorkspace({ spaces: [space, space] }).spaces.length, 1);
  });

  it('takes each agent back to its own conversation', () => {
    const id = '1a203968-904e-4c61-a94c-79d50f2a7adf';
    const run = (p: Partial<SavedPane>, taken = new Set<string>()) => resumeCommand(pane('x', p), taken);
    assert.equal(run({}), null);
    assert.equal(run({ agent: 'claude', resume: id }), `claude --resume ${id}`);
    assert.equal(run({ agent: 'claude', resume: '$(rm -rf ~)', task: 'hola' }), 'claude --continue');
    assert.equal(run({ agent: 'x; rm -rf ~', task: 'hola' }), null);
    assert.equal(run({ agent: 'codex' }), 'codex'); // sin encargo no hay nada que reanudar
    const taken = new Set<string>();
    assert.equal(run({ agent: 'codex', task: 'hola' }, taken), 'codex resume --last');
    assert.equal(run({ agent: 'codex', task: 'hola' }, taken), 'codex resume');
    assert.equal(run({ agent: 'codex', task: 'hola', cwd: '/q' }, taken), 'codex resume --last');
  });

  it('finds the pane next to another', () => {
    assert.equal(neighbor(layout, 'a', 'right'), 'b');
    assert.equal(neighbor(layout, 'c', 'left'), 'a');
    assert.equal(neighbor(layout, 'b', 'bottom'), 'c');
    assert.equal(neighbor(layout, 'a', 'left'), null);
    assert.equal(neighbor(layout, 'a', 'top'), null);
  });
});

describe('interface language', () => {
  it('every text shown has a Spanish version, and none is left over', () => {
    const root = new URL('../../', import.meta.url);
    const used = new Set<string>([
      ...ACTIONS.flatMap((a) => [a.label, a.group]),
      ...Object.values(PERMISSION_LABELS),
      'Default model',
      'Custom',
    ]);
    for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!/\.(svelte|ts)$/.test(file) || file.endsWith('.test.ts')) continue;
      const src = readFileSync(new URL(file.replaceAll('\\', '/'), root), 'utf8');
      for (const m of src.matchAll(/(?:\$tr|\bsay)\((?:'([^']+)'|"([^"]+)")/g)) used.add(m[1] ?? m[2]);
      for (const m of src.matchAll(/error: (?:mac \? )?'([^']+)'(?: : '([^']+)')?/g)) m.slice(1).forEach((k) => k && used.add(k));
      // texto fijo en un atributo visible: se quedaría siempre en el mismo idioma
      if (file.endsWith('.svelte')) {
        assert.doesNotMatch(src, /\s(?:title|aria-label|placeholder|label)="[^"{]+"/, file);
      }
    }
    const backend = ['Not a file', 'Too large to open here (maximum {n} MB)', 'Not UTF-8 text: editing it here could damage it', '{path} does not exist'];
    backend.forEach((k) => used.add(k));
    assert.deepEqual([...used].filter((k) => !(k in ES)), [], 'sin traducir');
    assert.deepEqual(Object.keys(ES).filter((k) => !used.has(k)), [], 'sin usar');
  });

  it('keeps the same variables in both languages', () => {
    const vars = (s: string) => [...s.matchAll(/\{\w+\}|\$/g)].map((m) => m[0]).sort();
    for (const [en, es] of [...Object.entries(ES), ...Object.entries(EDITOR_ES)]) assert.deepEqual(vars(es), vars(en), en);
  });

  it('translates, detects the system language and recognizes backend errors', () => {
    assert.equal(translate('es', '{time} ago', { time: '5m' }), 'hace 5m');
    assert.equal(translate('en', '{time} ago', { time: '5m' }), '5m ago');
    assert.equal(translate('es', 'constructor'), 'constructor');
    assert.equal(detectLang(['es-419', 'en-US']), 'es');
    assert.equal(detectLang(['fr-FR', 'en-GB']), 'en');
    assert.equal(detectLang(['fr']), 'en');
    const { text, vars } = backendError('Es demasiado grande para abrirlo aquí (máximo 5 MB)');
    assert.equal(translate('en', text, vars), 'Too large to open here (maximum 5 MB)');
    assert.equal(backendError('Permission denied (os error 13)').text, 'Permission denied (os error 13)');
  });
});
