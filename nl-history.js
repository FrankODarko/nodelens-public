// ═══════════════════════════════════════════════════════════
//  HISTORY SYSTEM
// ═══════════════════════════════════════════════════════════

const HISTORY_KEY = 'nodelens_bp_history';
const HISTORY_MAX = 50;

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch { return []; }
}

function saveToHistory(raw, nodes) {
  const history = getHistory();
  // Derive a title that actually identifies the parse. Old behavior was
  // `n.title || n.name || 'Untitled'` — but parser nodes have neither
  // `.title` nor `.name`, so every entry collapsed to "Untitled, Untitled,
  // Untitled". Now we pick the most identifying friendly name (an EVENT
  // entry point if present, else first FUNCTION call, else first node) and
  // tag the parse mode so similar pastes are still distinguishable.
  const mode = (typeof getCurrentParseMode === 'function') ? getCurrentParseMode() : 'bp';
  const modeBadge = ({ bp:'BP', animbp:'AnimBP', pcg:'PCG', material:'Material', controlrig:'Control Rig', widget:'Widget' })[mode] || 'BP';
  let title = 'Blueprint Parse';
  if (Array.isArray(nodes) && nodes.length > 0) {
    const pick = nodes.find(n => n.type === 'EVENT')
              || nodes.find(n => n.type === 'CUSTOMEVENT')
              || nodes.find(n => n.type === 'FUNCTION')
              || nodes[0];
    title = (typeof getFriendlyNodeName === 'function') ? getFriendlyNodeName(pick) : (pick.id || 'Parse');
    // If there are multiple EVENTs (multi-event graph), append a count hint
    const eventCount = nodes.filter(n => n.type === 'EVENT' || n.type === 'CUSTOMEVENT').length;
    if (eventCount > 1) title += ` +${eventCount - 1}`;
  }
  const connections = buildConnections(nodes);
  const pt = generatePlainText(nodes, connections);
  const entry = {
    id: Date.now(),
    timestamp: new Date().toISOString(),
    title: title,
    mode: modeBadge,      // display badge (e.g. "Control Rig")
    modeKey: mode,        // raw parser key (bp/animbp/pcg/material/controlrig/widget) — Load re-dispatches on this
    nodeCount: nodes.length,
    lineCount: raw.split('\n').length,
    raw: raw,
    plainText: pt
  };
  // Move-to-front dedup: if this exact raw was parsed before, drop the old copy
  // wherever it sits and put the fresh entry on top. Prevents duplicate list
  // entries when re-parsing the same paste or loading an older history entry.
  const dupIdx = history.findIndex(h => h.raw === raw);
  if (dupIdx !== -1) history.splice(dupIdx, 1);
  history.unshift(entry);
  // Cap history size
  if (history.length > HISTORY_MAX) history.length = HISTORY_MAX;
  // Retry with progressively fewer entries if we blow the quota (raw BP text is large).
  while (history.length > 0) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
      return;
    } catch (e) {
      if (e && e.name === 'QuotaExceededError') {
        history.pop();
      } else {
        dlog('ERR', 'History save failed: ' + (e && e.message));
        return;
      }
    }
  }
}

function renderHistory() {
  const out = document.getElementById('output');
  const history = getHistory();
  if (history.length === 0) {
    out.innerHTML = '<div class="history-panel"><div class="history-empty">No history yet. Parse a Blueprint and it will appear here.</div></div>';
    document.getElementById('output-stats').textContent = '';
    return;
  }
  let html = '<div class="history-panel">';
  history.forEach((entry, i) => {
    const d = new Date(entry.timestamp);
    const timeStr = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    const preview = escapeHtml((entry.plainText || '').substring(0, 120));
    const modeBadge = entry.mode ? `<span class="history-mode-badge">${escapeHtml(entry.mode)}</span>` : '';
    html += `<div class="history-item">
      <div class="history-item-title">${modeBadge}${escapeHtml(entry.title)}</div>
      <div class="history-item-meta">
        <span>${timeStr}</span>
        <span>${entry.nodeCount || '?'} nodes</span>
        <span>${entry.lineCount || '?'} lines</span>
      </div>
      <div class="history-item-preview">${preview}</div>
      <div class="history-item-actions">
        <button class="history-btn history-btn-load" onclick="loadHistoryEntry(${i})">Load</button>
        <button class="history-btn history-btn-load" onclick="saveHistoryEntry(${i})">Save .txt</button>
        <button class="history-btn history-btn-del" onclick="deleteHistoryEntry(${i})">Delete</button>
      </div>
    </div>`;
  });
  html += '</div>';
  out.innerHTML = html;
  document.getElementById('output-stats').textContent = `${history.length} entries`;
}

