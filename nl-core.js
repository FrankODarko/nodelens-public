// Single source of truth for the app version. Bump on every release and tag
// the commit to match (git tag vX.Y.Z). Rendered into the footer + splash on
// load so any copy of NodeLens self-identifies.
const NODELENS_VERSION = '2.0.0';

let currentMode = 'plain';  // default landing tab (Plain Text is the primary view)
let parsedData = null;
let plainText = '';
let lastFailedBlocks = []; // raw text blocks the regex parser couldn't handle

// Per-node expand state for advanced pins in Graph View. Not persisted — resets
// per parse, matching UE's editor behavior where the toggle is session-only.
const _advancedPinsExpanded = new Set();
const _controlRigExpandedPins = new Set();
const _controlRigCollapsedPins = new Set();

// Node type descriptions for graph tooltips
const NODE_DESCRIPTIONS = {
  EVENT: 'Entry point — fires when a gameplay event occurs (BeginPlay, Tick, etc.)',
  CUSTOMEVENT: 'User-defined event — can be called from other graphs or Blueprints',
  FUNCTION: 'Calls a function — executes logic and optionally returns a value',
  BRANCH: 'If/else — routes execution based on a boolean condition',
  SEQUENCE: 'Runs multiple execution paths in order (Then 0, Then 1, ...)',
  MAKEARRAY: 'Creates an array from individual input values',
  VARGET: 'Reads the current value of a variable',
  VARSET: 'Writes a new value to a variable',
  CAST: 'Type cast — tries to convert an object to a specific class. Fails if wrong type',
  REROUTE: 'Reroute node — visual wire organizer, no logic',
  MACRO: 'Macro instance — expands to a reusable graph snippet at compile time',
  SELF: 'Reference to this actor/object (equivalent to "this" in C++)',
  MAKESTRUCT: 'Creates a struct by setting each field individually',
  BREAKSTRUCT: 'Splits a struct into its individual fields',
  SELECT: 'Picks one of several inputs based on an index/enum value',
  SWITCH: 'Routes execution to one of several outputs based on a value',
  SPAWN: 'Spawns a new actor into the world at runtime',
  SETFIELDS: 'Sets multiple struct fields at once without breaking the struct apart',
  COLLAPSED: 'Collapsed graph — contains a sub-graph. Double-click in UE5 to expand',
  TUNNEL: 'Tunnel node — input/output boundary of a collapsed graph or macro',
  COMMENT: 'Comment box — visual note, no effect on logic',
  PCG: 'Procedural Content Generation node — operates on spatial/point/attribute data',
  MATERIAL: 'Material expression — shader operation in the UE material graph',
  CONTROLRIG: 'Control Rig / RigVM node — rig logic for transforms, controls, bones, and solve flow',
  OTHER: 'Unknown or unsupported node type'
};

// ═══════════════════════════════════════════════════════════
//  DEBUG LOG
// ═══════════════════════════════════════════════════════════

const _debugEntries = [];
const DEBUG_LOG_KEY = 'nodelens_debug_log';
const DEBUG_ENABLED_KEY = 'nodelens_debug_enabled';
const DEBUG_LOG_MAX = 500; // rolling buffer — older entries drop off

let _debugEnabled = (localStorage.getItem(DEBUG_ENABLED_KEY) !== '0'); // default on

function isDebugEnabled() { return _debugEnabled; }

function toggleDebugEnabled(on) {
  _debugEnabled = !!on;
  localStorage.setItem(DEBUG_ENABLED_KEY, on ? '1' : '0');
  document.querySelectorAll('.btn-log').forEach(b => b.classList.toggle('disabled', !on));
}

// Restore persisted log entries from localStorage so previous-session context is
// available (including ones that caused an error and closed the tab).
try {
  const saved = localStorage.getItem(DEBUG_LOG_KEY);
  if (saved) {
    const arr = JSON.parse(saved);
    if (Array.isArray(arr)) _debugEntries.push(...arr.slice(-DEBUG_LOG_MAX));
  }
} catch (e) { /* ignore */ }

let _debugPersistTimer = null;
function _persistDebugLog() {
  clearTimeout(_debugPersistTimer);
  _debugPersistTimer = setTimeout(() => {
    try {
      const slice = _debugEntries.slice(-DEBUG_LOG_MAX);
      localStorage.setItem(DEBUG_LOG_KEY, JSON.stringify(slice));
    } catch (e) { /* quota or security — ignore */ }
  }, 300);
}

function _formatDebugEntry(e) {
  const dataStr = e.data !== undefined
    ? ' ' + (typeof e.data === 'string' ? e.data : (function() { try { return JSON.stringify(e.data); } catch (_) { return String(e.data); } })())
    : '';
  return `${e.ts} [${e.tag}] ${e.msg}${dataStr}`;
}

