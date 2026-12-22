import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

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
  type LayoutNode,
} from './layout.ts';
import { AGENT_SPECS, buildCommand, quoteArg, shellFamily, titleFromPrompt } from './agents.ts';
import { extendSpan, isRealWork } from './activity.ts';
import { cleanName, MODULE_COLORS, nextColor, stripInputEscapes, type WorkModule } from './modules.ts';
import { formatPaths, pickPaste } from './paste.ts';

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
    assert.equal(formatReset(1000, 1_000_000), 'reset');
    assert.equal(formatReset(9000, 0), 'resets in 2h 30m');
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