function loadHistoryEntry(index) {
  const history = getHistory();
  const entry = history[index];
  if (!entry) return;
  // Restore the parse mode this entry was captured in, so the correct parser
  // runs. Loading a PCG/Material/Control Rig entry with the Blueprint parser
  // (the old behavior) produced garbage. Entries saved before modeKey existed
  // default to Blueprint.
  const mode = entry.modeKey || 'bp';
  try { localStorage.setItem('nodelens_parse_mode', mode); } catch (_) {}
  const sel = document.getElementById('parse-mode');
  if (sel) sel.value = mode;
  document.querySelectorAll('#parse-mode-tree .tree-row').forEach(r =>
    r.classList.toggle('active', r.dataset.mode === mode));
  try { onParseModeChange(); } catch (_) {}
  document.getElementById('input').value = entry.raw;
  // Delegate to parse() so every per-parse reset runs (lastFailedBlocks, the
  // ⚠ unparsed + 🔗 custom-fn chips, linked bodies, graph-nav) and the renderer
  // matches the mode — instead of re-parsing inline and leaving stale state.
  parse();
}

function saveHistoryEntry(index) {
  const history = getHistory();
  const entry = history[index];
  if (!entry || !entry.plainText) return;
  let fname = 'nodelens-' + (entry.title || 'output').replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 40);
  const blob = new Blob([entry.plainText], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fname + '.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function deleteHistoryEntry(index) {
  const history = getHistory();
  history.splice(index, 1);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistory();
}

// ═══════════════════════════════════════════════════════════
//  DIFF / COMPARE  (current parse vs. a history entry)
// ═══════════════════════════════════════════════════════════

// Which history index the user is comparing against (persisted across tab switches).
let _diffTargetIndex = null;

// Build a node-level fingerprint we can cheaply compare. Captures the things
// the user is likely iterating on: pin defaults, which pins are wired, and
// which nodes each pin connects to.
function _fingerprintNode(n, connections) {
  const outgoing = new Map(), incoming = new Map();
  for (const c of connections) {
    if (c.fromNode.id === n.id) {
      const arr = outgoing.get(c.fromPin.id) || [];
      arr.push(c.toNode.id + '.' + c.toPin.id);
      outgoing.set(c.fromPin.id, arr);
    }
    if (c.toNode.id === n.id) {
      const arr = incoming.get(c.toPin.id) || [];
      arr.push(c.fromNode.id + '.' + c.fromPin.id);
      incoming.set(c.toPin.id, arr);
    }
  }
  const pins = {};
  for (const p of n.pins) {
    pins[p.id] = {
      name: p.name,
      dir: p.direction,
      cat: p.category,
      def: p.defaultValue || '',
      wired: (incoming.get(p.id) || []).concat(outgoing.get(p.id) || []).sort().join('|'),
    };
  }
  return {
    id: n.id,
    type: n.type,
    title: n.title || '',
    name: n.name || '',
    friendly: getFriendlyNodeName(n),
    comment: n.comment || '',
    subtitles: (n.subtitles || []).join('·'),
    pins,
  };
}