function dlog(tag, msg, data) {
  // Errors always record so users can debug even when logging is off; everything
  // else respects the user's toggle in Settings.
  if (!_debugEnabled && tag !== 'ERR') return;

  const ts = new Date().toLocaleTimeString('en-GB', {hour:'2-digit',minute:'2-digit',second:'2-digit',fractionalSecondDigits:3});
  const entry = { ts, tag, msg, data };
  _debugEntries.push(entry);
  if (_debugEntries.length > DEBUG_LOG_MAX * 2) _debugEntries.splice(0, _debugEntries.length - DEBUG_LOG_MAX);
  _persistDebugLog();

  const logEl = document.getElementById('debug-log');
  if (logEl) {
    const tagClass = tag === 'API' ? 'de-tag-api' : tag === 'OK' ? 'de-tag-ok' : tag === 'ERR' ? 'de-tag-err' : tag === 'WARN' ? 'de-tag-warn' : 'de-tag-info';
    let html = `<div class="debug-entry"><span class="de-time">${ts}</span><span class="de-tag ${tagClass}">[${tag}]</span><span class="de-msg">${escapeHtml(String(msg))}`;
    if (data !== undefined) html += ` <span style="color:#555;">${escapeHtml(typeof data === 'string' ? data.substring(0,200) : JSON.stringify(data).substring(0,200))}</span>`;
    html += `</span></div>`;
    logEl.insertAdjacentHTML('beforeend', html);
    logEl.scrollTop = logEl.scrollHeight;
  }
  // Flag any LOG button when an error is recorded
  if (tag === 'ERR') {
    document.querySelectorAll('.btn-log').forEach(b => b.classList.add('has-errors'));
  }
  console.log(`[NodeLens:${tag}]`, msg, data || '');
}

// Catch-all anomaly hooks: any uncaught error or rejected promise (in event
// handlers, async parse/AI paths, etc.) that would otherwise only hit the
// browser console is also recorded to the debug log, so the LOG panel is a
// reliable place to see "what went wrong" without opening devtools.
window.addEventListener('error', (e) => {
  const where = e.filename ? ` (${String(e.filename).split('/').pop()}:${e.lineno || '?'})` : '';
  dlog('ERR', `Uncaught: ${e.message || 'error'}${where}`);
});
window.addEventListener('unhandledrejection', (e) => {
  const reason = e.reason && e.reason.message ? e.reason.message : String(e.reason);
  dlog('ERR', `Unhandled promise rejection: ${reason}`);
});

function toggleDebug() {
  const panel = document.getElementById('debug-panel');
  panel.classList.toggle('open');
  // Rehydrate the visible log from in-memory entries on first open so persisted
  // entries from prior sessions actually show up.
  const logEl = document.getElementById('debug-log');
  if (panel.classList.contains('open') && logEl && logEl.childElementCount === 0 && _debugEntries.length) {
    const html = _debugEntries.map(e => {
      const tagClass = e.tag === 'API' ? 'de-tag-api' : e.tag === 'OK' ? 'de-tag-ok' : e.tag === 'ERR' ? 'de-tag-err' : e.tag === 'WARN' ? 'de-tag-warn' : 'de-tag-info';
      let row = `<div class="debug-entry"><span class="de-time">${e.ts}</span><span class="de-tag ${tagClass}">[${e.tag}]</span><span class="de-msg">${escapeHtml(String(e.msg))}`;
      if (e.data !== undefined) row += ` <span style="color:#555;">${escapeHtml(typeof e.data === 'string' ? e.data.substring(0,200) : JSON.stringify(e.data).substring(0,200))}</span>`;
      row += `</span></div>`;
      return row;
    }).join('');
    logEl.insertAdjacentHTML('beforeend', html);
    logEl.scrollTop = logEl.scrollHeight;
  }
}
function clearDebugLog() {
  _debugEntries.length = 0;
  try { localStorage.removeItem(DEBUG_LOG_KEY); } catch (e) {}
  const logEl = document.getElementById('debug-log');
  if (logEl) logEl.innerHTML = '';
  document.querySelectorAll('.btn-log').forEach(b => b.classList.remove('has-errors'));
}
function copyDebugLog() {
  const text = _debugEntries.map(_formatDebugEntry).join('\n');
  navigator.clipboard.writeText(text);
}
function saveDebugLog() {
  // Download the log as a file the user can drop next to nodelens.html so
  // Claude (or any future reader) can see it. Browsers cannot write directly
  // to an arbitrary disk path, so this is the closest practical workflow.
  const text = _debugEntries.map(_formatDebugEntry).join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nodelens_debug.log';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 100);
}

// Robust JSON extractor — tries multiple strategies to find valid JSON in AI responses
function extractJSON(text) {
  if (!text || typeof text !== 'string') return null;

  // Strategy 1: direct parse
  try { return JSON.parse(text.trim()); } catch(e) {}

  // Strategy 2: strip reasoning tags some models emit + markdown fences
  let cleaned = text
    .replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '')
    .replace(/```(?:json)?\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  try { return JSON.parse(cleaned); } catch(e) {}

  // Strategy 3: balanced-bracket scan — find the longest valid JSON value
  // starting at any [ or { in the string (skips preamble text reliably).
  function _scanBalanced(src, startIdx) {
    const opener = src[startIdx];
    const closer = opener === '[' ? ']' : '}';
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = startIdx; i < src.length; i++) {
      const ch = src[i];
      if (inStr) {
        if (esc) { esc = false; continue; }
        if (ch === '\\') { esc = true; continue; }
        if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === opener) depth++;
      else if (ch === closer) {
        depth--;
        if (depth === 0) return src.substring(startIdx, i + 1);
      }
    }
    return null;
  }
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch !== '[' && ch !== '{') continue;
    const slice = _scanBalanced(cleaned, i);
    if (!slice) continue;
    try { return JSON.parse(slice); } catch(e) {}
    // fix trailing commas and retry
    try { return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1')); } catch(e) {}
  }

  // Strategy 4: last-ditch — trailing commas on the whole cleaned string
  try {
    return JSON.parse(cleaned.replace(/,\s*([}\]])/g, '$1'));
  } catch(e) {}

  return null;
}

