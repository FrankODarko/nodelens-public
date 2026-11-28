// ═══════════════════════════════════════════════════════════
//  NodeLens — AI Proposal (STANDALONE, isolated from the main app)
// ═══════════════════════════════════════════════════════════
// This module lives in proposal/ and is loaded ONLY by proposal.html. It reuses
// the core parsers/renderers (../nl-parsers.js, ../nl-graph.js) read-only and does
// NOT touch nodelens.html or the core files. If it breaks, NodeLens is unaffected.
//
// Build order (deterministic core FIRST, AI LAST):
//   1. parseProposal()  — pure text → ops        [IMPLEMENTED below, testable, no AI]
//   2. applyProposal()  — clone graph, apply ops  [STUB]
//   3. renderProposalDiff() — Current | Proposed  [STUB]
//   4. wire "copy prompt for external AI" + paste  [TODO]
// See PROPOSAL_SPEC.md for the DSL grammar.

'use strict';

// ── 1. Deterministic proposal-block parser (no AI, no DOM) ──────────────────
// Extracts the ```nodelens fenced block and parses its ops. Returns the shape
// documented in PROPOSAL_SPEC.md. Safe to unit-test with hand-written blocks.
function parseProposal(text) {
  const result = { hadBlock: false, options: [], warnings: [] };
  if (!text || typeof text !== 'string') return result;

  // Grab the first ```nodelens ... ``` block. Tolerant of ```nodelens / ``` NodeLens.
  const m = text.match(/```[ \t]*nodelens[ \t]*\r?\n([\s\S]*?)```/i);
  if (!m) return result;            // caller decides whether to AI-fallback
  result.hadBlock = true;

  const lines = m[1].split(/\r?\n/);
  let current = { label: '', ops: [] };
  const options = [current];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    // OPTION header → start a new option group
    const opt = line.match(/^OPTION\s+(.+?):?\s*$/i);
    if (opt) {
      // If the default group is still empty, reuse it; else push a new one.
      if (current.ops.length === 0 && current.label === '') {
        current.label = opt[1].trim();
      } else {
        current = { label: opt[1].trim(), ops: [] };
        options.push(current);
      }
      continue;
    }

    const op = _parseProposalLine(line);
    if (op) current.ops.push(op);
    else result.warnings.push(line);
  }

  // Drop a leading empty default option if real options followed it.
  result.options = options.filter((o, i) => o.ops.length > 0 || (i === 0 && options.length === 1));
  if (result.options.length === 0) result.options = [{ label: '', ops: [] }];
  return result;
}

// Parse a single op line into a structured op, or null if unrecognized.
function _parseProposalLine(line) {
  let m;

  // ADD [TYPE] Name (k=v, k=v)
  if ((m = line.match(/^ADD\s+\[([A-Za-z]+)\]\s+(.+?)(?:\s*\((.*)\))?\s*$/i))) {
    return { op: 'ADD', nodeType: m[1].toUpperCase(), name: m[2].trim(), params: _parseParams(m[3]) };
  }
  // REMOVE nodeRef
  if ((m = line.match(/^REMOVE\s+(.+?)\s*$/i))) {
    return { op: 'REMOVE', ref: m[1].trim() };
  }
  // CONNECT a.pin -> b.pin
  if ((m = line.match(/^CONNECT\s+(.+?)\.([^.\s]+)\s*->\s*(.+?)\.([^.\s]+)\s*$/i))) {
    return { op: 'CONNECT', from: { node: m[1].trim(), pin: m[2].trim() }, to: { node: m[3].trim(), pin: m[4].trim() } };
  }
  // DISCONNECT a.pin -> b.pin
  if ((m = line.match(/^DISCONNECT\s+(.+?)\.([^.\s]+)\s*->\s*(.+?)\.([^.\s]+)\s*$/i))) {
    return { op: 'DISCONNECT', from: { node: m[1].trim(), pin: m[2].trim() }, to: { node: m[3].trim(), pin: m[4].trim() } };
  }
  // SET node.pin = value
  if ((m = line.match(/^SET\s+(.+?)\.([^.\s=]+)\s*=\s*(.+?)\s*$/i))) {
    return { op: 'SET', node: m[1].trim(), pin: m[2].trim(), value: m[3].trim() };
  }
  return null;
}