function _diffGraphs(currentNodes, previousNodes) {
  const curConns = buildConnections(currentNodes);
  const prevConns = buildConnections(previousNodes);

  const curFp = new Map();
  for (const n of currentNodes) {
    if (n.type === 'COMMENT' || n.type === 'REROUTE' || n.type === 'TUNNEL') continue;
    curFp.set(n.id, _fingerprintNode(n, curConns));
  }
  const prevFp = new Map();
  for (const n of previousNodes) {
    if (n.type === 'COMMENT' || n.type === 'REROUTE' || n.type === 'TUNNEL') continue;
    prevFp.set(n.id, _fingerprintNode(n, prevConns));
  }

  const added = [], removed = [], changed = [];
  for (const [id, fp] of curFp) {
    if (!prevFp.has(id)) { added.push(fp); continue; }
    const old = prevFp.get(id);
    const changes = [];
    if (fp.friendly !== old.friendly) changes.push({ kind: 'rename', from: old.friendly, to: fp.friendly });
    if (fp.comment !== old.comment) changes.push({ kind: 'comment', from: old.comment, to: fp.comment });
    if (fp.subtitles !== old.subtitles) changes.push({ kind: 'subtitle', from: old.subtitles, to: fp.subtitles });

    // Pin-level diffs
    const allPinIds = new Set([...Object.keys(fp.pins), ...Object.keys(old.pins)]);
    for (const pid of allPinIds) {
      const a = fp.pins[pid], b = old.pins[pid];
      if (a && !b) { changes.push({ kind: 'pin-added', pin: a.name || pid }); continue; }
      if (!a && b) { changes.push({ kind: 'pin-removed', pin: b.name || pid }); continue; }
      if (a.def !== b.def) changes.push({ kind: 'default', pin: a.name, from: b.def, to: a.def });
      if (a.wired !== b.wired) changes.push({ kind: 'wiring', pin: a.name, from: b.wired, to: a.wired });
    }
    if (changes.length) changed.push({ fp, changes });
  }
  for (const [id, fp] of prevFp) {
    if (!curFp.has(id)) removed.push(fp);
  }
  return { added, removed, changed, curCount: curFp.size, prevCount: prevFp.size };
}

function _diffSelectHistoryEntry(ev) {
  const sel = ev && ev.target;
  _diffTargetIndex = sel && sel.value !== '' ? parseInt(sel.value, 10) : null;
  renderDiffView();
}

