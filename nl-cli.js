#!/usr/bin/env node
// NodeLens CLI — run the NodeLens parsers without a browser.
//
// Turns raw Unreal Engine T3D (what Ctrl+C in a graph editor puts on the
// clipboard) into the same Plain Text the app's "Plain Text" tab shows.
// Built for AI agents and scripts: read the compact text, not the raw T3D.
//
//   node nl-cli.js --clipboard            parse whatever is on the clipboard
//   node nl-cli.js graph.t3d              parse a file
//   type graph.t3d | node nl-cli.js -     parse stdin
//
// This file does NOT fork the parsers. It loads the app's own nl-*.js files
// unchanged into a sandbox with the few browser globals they touch stubbed,
// so every parser fix made for the app applies here too.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const MODES = ['bp', 'animbp', 'pcg', 'material', 'controlrig', 'widget'];
// Same load order as nodelens.html. nl-history.js / nl-inspector.js are UI-only.
const APP_FILES = ['nl-core.js', 'nl-ai.js', 'nl-parsers.js', 'nl-graph.js'];

const HELP = `NodeLens CLI — UE T3D -> AI-readable plain text

Usage:
  node nl-cli.js [options] <file>
  node nl-cli.js [options] --clipboard
  node nl-cli.js [options] -            (read stdin)

Options:
  --mode <m>     ${MODES.join(' | ')} | auto   (default: auto)
  --lean         drop per-node "note:" / "default:" lines (smaller output)
  --ue-terms     add the "use UE editor display names" instruction header
  --engine <v>   engine version to stamp in the header, e.g. 5.8
  --out <file>   write the plain text to a file instead of stdout
  --json         print one JSON object: { mode, nodes, connections, unparsed, text }
  --quiet        no stats line on stderr
  -h, --help     this text

Output: plain text on stdout, one stats line on stderr.
Exit codes: 0 ok · 1 bad usage or no input · 2 input had no parseable nodes`;

function fail(msg, code = 1) {
  process.stderr.write(`nl-cli: ${msg}\n`);
  process.exit(code);
}

function parseArgs(argv) {
  const o = { mode: 'auto', lean: false, ueTerms: false, engine: null, out: null,
              json: false, quiet: false, clipboard: false, input: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => (i + 1 < argv.length ? argv[++i] : fail(`${a} needs a value`));
    if (a === '-h' || a === '--help') { process.stdout.write(HELP + '\n'); process.exit(0); }
    else if (a === '--mode') o.mode = next();
    else if (a === '--lean') o.lean = true;
    else if (a === '--ue-terms') o.ueTerms = true;
    else if (a === '--engine') o.engine = next();
    else if (a === '--out') o.out = next();
    else if (a === '--json') o.json = true;
    else if (a === '--quiet') o.quiet = true;
    else if (a === '--clipboard') o.clipboard = true;
    else if (a === '-') o.input = '-';
    else if (a.startsWith('--')) fail(`unknown option ${a} (try --help)`);
    else if (o.input) fail('only one input file is supported');
    else o.input = a;
  }
  if (o.mode !== 'auto' && !MODES.includes(o.mode)) fail(`unknown mode "${o.mode}" (try --help)`);
  if (o.clipboard && o.input) fail('use either --clipboard or an input file, not both');
  if (!o.clipboard && !o.input) { process.stderr.write(HELP + '\n'); process.exit(1); }
  return o;
}

function readClipboard() {
  const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  try {
    if (process.platform === 'win32') {
      // Force UTF-8 so non-ASCII node names/comments survive the pipe.
      return run('powershell', ['-NoProfile', '-Command',
        '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw']);
    }
    if (process.platform === 'darwin') return run('pbpaste', []);
    try { return run('wl-paste', ['--no-newline']); }
    catch (_) { return run('xclip', ['-selection', 'clipboard', '-o']); }
  } catch (e) {
    fail(`could not read the clipboard: ${e.message.split('\n')[0]}`);
  }
}

function readInput(o) {
  if (o.clipboard) return readClipboard();
  if (o.input === '-') return fs.readFileSync(0, 'utf8');
  if (!fs.existsSync(o.input)) fail(`file not found: ${o.input}`);
  return fs.readFileSync(o.input, 'utf8');
}

// Mirrors the app's auto-switches (widget, control rig) and adds the other
// graph kinds, which the app leaves to the Parse Mode dropdown.
function detectMode(raw) {
  const count = re => (raw.match(re) || []).length;
  if (count(/Begin Object Class=\/Script\/UMG\./g) >= 3) return 'widget';
  if (count(/Begin Object Class=\/Script\/RigVMDeveloper\.RigVM/g) >= 1) return 'controlrig';
  if (count(/Begin Object Class=\/Script\/PCGEditor\./g) >= 1) return 'pcg';
  if (count(/Begin Object Class=\/Script\/UnrealEd\.MaterialGraphNode/g) >= 1) return 'material';
  if (count(/Begin Object Class=\/Script\/AnimGraph\./g) >= 1) return 'animbp';
  return 'bp';
}