// "Time=0.5, Mode=Loop" → { Time: '0.5', Mode: 'Loop' }
function _parseParams(str) {
  const out = {};
  if (!str) return out;
  for (const part of str.split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

// ── 2. Apply ops to a COPY of the current graph ─────────────────────────────
// Deep-clones baseNodes (original is NEVER mutated), then applies the ops to the
// copy: ADD synthesizes a node, CONNECT/DISCONNECT rewire, REMOVE deletes + prunes
// dangling links, SET sets a pin default. NodeLens owns all ids/pins/wiring — the
// AI only named intent. A ref that can't be resolved is collected in `unresolved`
// (never throws, never produces a broken node). Returns node objects in the SAME
// shape parseBlueprint produces, so buildConnections / renderGraphView / _diffGraphs
// all work on the result unchanged.
function applyProposal(baseNodes, ops) {
  const proposed = JSON.parse(JSON.stringify(baseNodes || []));
  const unresolved = [];
  const addedIds = [];
  const removedIds = [];
  const changedIds = [];
  const addedSet = new Set();          // node objects created by ADD (not "changed")
  const changedSet = new Set();        // pre-existing nodes we mutated
  const markChanged = (n) => {
    if (addedSet.has(n) || changedSet.has(n)) return;
    changedSet.add(n); changedIds.push(n.id);
    if (n._proposed !== 'added') n._proposed = 'changed';
  };

  // Resolve references by the friendly name NodeLens shows (what the AI sees/uses).
  const byName = new Map();
  const _friendly = (n) => (typeof getFriendlyNodeName === 'function')
    ? getFriendlyNodeName(n) : (n.displayName || n.id);
  const indexNode = (n) => byName.set(_friendly(n), n);
  for (const n of proposed) indexNode(n);

  let addSeq = 0, pinSeq = 0;
  const genNodeId = () => `PROP_ADD_${++addSeq}`;
  const genPinId  = () => `PROP_PIN_${++pinSeq}`;

  const EXEC = new Set(['exec', 'then', 'execute', 'true', 'false', 'completed', 'loopbody', 'then_0', 'then_1']);
  const isExec = (name) => EXEC.has(String(name).toLowerCase());

  function resolveNode(ref) {
    return byName.get(ref) || proposed.find(n => n.id === ref) || null;
  }
  function resolvePin(node, pinName, direction) {
    let pin = node.pins.find(p => p.name === pinName || p.friendly === pinName);
    if (pin) return pin;
    pin = {
      id: genPinId(), name: pinName, friendly: pinName, direction,
      category: isExec(pinName) ? 'exec' : 'wildcard',
      linkedTo: [], defaultValue: '', subCategoryObject: '', containerType: 'None'
    };
    node.pins.push(pin);
    return pin;
  }

  for (const op of ops) {
    if (op.op === 'ADD') {
      const isVar = op.nodeType === 'VARGET' || op.nodeType === 'VARSET';
      const node = {
        id: genNodeId(),
        type: op.nodeType || 'FUNCTION',
        className: '',
        displayName: op.name,             // makes getFriendlyNodeName return op.name
        functionReference: op.name,
        variableReference: isVar ? op.name.replace(/^(Get|Set)\s+/i, '') : '',
        targetClass: '', comment: '',
        posX: 240 + addSeq * 40, posY: 120 + addSeq * 96,
        pins: [],
        _proposed: 'added'
      };
      for (const [k, v] of Object.entries(op.params || {})) {
        node.pins.push({ id: genPinId(), name: k, friendly: k, direction: 'input',
          category: 'wildcard', linkedTo: [], defaultValue: v, subCategoryObject: '', containerType: 'None' });
      }
      proposed.push(node);
      indexNode(node);                    // referenceable by later ops
      addedIds.push(node.id);
      addedSet.add(node);
    }
    else if (op.op === 'REMOVE') {
      const node = resolveNode(op.ref);
      if (!node) { unresolved.push({ op, reason: `node "${op.ref}" not found` }); continue; }
      removedIds.push(node.id);
      const idx = proposed.indexOf(node);
      if (idx !== -1) proposed.splice(idx, 1);
      byName.delete(_friendly(node));
      for (const n of proposed) for (const p of n.pins) {
        if (Array.isArray(p.linkedTo)) p.linkedTo = p.linkedTo.filter(l => l.nodeId !== node.id);
      }
    }
    else if (op.op === 'CONNECT' || op.op === 'DISCONNECT') {
      const fromNode = resolveNode(op.from.node);
      const toNode = resolveNode(op.to.node);
      if (!fromNode) { unresolved.push({ op, reason: `node "${op.from.node}" not found` }); continue; }
      if (!toNode) { unresolved.push({ op, reason: `node "${op.to.node}" not found` }); continue; }
      const fromPin = resolvePin(fromNode, op.from.pin, 'output');
      const toPin = resolvePin(toNode, op.to.pin, 'input');
      fromPin.direction = 'output';
      toPin.direction = 'input';
      if (fromPin.category === 'exec' || toPin.category === 'exec') { fromPin.category = 'exec'; toPin.category = 'exec'; }
      fromPin.linkedTo = fromPin.linkedTo || [];
      const has = fromPin.linkedTo.some(l => l.nodeId === toNode.id && l.pinId === toPin.id);
      if (op.op === 'CONNECT') {
        if (!has) { fromPin.linkedTo.push({ nodeId: toNode.id, pinId: toPin.id }); markChanged(fromNode); markChanged(toNode); }
      } else {
        if (has) { fromPin.linkedTo = fromPin.linkedTo.filter(l => !(l.nodeId === toNode.id && l.pinId === toPin.id)); markChanged(fromNode); }
      }
    }
    else if (op.op === 'SET') {
      const node = resolveNode(op.node);
      if (!node) { unresolved.push({ op, reason: `node "${op.node}" not found` }); continue; }
      resolvePin(node, op.pin, 'input').defaultValue = op.value;
      markChanged(node);
    }
  }

  return { proposed, unresolved, addedIds, removedIds, changedIds };
}

// ── 3. Render Current | Proposed side-by-side (pure — returns an HTML string) ─
// DOM-light on purpose: no graph canvas (that's the integration step, when this
// folds into the main app and renderGraphView's DOM exists). This reads like the
// plain-text graph, colored by change: added = green, changed = amber, removed =
// red strikethrough. Enough to SEE the proposed setup and judge it.
function renderProposalDiff(baseNodes, result) {
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const nameOf = (n) => (typeof getFriendlyNodeName === 'function') ? getFriendlyNodeName(n) : (n.displayName || n.id);
  const proposed = result.proposed || [];
  const idToNode = new Map(proposed.map(n => [n.id, n]));
  const removedNames = (result.removedIds || []).map(id => {
    const b = (baseNodes || []).find(n => n.id === id); return b ? nameOf(b) : id;
  });

  // Outgoing connections of a node, resolved to friendly names.
  const conns = (n) => (n.pins || [])
    .filter(p => p.direction === 'output' && Array.isArray(p.linkedTo) && p.linkedTo.length)
    .flatMap(p => p.linkedTo.map(l => {
      const t = idToNode.get(l.nodeId);
      const tp = t && (t.pins || []).find(pp => pp.id === l.pinId);
      return `${esc(p.friendly || p.name)} → ${esc(t ? nameOf(t) : l.nodeId)}.${esc(tp ? (tp.friendly || tp.name) : l.pinId)}`;
    }));

  let h = `<div class="pd-summary">+${result.addedIds.length} added · ~${result.changedIds.length} changed · −${result.removedIds.length} removed`;
  if (result.unresolved.length) h += ` · <span class="pd-warn">${result.unresolved.length} unresolved</span>`;
  h += `</div>`;

  h += `<div class="pd-cols">`;
  // Current
  h += `<div class="pd-col"><h3>Current</h3>`;
  for (const n of (baseNodes || [])) {
    h += `<div class="pd-node">[${esc(n.type)}] ${esc(nameOf(n))}</div>`;
  }
  h += `</div>`;
  // Proposed
  h += `<div class="pd-col"><h3>Proposed</h3>`;
  for (const n of proposed) {
    const kind = n._proposed === 'added' ? 'added' : n._proposed === 'changed' ? 'changed' : '';
    const badge = kind === 'added' ? '<span class="pd-b pd-add">+ new</span>'
      : kind === 'changed' ? '<span class="pd-b pd-chg">~ changed</span>' : '';
    h += `<div class="pd-node pd-${kind}">[${esc(n.type)}] ${esc(nameOf(n))} ${badge}`;
    const cs = conns(n);
    if (cs.length) h += `<div class="pd-conns">${cs.map(c => `<div>${c}</div>`).join('')}</div>`;
    h += `</div>`;
  }
  for (const rn of removedNames) {
    h += `<div class="pd-node pd-removed"><s>${esc(rn)}</s> <span class="pd-b pd-rem">− removed</span></div>`;
  }
  h += `</div></div>`;

  if (result.unresolved.length) {
    h += `<div class="pd-unresolved"><strong>Couldn't resolve:</strong><ul>` +
      result.unresolved.map(u => `<li>${esc(u.reason)}</li>`).join('') + `</ul></div>`;
  }
  return h;
}

// ── UI wiring (scaffold) ────────────────────────────────────────────────────
function _propParseCurrent() {
  const raw = (document.getElementById('prop-current-input') || {}).value || '';
  const out = document.getElementById('prop-status');
  try {
    const nodes = parseBlueprint(raw.trim());   // reused from ../nl-parsers.js
    window._propBaseNodes = nodes;
    if (out) out.textContent = `Parsed current graph: ${nodes.length} nodes. Rendering the live NodeLens view below…`;
    // Render the REAL NodeLens graph so you can confirm the paste reflects correctly.
    // renderGraphView writes into #output and builds its own canvas/pan-zoom.
    try {
      renderGraphView(nodes);
    } catch (re) {
      const o = document.getElementById('output');
      if (o) o.innerHTML = `<div style="padding:20px;color:#ff8080;font-family:monospace;">Graph render error: ${re.message}<br><br>(The parse itself worked — ${nodes.length} nodes. This is the reused renderGraphView needing something this page doesn't provide. Tell me the message and I'll fix it.)</div>`;
      if (out) out.textContent = `Parsed ${nodes.length} nodes, but the graph view threw: ${re.message}`;
    }
  } catch (e) {
    if (out) out.textContent = 'Parse error: ' + e.message;
  }
}

function _propApply() {
  const text = (document.getElementById('prop-ai-input') || {}).value || '';
  const out = document.getElementById('prop-status');
  const dbg = document.getElementById('prop-debug');
  if (!out) return;

  const parsed = parseProposal(text);
  if (!parsed.hadBlock) {
    out.textContent = 'No ```nodelens block found in that reply. (AI-prose fallback is a later step.)';
    if (dbg) dbg.textContent = '';
    return;
  }

  const base = window._propBaseNodes;
  if (!Array.isArray(base)) {
    out.textContent = 'Parse a current graph first (left pane), then apply the proposal against it.';
    if (dbg) dbg.textContent = JSON.stringify(parsed, null, 2);
    return;
  }

  // Apply the FIRST option for now; the A/B/C switcher is a later step.
  const opt = parsed.options[0];
  const result = applyProposal(base, opt.ops);
  window._propProposed = result.proposed;

  out.textContent =
    `Applied "${opt.label || 'default'}": +${result.addedIds.length} added, ~${result.changedIds.length} changed, ` +
    `−${result.removedIds.length} removed, ${result.unresolved.length} unresolved. ` +
    `Current ${base.length} → Proposed ${result.proposed.length} nodes.`;

  const render = document.getElementById('prop-render');
  if (render) render.innerHTML = renderProposalDiff(base, result);
  if (dbg) dbg.textContent = JSON.stringify(result.proposed, null, 1);
}