function renderDiffView() {
  const out = document.getElementById('output');
  if (!out) return;
  out.style.overflow = '';
  out.style.padding = '';

  // Widget parses produce a { _kind:'widget', tree } object, not a node array.
  // The old guard tested `.length === 0` — undefined on that object, so it fell
  // through and _diffGraphs crashed iterating a non-iterable. Handle it explicitly.
  if (parsedData && parsedData._kind === 'widget') {
    out.innerHTML = '<div class="empty-state"><div class="empty-icon">⇔</div><p>Diff isn\'t available for Widget hierarchies — they\'re trees, not node graphs.</p></div>';
    document.getElementById('output-stats').textContent = '';
    return;
  }
  if (!parsedData || !Array.isArray(parsedData) || parsedData.length === 0) {
    out.innerHTML = '<div class="empty-state"><div class="empty-icon">⇔</div><p>Parse something first, then compare it against a previous history entry.</p></div>';
    document.getElementById('output-stats').textContent = '';
    return;
  }

  const history = getHistory();
  // Skip index 0 if it's the exact same raw we just parsed (saveToHistory
  // overwrites slot 0 on duplicate re-parse, so it'd always be a no-op diff).
  const rawNow = (document.getElementById('input') || {}).value || '';
  const candidates = history
    .map((e, i) => ({ e, i }))
    .filter(x => x.e.raw !== rawNow);

  let html = '<div class="diff-panel">';
  html += '<div class="diff-header">';
  html += '<span class="diff-label">Compare current parse against:</span>';
  html += '<select class="diff-select" id="diff-target-select" onchange="_diffSelectHistoryEntry(event)">';
  html += '<option value="">— pick a previous parse —</option>';
  for (const { e, i } of candidates) {
    const d = new Date(e.timestamp);
    const time = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    const sel = (_diffTargetIndex === i) ? ' selected' : '';
    const title = (e.title || 'parse').substring(0, 40);
    html += `<option value="${i}"${sel}>${escapeHtml(time)} — ${escapeHtml(title)} (${e.nodeCount || '?'})</option>`;
  }
  html += '</select>';
  html += '</div>';

  if (candidates.length === 0) {
    html += '<div class="diff-hint">No other history entries to compare against yet. Parse a different version and come back.</div>';
    html += '</div>';
    out.innerHTML = html;
    document.getElementById('output-stats').textContent = '';
    return;
  }

  if (_diffTargetIndex === null || !history[_diffTargetIndex]) {
    html += '<div class="diff-hint">Pick a history entry above to see what changed.</div>';
    html += '</div>';
    out.innerHTML = html;
    document.getElementById('output-stats').textContent = '';
    return;
  }

  let prevParsed;
  try {
    const targetEntry = history[_diffTargetIndex];
    const raw = targetEntry.raw;
    // Re-parse the target in ITS OWN saved mode, not the mode currently selected.
    // Otherwise a PCG/Material/CR entry gets re-parsed as Blueprint → false diff.
    const mode = targetEntry.modeKey || 'bp';
    prevParsed = (mode === 'pcg') ? parsePCG(raw)
      : (mode === 'material') ? parseMaterial(raw)
      : (mode === 'controlrig') ? parseControlRig(raw)
      : parseBlueprint(raw);
  } catch (err) {
    html += `<div class="diff-hint" style="color:#ff6b6b;">Failed to re-parse that history entry: ${escapeHtml(err.message)}</div></div>`;
    out.innerHTML = html;
    return;
  }

  const diff = _diffGraphs(parsedData, prevParsed);

  html += '<div class="diff-summary">';
  html += `<span class="diff-stat diff-added">+${diff.added.length} added</span>`;
  html += `<span class="diff-stat diff-removed">−${diff.removed.length} removed</span>`;
  html += `<span class="diff-stat diff-changed">${diff.changed.length} changed</span>`;
  html += `<span class="diff-stat diff-total">${diff.prevCount} → ${diff.curCount} nodes</span>`;
  html += '</div>';

  if (diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0) {
    html += '<div class="diff-hint diff-ok">✓ Identical graphs at the node level — pins, defaults, and wiring all match.</div>';
  }

  if (diff.added.length > 0) {
    html += `<div class="diff-section"><h3 class="diff-h3 diff-added-h">＋ Added (${diff.added.length})</h3><ul class="diff-list">`;
    for (const fp of diff.added) {
      html += `<li class="diff-item diff-item-added"><code>[${escapeHtml(fp.type)}]</code> ${escapeHtml(fp.friendly)}</li>`;
    }
    html += '</ul></div>';
  }

  if (diff.removed.length > 0) {
    html += `<div class="diff-section"><h3 class="diff-h3 diff-removed-h">− Removed (${diff.removed.length})</h3><ul class="diff-list">`;
    for (const fp of diff.removed) {
      html += `<li class="diff-item diff-item-removed"><code>[${escapeHtml(fp.type)}]</code> ${escapeHtml(fp.friendly)}</li>`;
    }
    html += '</ul></div>';
  }

  if (diff.changed.length > 0) {
    html += `<div class="diff-section"><h3 class="diff-h3 diff-changed-h">≠ Changed (${diff.changed.length})</h3><ul class="diff-list">`;
    for (const { fp, changes } of diff.changed) {
      html += `<li class="diff-item diff-item-changed"><code>[${escapeHtml(fp.type)}]</code> ${escapeHtml(fp.friendly)}<ul class="diff-subs">`;
      for (const c of changes) {
        html += '<li class="diff-sub">' + _diffChangeText(c) + '</li>';
      }
      html += '</ul></li>';
    }
    html += '</ul></div>';
  }

  html += '</div>';
  out.innerHTML = html;
  document.getElementById('output-stats').textContent =
    `+${diff.added.length} · −${diff.removed.length} · ≠${diff.changed.length}`;
}