function loadApp(settings) {
  const store = Object.assign({}, settings);
  const noop = () => {};
  // A do-nothing DOM element: any property read or call returns itself.
  const el = new Proxy(function () {}, {
    get: (_, k) => (k === 'value' || k === 'textContent' || k === 'innerHTML' ? ''
      : k === Symbol.toPrimitive ? () => '' : el),
    set: () => true,
    apply: () => el,
  });
  // The plain-text toggles check their checkbox first and fall back to
  // localStorage; hide the checkboxes so the settings above are what count.
  const hidden = new Set(['pt-include-details', 'pt-ue-terms']);
  const sandbox = {
    console: { log: noop, info: noop, debug: noop, warn: noop, error: noop },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
    },
    document: {
      getElementById: id => (hidden.has(id) ? null : el),
      querySelector: () => el, querySelectorAll: () => [],
      createElement: () => el, addEventListener: noop, body: el, documentElement: el,
    },
    navigator: {}, location: { href: '', search: '', hash: '' },
    setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
    requestAnimationFrame: noop, addEventListener: noop, removeEventListener: noop,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of APP_FILES) {
    const p = path.join(__dirname, f);
    if (!fs.existsSync(p)) fail(`missing ${f} — nl-cli.js must sit next to the NodeLens nl-*.js files`);
    try {
      vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
    } catch (e) {
      fail(`could not load ${f}: ${e.message}`);
    }
  }
  return sandbox;
}

// Runs inside the sandbox so it can reach the app's top-level let/const
// (lastFailedBlocks, linkedFunctionBodies), which are not window properties.
const RUN_IN_APP = `(function (raw, mode) {
  if (mode === 'widget') {
    const parsed = parseWidget(raw);
    const flat = _flattenWidgetTree(parsed.tree, 0, []);
    return { nodes: flat.length, connections: 0, unparsed: [], text: generateWidgetPlainText(parsed) };
  }
  const nodes = (mode === 'pcg') ? parsePCG(raw)
    : (mode === 'material') ? parseMaterial(raw)
    : (mode === 'controlrig') ? parseControlRig(raw)
    : parseBlueprint(raw);

  // Same unparsed-block detection as parse() in nl-graph.js, so blocks the
  // parser does not know are appended raw instead of silently dropped.
  const parsedIds = new Set(nodes.map(n => n.id));
  const failed = [];
  for (const block of _extractFullBlocks(raw)) {
    const m = block.match(/Begin Object Class=([^\\s]+)\\s+Name="([^"]+)"/);
    if (!m) continue;
    if (_isSkippableBlock(block, m[1], mode)) continue;
    if (!parsedIds.has(m[2])) failed.push({ className: m[1], name: m[2], raw: block.substring(0, 3000) });
  }
  lastFailedBlocks = failed;
  for (const k of Object.keys(linkedFunctionBodies)) delete linkedFunctionBodies[k];

  const connections = buildConnections(nodes);
  return {
    nodes: nodes.length,
    connections: connections.length,
    unparsed: failed.map(f => ({ className: f.className, name: f.name })),
    text: generatePlainText(nodes, connections),
  };
})`;

function main() {
  const o = parseArgs(process.argv.slice(2));
  const raw = readInput(o).replace(/^﻿/, '').trim();
  if (!raw) fail(o.clipboard ? 'the clipboard is empty' : 'the input is empty');
  if (!/Begin Object/.test(raw)) {
    fail('input has no "Begin Object" blocks — this is not UE T3D. ' +
      'Copy nodes in the Unreal graph editor (Ctrl+C) and try again.', 2);
  }

  const mode = o.mode === 'auto' ? detectMode(raw) : o.mode;
  const app = loadApp({
    nodelens_parse_mode: mode,
    nodelens_pt_include_details: o.lean ? '0' : '1',
    nodelens_pt_ue_terms: o.ueTerms ? '1' : '0',
  });

  let result;
  try {
    result = vm.runInContext(RUN_IN_APP, app)(raw, mode);
  } catch (e) {
    fail(`parse error in ${mode} mode: ${e.message}`, 2);
  }
  if (!result.nodes && !result.unparsed.length) {
    fail(`no nodes found in ${mode} mode — try another --mode (${MODES.join(', ')})`, 2);
  }

  let text = result.text;
  if (o.engine) text = text.replace(/^(# NodeLens — Unreal Engine )\S+/, `$1${o.engine}`);
  if (!text.endsWith('\n')) text += '\n';

  const payload = o.json
    ? JSON.stringify({ mode, nodes: result.nodes, connections: result.connections,
                       unparsed: result.unparsed, text }, null, 2) + '\n'
    : text;
  if (o.out) fs.writeFileSync(o.out, payload, 'utf8');
  else process.stdout.write(payload);

  if (!o.quiet) {
    const u = result.unparsed.length;
    process.stderr.write(
      `nl-cli: mode=${mode} nodes=${result.nodes} connections=${result.connections} ` +
      `unparsed=${u} raw=${raw.length} chars -> text=${text.length} chars (~${Math.ceil(text.length / 4)} tokens)` +
      (o.out ? ` -> ${o.out}` : '') + '\n');
  }
}

main();