function _diffChangeText(c) {
  const esc = escapeHtml;
  const arrow = '→';
  switch (c.kind) {
    case 'rename': return `renamed: <del>${esc(c.from)}</del> ${arrow} <ins>${esc(c.to)}</ins>`;
    case 'comment': return c.from && c.to
      ? `comment: <del>${esc(c.from)}</del> ${arrow} <ins>${esc(c.to)}</ins>`
      : c.to ? `comment added: <ins>${esc(c.to)}</ins>` : `comment removed`;
    case 'subtitle': return `subtitle: <del>${esc(c.from) || '(none)'}</del> ${arrow} <ins>${esc(c.to) || '(none)'}</ins>`;
    case 'pin-added': return `pin added: <ins>${esc(c.pin)}</ins>`;
    case 'pin-removed': return `pin removed: <del>${esc(c.pin)}</del>`;
    case 'default': return `default on <code>${esc(c.pin)}</code>: <del>${esc(c.from) || '(empty)'}</del> ${arrow} <ins>${esc(c.to) || '(empty)'}</ins>`;
    case 'wiring': {
      const wasWired = !!c.from, isWired = !!c.to;
      if (!wasWired && isWired) return `<code>${esc(c.pin)}</code> newly connected`;
      if (wasWired && !isWired) return `<code>${esc(c.pin)}</code> disconnected`;
      return `<code>${esc(c.pin)}</code> rewired`;
    }
    default: return esc(c.kind);
  }
}

function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
}

function escapeHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// Auto-parse on paste. Guarded so this file can also load on pages without the
// main #input textarea (tests.html, proposal/proposal.html) without throwing.
(function () {
  const _in = document.getElementById('input');
  if (_in) _in.addEventListener('paste', () => setTimeout(parse, 50));
})();

// ═══════════════════════════════════════════════════════════
//  PARSER SEARCH
// ═══════════════════════════════════════════════════════════
let _parserSearchTimer = null;
function parserSearch() {
  clearTimeout(_parserSearchTimer);
  _parserSearchTimer = setTimeout(_parserSearchExec, 150);
}

function _parserSearchExec() {
  const input = document.getElementById('parser-search-input');
  const countEl = document.getElementById('parser-search-count');
  const output = document.getElementById('output');
  if (!input || !output) return;

  const query = input.value.trim().toLowerCase();

  // Strip previous highlights everywhere first
  output.querySelectorAll('.parser-highlight').forEach(el => {
    const t = document.createTextNode(el.textContent);
    el.replaceWith(t);
    if (t.parentNode) t.parentNode.normalize();
  });

  if (!query) {
    output.querySelectorAll('.node-block, .gv-node, .widget-tree-row').forEach(el => {
      el.style.display = '';
      el.style.opacity = '';
      el.classList.remove('gv-search-match');
    });
    if (countEl) countEl.textContent = '';
    return;
  }

  let matchCount = 0;

  // Widget hierarchy renders as nested .widget-tree-row elements, NOT .node-block,
  // so the visual-mode .node-block search would always return zero. Handle widget
  // mode explicitly: highlight matching rows in place without hiding parents
  // (hiding parents would orphan their children in the tree).
  const isWidget = parsedData && parsedData._kind === 'widget';
  if (isWidget && (currentMode === 'visual' || currentMode === 'graph')) {
    output.querySelectorAll('.widget-tree-row').forEach(row => {
      const text = row.textContent.toLowerCase();
      if (text.includes(query)) {
        matchCount++;
        highlightInElement(row, query, 'parser-highlight');
      }
    });
    if (countEl) countEl.textContent = matchCount > 0 ? `${matchCount} found` : 'no matches';
    return;
  }

  if (currentMode === 'visual') {
    output.querySelectorAll('.node-block').forEach(block => {
      const text = block.textContent.toLowerCase();
      if (text.includes(query)) {
        block.style.display = '';
        matchCount++;
        highlightInElement(block, query, 'parser-highlight');
      } else {
        block.style.display = 'none';
      }
    });
  } else if (currentMode === 'plain') {
    const pre = output.querySelector('.plain-output');
    if (pre) {
      const text = pre.textContent;
      const re = new RegExp(escapeRegex(query), 'gi');
      const matches = text.match(re);
      matchCount = matches ? matches.length : 0;
      pre.innerHTML = escapeHtml(text).replace(
        new RegExp(escapeRegex(escapeHtml(query)), 'gi'),
        m => `<span class="parser-highlight">${m}</span>`
      );
    }
  } else if (currentMode === 'graph') {
    // Dim non-matching nodes; matching stay full opacity + accent outline
    const matches = [];
    output.querySelectorAll('.gv-node').forEach(node => {
      const text = node.textContent.toLowerCase();
      if (text.includes(query)) {
        node.style.opacity = '';
        node.classList.add('gv-search-match');
        matches.push(node);
        matchCount++;
      } else {
        node.style.opacity = '0.15';
        node.classList.remove('gv-search-match');
      }
    });
    // Auto-pan/zoom to the match(es) — otherwise the user has to hunt through
    // a sea of dimmed nodes to find what they searched for.
    if (matches.length > 0) _fitNodesInView(matches);
  }

  if (countEl) countEl.textContent = matchCount > 0 ? `${matchCount} found` : 'no matches';
}

function clearParserSearch() {
  const input = document.getElementById('parser-search-input');
  if (input) input.value = '';
  _parserSearchExec();
}

// ═══════════════════════════════════════════════════════════
//  PANEL SPLITTER (Blueprint Parser page)
// ═══════════════════════════════════════════════════════════
const SPLITTER_KEY = 'nodelens_splitter_left';

function setupSplitter() {
  const splitter = document.getElementById('panel-splitter');
  const main = document.getElementById('page-nodes');
  if (!splitter || !main) return;

  const saved = localStorage.getItem(SPLITTER_KEY);
  if (saved) main.style.setProperty('--left-col', saved);

  let dragging = false;
  splitter.addEventListener('mousedown', e => {
    dragging = true;
    splitter.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  window.addEventListener('mousemove', e => {
    if (!dragging) return;
    const rect = main.getBoundingClientRect();
    const leftPx = e.clientX - rect.left;
    const clamped = Math.max(80, Math.min(rect.width - 200, leftPx));
    main.style.setProperty('--left-col', clamped + 'px');
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    splitter.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    const val = main.style.getPropertyValue('--left-col');
    if (val) localStorage.setItem(SPLITTER_KEY, val.trim());
    // Graph view wires are positioned relative to viewport size — redraw after resize.
    if (currentMode === 'graph' && window._graphConnections) drawGraphWires(window._graphConnections);
  });

  // Double-click resets to 50/50
  splitter.addEventListener('dblclick', () => {
    main.style.removeProperty('--left-col');
    localStorage.removeItem(SPLITTER_KEY);
    if (currentMode === 'graph' && window._graphConnections) drawGraphWires(window._graphConnections);
  });
}
document.addEventListener('DOMContentLoaded', setupSplitter);

// ═══════════════════════════════════════════════════════════
//  PAGE SWITCHING
// ═══════════════════════════════════════════════════════════

function switchPage(page) {
  document.getElementById('page-nodes').style.display = (page === 'nodes') ? '' : 'none';
  document.getElementById('page-inspector').style.display = (page === 'inspector') ? '' : 'none';
  document.getElementById('ptab-nodes').classList.toggle('active', page === 'nodes');
  document.getElementById('ptab-inspector').classList.toggle('active', page === 'inspector');
  if (typeof window._refreshTopButtons === 'function') window._refreshTopButtons();
}

