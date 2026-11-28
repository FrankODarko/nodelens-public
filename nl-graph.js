
// Friendly-name → header color for PCG nodes. Mirrors the UE editor palette so
// the graph view reads at a glance. Keyed by the name produced by _pcgNodeName,
// lower-cased + stripped of spaces for robust matching.
// Settings classes truncate "*Data" suffix (PCGGetSplineSettings → "Get Spline"),
// so keys reflect what _pcgNodeName actually produces, not the palette label.
const PCG_HEADER_COLORS = {
  // Data sources — dull purple
  'getspline': '#5D4D77',
  'getsplinedata': '#5D4D77',
  'worldrayhit': '#5D4D77',
  'worldrayhitquery': '#5D4D77',
  'getlandscape': '#5D4D77',
  'getlandscapedata': '#5D4D77',
  'projection': '#5D4D77',
  'difference': '#5D4D77',
  'getactor': '#5D4D77',
  'getactordata': '#5D4D77',
  'getworld': '#5D4D77',
  'getworlddata': '#5D4D77',
  // Filters — deep purple
  'densityfilter': '#3B1F5E',
  'selfpruning': '#3B1F5E',
  'attributefilter': '#3B1F5E',
  // Transforms — blue
  'transformpoints': '#1E4D8B',
  'collapse': '#1E4D8B',
  'collapsepoints': '#1E4D8B',
  // Attribute ops — yellow/gold
  'addattribute': '#B8860B',
  'createattribute': '#B8860B',
  // Spawners — green
  'skinnedmeshspawner': '#2F6B2F',
  'instancedskinnedmeshspawner': '#2F6B2F',
  'staticmeshspawner': '#2F6B2F',
  'meshspawner': '#2F6B2F',
  // Match & Set — ash/gray
  'matchandsetattributes': '#6B6B6B',
  // Samplers — black/dark gray
  'surfacesampler': '#1A1A1A',
  'splinesampler': '#1A1A1A',
  'volumesampler': '#1A1A1A',
};

function _pcgHeaderColor(node) {
  const key = (getBaseNodeName(node) || '').toLowerCase().replace(/\s+/g, '');
  return PCG_HEADER_COLORS[key] || '#4A2C5A'; // default generic PCG purple
}

// Material Graph header colors — mirrors the UE Material Editor palette.
// Keyed by lowercased friendly name (post-prettyCamelCase, spaces stripped).
const MATERIAL_HEADER_COLORS = {
  // Parameters — green/teal (editable asset inputs)
  'scalarparameter': '#2E7D32',
  'vectorparameter': '#2E7D32',
  'texturesampleparameter2d': '#2E7D32',
  'texturesampleparameter': '#2E7D32',
  'staticswitchparameter': '#2E7D32',
  'staticboolparameter': '#2E7D32',
  // Texture samples — orange/red
  'texturesample': '#C0392B',
  'texturecoordinate': '#D35400',
  // Math — dark blue / slate
  'multiply': '#1F3A5F',
  'add': '#1F3A5F',
  'subtract': '#1F3A5F',
  'divide': '#1F3A5F',
  'lerp': '#1F3A5F',
  'linearinterpolate': '#1F3A5F',
  'power': '#1F3A5F',
  'saturate': '#1F3A5F',
  'clamp': '#1F3A5F',
  'abs': '#1F3A5F',
  'oneminus': '#1F3A5F',
  // Masks / components — dark gray
  'mask': '#3A3A3A',
  'componentmask': '#3A3A3A',
  'append': '#3A3A3A',
  // Material attributes I/O — deep teal
  'getmaterialattributes': '#0E6B5D',
  'setmaterialattributes': '#0E6B5D',
  'makematerialattributes': '#0E6B5D',
  'breakmaterialattributes': '#0E6B5D',
  // Landscape — olive
  'landscapelayerblend': '#6B8E23',
  'landscapelayercoords': '#6B8E23',
  'landscapelayersample': '#6B8E23',
  'landscapelayerweight': '#6B8E23',
  // Utility / constants — muted gold
  'constant': '#B8860B',
  'constant2vector': '#B8860B',
  'constant3vector': '#B8860B',
  'constant4vector': '#B8860B',
  'staticbool': '#B8860B',
  'time': '#B8860B',
  // Functions (MaterialFunctionCall) — dull blue (fallback if name wasn't extracted)
  'materialfunctioncall': '#2C5282',
  // Named Reroute (usage + declaration) — deep teal, matches UE editor palette
  'named reroute': '#2C6B5F',
  'namedrerouteusage': '#2C6B5F',
  'namedreroutedeclaration': '#2C6B5F',
  // Secondary outputs — red like the primary material output (these are sinks)
  'landscapephysicalmaterialoutput': '#8C0000',
  'landscapegrassoutput': '#8C0000',
  'singlelayerwatermaterialoutput': '#8C0000',
  'volumetricadvancedmaterialoutput': '#8C0000',
  'thinttranslucentmaterialoutput': '#8C0000',
};

function _materialHeaderColor(node) {
  // With ParameterName promoted to the title, the title no longer matches the
  // color-map key — so color by the nested MaterialExpression class directly.
  const cls = (node.materialExpressionClass || '').toLowerCase();
  if (cls && MATERIAL_HEADER_COLORS[cls]) return MATERIAL_HEADER_COLORS[cls];
  const key = (getBaseNodeName(node) || '').toLowerCase().replace(/\s+/g, '');
  if (MATERIAL_HEADER_COLORS[key]) return MATERIAL_HEADER_COLORS[key];
  if (node.materialExpressionClass === 'MaterialFunctionCall') return '#2C5282';
  return '#3E4A52'; // generic material slate
}

function getNodeHeaderColor(node) {
  const t = node.type;
  if (t === 'EVENT' || t === 'CUSTOMEVENT') return '#8C0000';
  if (t === 'PCG') return _pcgHeaderColor(node);
  if (t === 'MATERIAL') return _materialHeaderColor(node);
  if (t === 'CONTROLRIG') {
    const name = getBaseNodeName(node);
    if (/Forwards Solve/i.test(name)) return '#8C1014';
    if (/Get Transform/i.test(name)) return '#6F9B64';
    if (/Basic IK/i.test(name)) return '#12AFA9';
    return '#12AFA9';
  }
  if (t === 'FUNCTION') {
    const hasExec = node.pins.some(p => p.category === 'exec');
    return hasExec ? '#0E4973' : '#3E6E0E';
  }
  if (t === 'MACRO') return '#505050';
  if (t === 'VARGET' || t === 'VARSET') return '#215B27';
  if (t === 'BRANCH' || t === 'SEQUENCE' || t === 'SWITCH' || t === 'SELECT') return '#0E4973';
  if (t === 'CAST' || t === 'SPAWN') return '#0E6E5D';
  if (t === 'COLLAPSED') return '#505050';
  if (t === 'MAKESTRUCT' || t === 'BREAKSTRUCT' || t === 'SETFIELDS') return '#0E4973';
  if (t === 'MAKEARRAY') return '#0E4973';
  return '#444444';
}

function getNodeHeaderIcon(node) {
  const t = node.type;
  if (t === 'EVENT' || t === 'CUSTOMEVENT') return '◈';
  if (t === 'FUNCTION') return 'ƒ';
  if (t === 'MACRO') return '⬚';
  if (t === 'VARGET') return '⊳';
  if (t === 'VARSET') return '⊲';
  if (t === 'BRANCH') return '◇';
  if (t === 'SEQUENCE') return '≡';
  if (t === 'SWITCH') return '⇉';
  if (t === 'CAST') return '↗';
  if (t === 'SPAWN') return '✦';
  if (t === 'COLLAPSED') return '⊟';
  if (t === 'MAKEARRAY') return '[ ]';
  if (t === 'MAKESTRUCT' || t === 'BREAKSTRUCT' || t === 'SETFIELDS') return '⊞';
  if (t === 'SELECT') return '?';
  if (t === 'PCG') return '✺';
  if (t === 'MATERIAL') return '❖';
  if (t === 'CONTROLRIG') return '■';
  return '◈';
}

function getUEPinColor(category) {
  const colors = {
    'exec': '#ffffff',
    'bool': '#CC0000',
    'int': '#1ABC9C',
    'int64': '#1ABC9C',
    'real': '#A2D729',
    'float': '#A2D729',
    'double': '#A2D729',
    'name': '#C898FF',
    'string': '#FF00FF',
    'text': '#E889B8',
    'object': '#0099FF',
    'softobject': '#0099FF',
    'class': '#8E30CC',
    'softclass': '#8E30CC',
    'struct': '#0066CC',
    'delegate': '#FF4444',
    'mcdelegate': '#FF4444',
    'byte': '#009966',
    'enum': '#007090',
    'interface': '#99CCFF',
    'wildcard': '#808080',
    // PCG pin-category colors (derived from PinType.PinCategory on PCG graph nodes).
    // Match the editor's palette: spatial=teal, concrete=orange, attribute=yellow, point=green.
    'spatialdata': '#2EC4B6',
    'concretedata': '#FF9F1C',
    'attributeset': '#FFD23F',
    'pointdata': '#8BC34A',
    'surfacedata': '#00B4D8',
    'splinedata': '#A29BFE',
    'landscapedata': '#6B8E23',
    'primitivedata': '#E27D60',
    'transform': '#F39C12',
    'vector': '#16A085',
    'rotator': '#8E44AD',
    'quaternion': '#8E44AD',
    'rigvmexecutecontext': '#ffffff',
  };
  return colors[category] || '#808080';
}

// Shorten a pin default for the inline graph-view chip so long asset paths or
// struct blobs don't blow out the node width. Full value is kept in the tooltip.
function _shortenDefault(val) {
  if (val == null) return '';
  let s = String(val);
  // Numeric with many trailing zeros (e.g. "25.000000") → trim to at most 4 decimals
  if (/^-?\d+\.\d+$/.test(s)) s = parseFloat(s).toString();
  // Asset path like /Script/Engine.StaticMesh'/Engine/BasicShapes/Cube.Cube' → "Cube"
  const pathRef = s.match(/[\\/]([^\\/.'"]+)(?:\.\1)?'?\s*$/);
  if (pathRef && s.includes('/')) s = pathRef[1];
  // Hard length cap
  if (s.length > 28) s = s.slice(0, 25) + '…';
  return s;
}

// ── Graph layout persistence ───────────────────────────────────────────
// Keyed off a hash of the raw input so each pasted graph remembers its own
// pan/zoom and any nodes the user has hand-arranged. Cleared via
// resetGraphLayout() ("Clear Layout" button in the graph controls).
function _hashString(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
function _getGraphLayoutKey() {
  const raw = (document.getElementById('input') || {}).value || '';
  if (!raw.trim()) return null;
  return 'nodelens_layout_' + _hashString(raw);
}
function _loadGraphLayout() {
  const key = _getGraphLayoutKey();
  if (!key) return null;
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : null;
  } catch (_) { return null; }
}
let _saveLayoutTimer = null;
function _saveGraphLayout(patch) {
  const key = _getGraphLayoutKey();
  if (!key) return;
  clearTimeout(_saveLayoutTimer);
  _saveLayoutTimer = setTimeout(() => {
    try {
      const existing = JSON.parse(localStorage.getItem(key) || '{}');
      const merged = { ...existing, ...patch };
      if (patch.positions) merged.positions = { ...(existing.positions || {}), ...patch.positions };
      localStorage.setItem(key, JSON.stringify(merged));
    } catch (_) {}
  }, 250);
}
function resetGraphLayout() {
  const key = _getGraphLayoutKey();
  if (!key) return;
  try { localStorage.removeItem(key); } catch (_) {}
  if (parsedData) renderGraphView(parsedData);
}

function renderGraphView(nodes, options = {}) {
  const output = document.getElementById('output');
  const connections = buildConnections(nodes);

  // The upcoming innerHTML wipe replaces every node/wire element, so any
  // trace classes on them are gone. Reset the trace state so the next
  // pin click starts fresh.
  window._currentTracePin = null;
  window._currentTraceConnKeys = null;

  // Apply persisted user layout (dragged positions) to the parsed nodes
  // before we compute their render coords. preserveView skips this —
  // that path already copied live DOM positions back into `nodes`.
  const persisted = options.preserveView ? null : _loadGraphLayout();
  // Only adopt saved positions if we have one for every renderable node —
  // saved coords are in DOM-space and UE coords are in source-space, so
  // mixing the two would misalign anything without a saved entry.
  const displayNodeIds = nodes.filter(n => n.type !== 'COMMENT' && n.type !== 'REROUTE' && n.type !== 'TUNNEL').map(n => n.id);
  const hasAllPositions = persisted && persisted.positions
    && displayNodeIds.every(id => persisted.positions[id]);
  if (hasAllPositions) {
    for (const n of nodes) {
      const p = persisted.positions[n.id];
      if (p && typeof p.x === 'number' && typeof p.y === 'number') {
        n.posX = p.x;
        n.posY = p.y;
      }
    }
  }

  // Preserve pan/zoom + any manually-dragged node positions across re-renders
  // (used by the advanced-pins toggle so clicking it doesn't reset the view).
  const preserveView = !!options.preserveView;
  let savedView = null;
  if (!preserveView && persisted && persisted.view) savedView = persisted.view;
  if (preserveView) {
    const vp = document.getElementById('graph-viewport');
    if (vp && vp._getView) savedView = vp._getView();
    const canvas = document.getElementById('gv-canvas');
    if (canvas) {
      const byId = new Map(nodes.map(n => [n.id, n]));
      canvas.querySelectorAll('.gv-node').forEach(el => {
        const id = el.dataset.nodeId;
        const n = byId.get(id);
        if (!n) return;
        const x = parseFloat(el.style.left);
        const y = parseFloat(el.style.top);
        if (!isNaN(x)) n.posX = x;
        if (!isNaN(y)) n.posY = y;
      });
    }
  }

  const displayNodes = nodes.filter(n => n.type !== 'COMMENT' && n.type !== 'REROUTE' && n.type !== 'TUNNEL');

  // Normalize positions so the graph starts near origin
  let minX = Infinity, minY = Infinity;
  for (const n of displayNodes) {
    minX = Math.min(minX, n.posX);
    minY = Math.min(minY, n.posY);
  }
  const PAD = 60;

  let nodesHtml = '';
  for (const n of displayNodes) {
    const x = n.posX - minX + PAD;
    const y = n.posY - minY + PAD;
    const headerColor = getNodeHeaderColor(n);
    const icon = getNodeHeaderIcon(n);
    const name = getFriendlyNodeName(n);

    // Show unwired self pins only when they have a synthesized default ("self"),
    // which is what UE displays in the Target box. Hide truly empty self pins.
    const inputPins = n.pins.filter(p => p.direction === 'input'
      && !(p.name === 'self' && p.linkedTo.length === 0 && !p.defaultValue));
    const outputPins = n.pins.filter(p => p.direction === 'output');

    // Advanced-pin toggle — UE's `bAdvancedView=True` pins are hidden behind an
    // expand arrow in the editor. Mirror that here so nodes like Surface Sampler
    // default to the essential pins only.
    const expanded = _advancedPinsExpanded.has(n.id);
    const hasAdvanced = n.pins.some(p => p.advancedView && !(p.name === 'self' && !p.defaultValue));
    const visibleInputs = expanded ? inputPins : inputPins.filter(p => !p.advancedView || p.linkedTo.length > 0);
    const visibleOutputs = expanded ? outputPins : outputPins.filter(p => !p.advancedView || p.linkedTo.length > 0);
    const hiddenCount = (inputPins.length - visibleInputs.length) + (outputPins.length - visibleOutputs.length);

    // Tag custom-function calls so the user can spot (and double-click) them
    // straight in the graph. The node carries data-fn-ref so the dblclick
    // handler knows which function body to open in the linked-bodies modal.
    const isCustomFn = n.isCustomFunctionCall && n.functionReference;
    const customFnAttrs = isCustomFn
      ? ` data-custom-fn="1" data-fn-ref="${escapeHtml(n.functionReference)}" title="Custom function — double-click to paste its body"`
      : '';
    if (n.type === 'CONTROLRIG') {
      nodesHtml += _renderControlRigNode(n, x, y, headerColor, icon, name, connections);
      continue;
    }
    nodesHtml += `<div class="gv-node${isCustomFn ? ' gv-custom-fn' : ''}" data-node-id="${n.id}" style="left:${x}px;top:${y}px;"${customFnAttrs}>`;
    if (n._aiRecovered) nodesHtml += `<div class="gv-ai-badge" title="AI-recovered node (regex parser missed this)">🔮</div>`;
    if (isCustomFn) nodesHtml += `<div class="gv-customfn-badge" title="Custom function — double-click to link its body">↗</div>`;
    nodesHtml += `<div class="gv-header" style="background:${headerColor}"><span class="gv-header-icon">${icon}</span><span class="gv-header-title">${escapeHtml(name)}</span></div>`;
    const mathSig = _mathSignature(n);
    if (mathSig) nodesHtml += `<div class="gv-subtitles"><div class="gv-subtitle">${escapeHtml(mathSig)}</div></div>`;
    // Subtitles (PCG tags / mesh attribute) — small italic lines under the header.
    if (Array.isArray(n.subtitles) && n.subtitles.length > 0) {
      nodesHtml += `<div class="gv-subtitles">`;
      for (const s of n.subtitles) nodesHtml += `<div class="gv-subtitle">${escapeHtml(s)}</div>`;
      nodesHtml += `</div>`;
    }
    nodesHtml += `<div class="gv-body"><div class="gv-pins">`;

    // Input pins column
    nodesHtml += `<div class="gv-pins-in">`;
    for (const p of visibleInputs) {
      const color = getUEPinColor(p.category);
      const filled = p.linkedTo.length > 0;
      const exec = p.category === 'exec';
      const cls = 'gv-pin-dot' + (filled ? ' connected' : '') + (exec ? ' exec-pin' : '');
      const sty = `border-color:${color};${filled ? 'background:' + color + ';' : ''}`;
      const key = n.id + ' ' + p.id;
      const rawLabel = p.friendly || p.name;
      const label = p.name === 'self' ? (p.friendly || 'Target') : rawLabel;
      // Inline default chip — matches UE5's in-graph value display on unwired input pins.
      const showDefault = !filled && !exec && p.defaultValue;
      const defaultChip = showDefault
        ? `<span class="gv-pin-default" title="${escapeHtml(p.defaultValue)}">${escapeHtml(_shortenDefault(p.defaultValue))}</span>`
        : '';
      const pinHandlers = `onmousedown="event.stopPropagation()" onclick="traceFromPin(event, '${escapeHtml(n.id)}', 'input')"`;
      const typeTitle = p.typeLabel ? `${label}: ${p.typeLabel}` : label;
      nodesHtml += `<div class="gv-pin-row" title="${escapeHtml(typeTitle)}"><span class="${cls}" style="${sty}" data-pin-key="${key}" data-pin-side="in" ${pinHandlers}></span><span class="gv-pin-name">${escapeHtml(label)}</span>${defaultChip}</div>`;
    }
    nodesHtml += `</div>`;

    // Output pins column
    nodesHtml += `<div class="gv-pins-out">`;
    for (const p of visibleOutputs) {
      const color = getUEPinColor(p.category);
      const filled = p.linkedTo.length > 0;
      const exec = p.category === 'exec';
      const cls = 'gv-pin-dot' + (filled ? ' connected' : '') + (exec ? ' exec-pin' : '');
      const sty = `border-color:${color};${filled ? 'background:' + color + ';' : ''}`;
      const key = n.id + ' ' + p.id;
      const label = p.friendly || p.name;
      const pinHandlers = `onmousedown="event.stopPropagation()" onclick="traceFromPin(event, '${escapeHtml(n.id)}', 'output')"`;
      const typeTitle = p.typeLabel ? `${label}: ${p.typeLabel}` : label;
      nodesHtml += `<div class="gv-pin-row" title="${escapeHtml(typeTitle)}"><span class="gv-pin-name">${escapeHtml(label)}</span><span class="${cls}" style="${sty}" data-pin-key="${key}" data-pin-side="out" ${pinHandlers}></span></div>`;
    }
    nodesHtml += `</div>`;

    nodesHtml += `</div>`; // /gv-pins
    if (hasAdvanced) {
      const label = expanded ? '▴ less' : `▾ ${hiddenCount > 0 ? hiddenCount + ' advanced' : 'advanced'}`;
      nodesHtml += `<div class="gv-advanced-toggle" onmousedown="event.stopPropagation()" onclick="toggleAdvancedPins(event, '${escapeHtml(n.id)}')">${label}</div>`;
    }
    nodesHtml += `</div>`; // /gv-body
    nodesHtml += `</div>`; // /gv-node
  }

  output.style.overflow = 'hidden';
  output.style.padding = '0';
  output.innerHTML = `
    <div class="graph-viewport" id="graph-viewport">
      <div class="gv-canvas" id="gv-canvas">
        <svg class="gv-wires" id="gv-wires" width="5000" height="5000"></svg>
        ${nodesHtml}
      </div>
      <div class="gv-zoom-info" id="gv-zoom-info">100%</div>
      <div class="gv-hint"><span><kbd>Scroll</kbd> Zoom</span><span><kbd>Right-drag</kbd> Pan</span><span><kbd>Left-drag</kbd> Box-select</span><span><kbd>Drag Node</kbd> Move</span><span><kbd>Click Pin</kbd> Trace</span></div>
      <div class="gv-minimap" id="gv-minimap">
        <canvas id="gv-minimap-canvas" width="200" height="140"></canvas>
        <div class="gv-minimap-viewport" id="gv-minimap-viewport"></div>
      </div>
      <div class="gv-controls">
        <button class="gv-ctrl-btn" onclick="resetGraphView()">Reset</button>
        <button class="gv-ctrl-btn" onclick="fitGraphView()">Fit</button>
        <button class="gv-ctrl-btn" onclick="resetGraphLayout()" title="Discard saved node positions + zoom for this graph">Clear Layout</button>
      </div>
    </div>`;

  // Wait for layout then draw wires and setup interaction
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window._graphConnections = connections;
      drawGraphWires(connections);
      setupGraphPanZoom();
      _setupCustomFnDblClick();
      const vp = document.getElementById('graph-viewport');
      if (savedView && vp && vp._setView) {
        vp._setView(savedView);
      } else if (vp && vp._fitView) {
        // Auto-fit on first render so every node is visible — otherwise the viewport
        // often lands on empty space and the user has to hunt for the graph.
        vp._fitView();
      }
    });
  });

  plainText = generatePlainText(nodes, connections);
  const nodeCount = displayNodes.length;
  const ptLines = plainText ? plainText.split('\n').length : 0;
  const ptChars = plainText ? plainText.length : 0;
  document.getElementById('output-stats').textContent =
    `${nodeCount} nodes · ${connections.length} connections · ${ptLines.toLocaleString()} lines · ${ptChars.toLocaleString()} chars`;
}

function drawGraphWires(connections) {
  const svg = document.getElementById('gv-wires');
  const canvas = document.getElementById('gv-canvas');
  if (!svg || !canvas) return;

  // SVG coords live in canvas-local (pre-transform) space, but
  // getBoundingClientRect() returns post-transform screen pixels.
  // Divide by current scale to convert screen offset → local coord.
  const scale = window._graphScale || 1;
  const canvasRect = canvas.getBoundingClientRect();
  let paths = '';

  for (const c of connections) {
    if (c.fromNode.type === 'REROUTE' || c.toNode.type === 'REROUTE') continue;

    const fromBaseKey = c.fromNode.id + ' ' + c.fromPin.id;
    const toBaseKey = c.toNode.id + ' ' + c.toPin.id;
    // For CR links into sub-pins (Transform.Translation), prefer the child dot
    // when the parent is expanded; fall back to the parent dot when collapsed.
    const fromKey = c.fromSubPath ? `${fromBaseKey}.${c.fromSubPath}` : fromBaseKey;
    const toKey = c.toSubPath ? `${toBaseKey}.${c.toSubPath}` : toBaseKey;
    const fromEl = canvas.querySelector('[data-pin-key="' + fromKey + '"][data-pin-side="out"]')
      || canvas.querySelector('[data-pin-key="' + fromBaseKey + '"][data-pin-side="out"]')
      || canvas.querySelector('[data-pin-key="' + fromBaseKey + '"]');
    const toEl = canvas.querySelector('[data-pin-key="' + toKey + '"][data-pin-side="in"]')
      || canvas.querySelector('[data-pin-key="' + toBaseKey + '"][data-pin-side="in"]')
      || canvas.querySelector('[data-pin-key="' + toBaseKey + '"]');
    if (!fromEl || !toEl) continue;

    const fr = fromEl.getBoundingClientRect();
    const tr = toEl.getBoundingClientRect();

    const x1 = (fr.left + fr.width / 2 - canvasRect.left) / scale;
    const y1 = (fr.top + fr.height / 2 - canvasRect.top) / scale;
    const x2 = (tr.left + tr.width / 2 - canvasRect.left) / scale;
    const y2 = (tr.top + tr.height / 2 - canvasRect.top) / scale;

    const color = getUEPinColor(c.fromPin.category);
    const dx = Math.abs(x2 - x1);
    const dy = Math.abs(y2 - y1);
    const cp = Math.max(dx * 0.4, Math.min(dy * 0.3, 80), 40);
    const isExec = c.fromPin.category === 'exec';
    const cls = 'gv-wire' + (isExec ? ' gv-wire-exec' : '');

    paths += `<path class="${cls}" data-from-key="${fromKey}" data-to-key="${toKey}" d="M ${x1} ${y1} C ${x1 + cp} ${y1}, ${x2 - cp} ${y2}, ${x2} ${y2}" stroke="${color}"/>`;
  }

  svg.innerHTML = paths;

  // Re-apply an active trace's highlight classes after wires re-render
  // (drawGraphWires wipes innerHTML on every pan/drag). Without this,
  // trace-wire classes only live until the first node move.
  if (window._currentTracePin && window._currentTraceConnKeys) {
    svg.querySelectorAll('path.gv-wire').forEach(path => {
      const key = path.getAttribute('data-from-key') + '|' + path.getAttribute('data-to-key');
      if (window._currentTraceConnKeys.has(key)) path.classList.add('gv-trace-wire');
    });
  }

  // Shrink the SVG to the actual graph bounds so the browser doesn't allocate
  // a fixed 5000x5000 raster layer (the tab-switch freeze came from that layer
  // being re-rasterized on refocus).
  let w = 0, h = 0;
  canvas.querySelectorAll('.gv-node').forEach(el => {
    const r = el.offsetLeft + el.offsetWidth;
    const b = el.offsetTop + el.offsetHeight;
    if (r > w) w = r;
    if (b > h) h = b;
  });
  if (w > 0 && h > 0) {
    svg.setAttribute('width', Math.ceil(w + 100));
    svg.setAttribute('height', Math.ceil(h + 100));
  }
}

function setupGraphPanZoom() {
  const viewport = document.getElementById('graph-viewport');
  const canvas = document.getElementById('gv-canvas');
  if (!viewport || !canvas) return;

  let panX = 0, panY = 0, scale = 1;
  let panning = false, lastX = 0, lastY = 0;
  let draggingNodes = null, dragStartX = 0, dragStartY = 0, nodeStarts = null;
  let boxSelecting = false, boxStartX = 0, boxStartY = 0, boxEl = null;
  const selected = new Set();

  // Minimap bounds are cached on apply() — they don't change as the user pans,
  // only as they drag nodes. Recompute lazily in drawMinimap() if stale.
  let mmBounds = null;

  function computeBounds() {
    let mnX = Infinity, mnY = Infinity, mxX = -Infinity, mxY = -Infinity;
    const nodes = canvas.querySelectorAll('.gv-node');
    if (nodes.length === 0) return null;
    nodes.forEach(el => {
      const l = el.offsetLeft, t = el.offsetTop;
      const r = l + el.offsetWidth, b = t + el.offsetHeight;
      if (l < mnX) mnX = l;
      if (t < mnY) mnY = t;
      if (r > mxX) mxX = r;
      if (b > mxY) mxY = b;
    });
    return { minX: mnX, minY: mnY, maxX: mxX, maxY: mxY, w: mxX - mnX, h: mxY - mnY };
  }

  function drawMinimap() {
    const mm = document.getElementById('gv-minimap');
    const cvs = document.getElementById('gv-minimap-canvas');
    const vpRect2 = document.getElementById('gv-minimap-viewport');
    if (!mm || !cvs || !vpRect2) return;
    mmBounds = computeBounds();
    const bounds = mmBounds;
    if (!bounds || bounds.w <= 0 || bounds.h <= 0) { mm.style.display = 'none'; return; }
    mm.style.display = '';

    const PAD = 8;
    const mmW = cvs.width, mmH = cvs.height;
    const s = Math.min((mmW - PAD * 2) / bounds.w, (mmH - PAD * 2) / bounds.h);
    const offX = (mmW - bounds.w * s) / 2 - bounds.minX * s;
    const offY = (mmH - bounds.h * s) / 2 - bounds.minY * s;
    mm._mmScale = s; mm._mmOffX = offX; mm._mmOffY = offY;

    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, mmW, mmH);
    ctx.fillStyle = '#0a0c0f';
    ctx.fillRect(0, 0, mmW, mmH);
    canvas.querySelectorAll('.gv-node').forEach(el => {
      const x = el.offsetLeft * s + offX;
      const y = el.offsetTop * s + offY;
      const w = el.offsetWidth * s;
      const h = el.offsetHeight * s;
      const header = el.querySelector('.gv-header');
      ctx.fillStyle = header ? (window.getComputedStyle(header).backgroundColor || '#3a3f4e') : '#3a3f4e';
      ctx.fillRect(x, y, Math.max(w, 1), Math.max(h, 1));
    });

    // Current viewport rect in minimap coords
    const vpR = viewport.getBoundingClientRect();
    const visX = (-panX) / scale;
    const visY = (-panY) / scale;
    const visW = vpR.width / scale;
    const visH = vpR.height / scale;
    const rx = visX * s + offX;
    const ry = visY * s + offY;
    const rw = visW * s;
    const rh = visH * s;
    vpRect2.style.left = rx + 'px';
    vpRect2.style.top = ry + 'px';
    vpRect2.style.width = rw + 'px';
    vpRect2.style.height = rh + 'px';
  }

  function apply() {
    canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    window._graphScale = scale;
    const info = document.getElementById('gv-zoom-info');
    if (info) info.textContent = Math.round(scale * 100) + '%';
    drawMinimap();
  }

  function redrawWires() {
    if (window._graphConnections) drawGraphWires(window._graphConnections);
  }

  // Click or drag on the minimap to center the main view on that point.
  const mm = document.getElementById('gv-minimap');
  if (mm) {
    const cvs = document.getElementById('gv-minimap-canvas');
    let mmDragging = false;
    function mmPanTo(ev) {
      const rect = cvs.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      const s = mm._mmScale;
      if (!s) return;
      const worldX = (mx - mm._mmOffX) / s;
      const worldY = (my - mm._mmOffY) / s;
      const vpR = viewport.getBoundingClientRect();
      // Center the main viewport on that world point.
      panX = vpR.width / 2 - worldX * scale;
      panY = vpR.height / 2 - worldY * scale;
      apply();
      redrawWires();
    }
    mm.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      e.stopPropagation(); e.preventDefault();
      mmDragging = true;
      mmPanTo(e);
      const mmMove = ev => { if (mmDragging) mmPanTo(ev); };
      const mmUp = () => {
        mmDragging = false;
        window.removeEventListener('mousemove', mmMove);
        window.removeEventListener('mouseup', mmUp);
        _saveGraphLayout({ view: { panX, panY, scale } });
      };
      window.addEventListener('mousemove', mmMove);
      window.addEventListener('mouseup', mmUp);
    });
  }

  function clearSelection() {
    selected.forEach(el => el.classList.remove('gv-selected'));
    selected.clear();
    _updateSelectionIndicator();
  }

  function onMouseMove(e) {
    if (draggingNodes) {
      const dx = (e.clientX - dragStartX) / scale;
      const dy = (e.clientY - dragStartY) / scale;
      for (const [el, start] of nodeStarts) {
        el.style.left = (start.x + dx) + 'px';
        el.style.top = (start.y + dy) + 'px';
      }
      redrawWires();
      drawMinimap();
      return;
    }
    if (boxSelecting) {
      const vpRect = viewport.getBoundingClientRect();
      const curX = e.clientX - vpRect.left;
      const curY = e.clientY - vpRect.top;
      const x = Math.min(boxStartX, curX);
      const y = Math.min(boxStartY, curY);
      const w = Math.abs(curX - boxStartX);
      const h = Math.abs(curY - boxStartY);
      if (boxEl) {
        boxEl.style.left = x + 'px';
        boxEl.style.top = y + 'px';
        boxEl.style.width = w + 'px';
        boxEl.style.height = h + 'px';
      }
      // Live update selection
      clearSelection();
      const selLeft = x, selTop = y, selRight = x + w, selBot = y + h;
      canvas.querySelectorAll('.gv-node').forEach(n => {
        const r = n.getBoundingClientRect();
        const nl = r.left - vpRect.left, nt = r.top - vpRect.top;
        const nr = nl + r.width, nb = nt + r.height;
        if (nl < selRight && nr > selLeft && nt < selBot && nb > selTop) {
          selected.add(n);
          n.classList.add('gv-selected');
        }
      });
      _updateSelectionIndicator();
      return;
    }
    if (!panning) return;
    panX += e.clientX - lastX;
    panY += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    apply();
  }

  function snapshotAllPositions() {
    const positions = {};
    canvas.querySelectorAll('.gv-node').forEach(el => {
      const id = el.dataset.nodeId;
      if (!id) return;
      positions[id] = { x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0 };
    });
    _saveGraphLayout({ positions });
  }

  function onMouseUp() {
    const wasDragging = !!draggingNodes;
    const wasPanning = panning;
    if (draggingNodes) {
      draggingNodes.forEach(n => n.classList.remove('dragging'));
      draggingNodes = null;
      nodeStarts = null;
    }
    if (boxSelecting) {
      boxSelecting = false;
      if (boxEl) { boxEl.remove(); boxEl = null; }
    }
    panning = false;
    viewport.classList.remove('panning');
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    if (wasDragging) snapshotAllPositions();
    if (wasPanning) _saveGraphLayout({ view: { panX, panY, scale } });
  }

  // Node drag: LEFT mousedown on a .gv-node drags it (and any other selected nodes)
  canvas.querySelectorAll('.gv-node').forEach(nodeEl => {
    nodeEl.addEventListener('mousedown', e => {
      if (e.button !== 0) return;   // right-click on a node → let viewport handle (pan)
      e.stopPropagation();
      e.preventDefault();
      // If the clicked node isn't in current selection, replace selection with just it
      if (!selected.has(nodeEl)) {
        clearSelection();
        selected.add(nodeEl);
        nodeEl.classList.add('gv-selected');
        _updateSelectionIndicator();
      }
      draggingNodes = Array.from(selected);
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      nodeStarts = draggingNodes.map(el => [el, { x: parseFloat(el.style.left), y: parseFloat(el.style.top) }]);
      draggingNodes.forEach(n => n.classList.add('dragging'));
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
  });

  viewport.addEventListener('mousedown', e => {
    if (e.button === 2) {
      // RIGHT click → pan
      panning = true;
      lastX = e.clientX;
      lastY = e.clientY;
      viewport.classList.add('panning');
      e.preventDefault();
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      return;
    }
    if (e.button === 0) {
      // LEFT click on empty viewport → box select (and clear any active pin trace)
      clearSelection();
      if (window._currentTracePin) clearTrace();
      boxSelecting = true;
      const vpRect = viewport.getBoundingClientRect();
      boxStartX = e.clientX - vpRect.left;
      boxStartY = e.clientY - vpRect.top;
      boxEl = document.createElement('div');
      boxEl.className = 'gv-select-box';
      boxEl.style.left = boxStartX + 'px';
      boxEl.style.top = boxStartY + 'px';
      boxEl.style.width = '0px';
      boxEl.style.height = '0px';
      viewport.appendChild(boxEl);
      e.preventDefault();
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    }
  });

  viewport.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    const newScale = Math.max(0.1, Math.min(3, scale * factor));
    const rect = viewport.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    panX = mx - (mx - panX) * (newScale / scale);
    panY = my - (my - panY) * (newScale / scale);
    scale = newScale;
    apply();
    _saveGraphLayout({ view: { panX, panY, scale } });
  }, { passive: false });

  viewport._resetView = () => { panX = 0; panY = 0; scale = 1; apply(); redrawWires(); };
  viewport._getView = () => ({ panX, panY, scale });
  viewport._setView = (state) => {
    if (!state) return;
    panX = state.panX; panY = state.panY; scale = state.scale;
    apply(); redrawWires();
  };
  // Fit the given node elements into the viewport with some padding.
  // Single match → comfortable readable zoom; multi-match → bounding box fit.
  viewport._fitNodes = (nodeEls) => {
    if (!nodeEls || nodeEls.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodeEls.forEach(el => {
      minX = Math.min(minX, el.offsetLeft);
      minY = Math.min(minY, el.offsetTop);
      maxX = Math.max(maxX, el.offsetLeft + el.offsetWidth);
      maxY = Math.max(maxY, el.offsetTop + el.offsetHeight);
    });
    const graphW = maxX - minX + 200;
    const graphH = maxY - minY + 200;
    const vpRect = viewport.getBoundingClientRect();
    scale = nodeEls.length === 1
      ? 1  // readable 1:1 when zooming to a single match
      : Math.min(vpRect.width / graphW, vpRect.height / graphH, 1);
    panX = (vpRect.width - graphW * scale) / 2 - minX * scale + 100 * scale;
    panY = (vpRect.height - graphH * scale) / 2 - minY * scale + 100 * scale;
    apply();
    redrawWires();
  };
  viewport._fitView = () => {
    const allNodes = canvas.querySelectorAll('.gv-node');
    if (allNodes.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    allNodes.forEach(el => {
      minX = Math.min(minX, el.offsetLeft);
      minY = Math.min(minY, el.offsetTop);
      maxX = Math.max(maxX, el.offsetLeft + el.offsetWidth);
      maxY = Math.max(maxY, el.offsetTop + el.offsetHeight);
    });
    const graphW = maxX - minX + 80;
    const graphH = maxY - minY + 80;
    const vpRect = viewport.getBoundingClientRect();
    scale = Math.min(vpRect.width / graphW, vpRect.height / graphH, 1);
    panX = (vpRect.width - graphW * scale) / 2 - minX * scale + 40 * scale;
    panY = (vpRect.height - graphH * scale) / 2 - minY * scale + 40 * scale;
    apply();
    redrawWires();
  };

  // Suppress the browser right-click menu inside the graph (pan drag uses mouse buttons).
  viewport.addEventListener('contextmenu', e => e.preventDefault());

  apply();
}

function resetGraphView() {
  const vp = document.getElementById('graph-viewport');
  if (vp && vp._resetView) vp._resetView();
}

function fitGraphView() {
  const vp = document.getElementById('graph-viewport');
  if (vp && vp._fitView) vp._fitView();
}

function _fitNodesInView(nodeEls) {
  const vp = document.getElementById('graph-viewport');
  if (vp && vp._fitNodes) vp._fitNodes(nodeEls);
}

// Trace the data-flow chain from a pin: click an input pin to highlight
// every upstream source, an output pin to highlight every downstream consumer.
// Second click on the same node's same direction clears. Clicking empty
// viewport also clears (see setupGraphPanZoom).
function traceFromPin(event, nodeId, direction) {
  if (event) { event.stopPropagation(); event.preventDefault(); }
  const connections = window._graphConnections;
  const canvas = document.getElementById('gv-canvas');
  if (!connections || !canvas) return;

  const traceKey = nodeId + ':' + direction;
  if (window._currentTracePin === traceKey) { clearTrace(); return; }

  const incoming = new Map(), outgoing = new Map();
  for (const c of connections) {
    if (!incoming.has(c.toNode.id)) incoming.set(c.toNode.id, []);
    incoming.get(c.toNode.id).push(c);
    if (!outgoing.has(c.fromNode.id)) outgoing.set(c.fromNode.id, []);
    outgoing.get(c.fromNode.id).push(c);
  }

  const traceNodes = new Set([nodeId]);
  const traceConnKeys = new Set();
  const queue = [nodeId];
  while (queue.length) {
    const nid = queue.shift();
    const edges = direction === 'input' ? (incoming.get(nid) || []) : (outgoing.get(nid) || []);
    for (const c of edges) {
      const fk = c.fromNode.id + ' ' + c.fromPin.id;
      const tk = c.toNode.id + ' ' + c.toPin.id;
      traceConnKeys.add(fk + '|' + tk);
      const next = direction === 'input' ? c.fromNode.id : c.toNode.id;
      if (!traceNodes.has(next)) { traceNodes.add(next); queue.push(next); }
    }
  }

  window._currentTracePin = traceKey;
  window._currentTraceConnKeys = traceConnKeys;

  canvas.querySelectorAll('.gv-node').forEach(el => {
    if (traceNodes.has(el.dataset.nodeId)) {
      el.classList.add('gv-trace-node');
      el.style.opacity = '';
    } else {
      el.classList.remove('gv-trace-node');
      el.style.opacity = '0.2';
    }
  });
  canvas.querySelectorAll('path.gv-wire').forEach(path => {
    const key = path.getAttribute('data-from-key') + '|' + path.getAttribute('data-to-key');
    if (traceConnKeys.has(key)) {
      path.classList.add('gv-trace-wire');
      path.style.opacity = '';
    } else {
      path.classList.remove('gv-trace-wire');
      path.style.opacity = '0.15';
    }
  });
}

function clearTrace() {
  window._currentTracePin = null;
  window._currentTraceConnKeys = null;
  const canvas = document.getElementById('gv-canvas');
  if (!canvas) return;
  canvas.querySelectorAll('.gv-node').forEach(el => {
    el.classList.remove('gv-trace-node');
    el.style.opacity = '';
  });
  canvas.querySelectorAll('path.gv-wire').forEach(path => {
    path.classList.remove('gv-trace-wire');
    path.style.opacity = '';
  });
}

// Expand/collapse the advanced-view pins on a single node. We re-render the whole
// graph view rather than surgically patching — the node's pin list changes size,
// which would require re-laying-out wires anyway.
function toggleAdvancedPins(ev, nodeId) {
  if (ev) { ev.stopPropagation(); ev.preventDefault(); }
  if (_advancedPinsExpanded.has(nodeId)) _advancedPinsExpanded.delete(nodeId);
  else _advancedPinsExpanded.add(nodeId);
  if (parsedData) renderGraphView(parsedData, { preserveView: true });
}

function _crDefaultKind(pin) {
  const name = pin.name || '';
  const cat = pin.category || '';
  if (cat === 'bool') return 'bool';
  if (/^(Type|Space|PoleVectorKind)$/i.test(name) || cat === 'enum') return 'select';
  if (/^(name|string|text)$/i.test(cat) || name === 'Name') return 'text';
  if (/^(float|int|real|double)$/i.test(cat)) return 'number';
  return 'plain';
}

function _shortenCRDefault(val, kind) {
  if (val == null) return '';
  const s = String(val);
  if (kind === 'number' && /^-?\d+\.\d+$/.test(s)) {
    const n = parseFloat(s);
    return Number.isInteger(n) ? n.toFixed(1) : String(n);
  }
  if (kind === 'select' && s === 'GlobalSpace') return 'Global Space';
  return _shortenDefault(s);
}

function _renderCRDefault(pin) {
  if (!pin || !pin.defaultValue) return '';
  const kind = _crDefaultKind(pin);
  const value = escapeHtml(_shortenCRDefault(pin.defaultValue, kind));
  const title = escapeHtml(pin.defaultValue);
  if (kind === 'bool') {
    const checked = /^(true|1)$/i.test(pin.defaultValue);
    return `<span class="gv-cr-check${checked ? ' checked' : ''}" title="${title}"></span>`;
  }
  if (kind === 'select') return `<span class="gv-cr-widget gv-cr-select" title="${title}">${value}</span>`;
  if (kind === 'number') return `<span class="gv-cr-widget gv-cr-number" title="${title}">${value}</span>`;
  return `<span class="gv-cr-widget gv-cr-text" title="${title}">${value}</span>`;
}

function _crDefaultExpanded(pin) {
  return /^(Item|ItemA|ItemB|EffectorItem)$/.test(pin.name || '');
}

function _crPinKey(node, pin, prefix = '') {
  return `${node.id}:${prefix}${pin.id || pin.name}`;
}

function _crPinExpanded(node, pin, prefix = '') {
  const key = _crPinKey(node, pin, prefix);
  if (_controlRigExpandedPins.has(key)) return true;
  if (_controlRigCollapsedPins.has(key)) return false;
  return _crDefaultExpanded(pin);
}

function toggleControlRigPin(ev, nodeId, pinKey) {
  if (ev) { ev.stopPropagation(); ev.preventDefault(); }
  const key = `${nodeId}:${pinKey}`;
  const isExpanded = _controlRigExpandedPins.has(key) || (!_controlRigCollapsedPins.has(key) && /(?:^|\.)(Item|ItemA|ItemB|EffectorItem)$/.test(pinKey));
  if (isExpanded) {
    _controlRigExpandedPins.delete(key);
    _controlRigCollapsedPins.add(key);
  } else {
    _controlRigCollapsedPins.delete(key);
    _controlRigExpandedPins.add(key);
  }
  if (parsedData) renderGraphView(parsedData, { preserveView: true });
}

function _renderControlRigChildRows(node, parentPin, depth = 1, prefix = '', side = 'in') {
  if (!Array.isArray(parentPin.children) || parentPin.children.length === 0) return '';
  let html = '';
  for (const child of parentPin.children) {
    const childPrefix = prefix ? `${prefix}.${parentPin.id}` : parentPin.id;
    const childKey = `${childPrefix}.${child.id}`;
    const hasKids = Array.isArray(child.children) && child.children.length > 0;
    const expanded = hasKids && _crPinExpanded(node, child, `${childPrefix}.`);
    const pad = Math.min(18 + depth * 14, 58);
    html += `<div class="gv-cr-row gv-cr-child" style="padding-left:${pad}px">`;
    const toggle = `<span class="gv-cr-expand${hasKids ? ' is-toggle' : ''}" ${hasKids ? `onmousedown="event.stopPropagation()" onclick="toggleControlRigPin(event, '${escapeHtml(node.id)}', '${escapeHtml(childKey)}')"` : ''}>${hasKids ? (expanded ? '▾' : '▸') : ''}</span>`;
    if (side === 'out') {
      html += `<div class="gv-cr-left"></div>`;
      html += `<div class="gv-cr-right">${!hasKids ? _renderCRDefault(child) : ''}${toggle}<span class="gv-pin-name">${escapeHtml(child.friendly || child.name)}</span>${_renderCRPinDot(node, child, 'out', { pinKey: childKey })}</div>`;
    } else {
      html += `<div class="gv-cr-left">${_renderCRPinDot(node, child, 'in', { pinKey: childKey })}${toggle}<span class="gv-pin-name">${escapeHtml(child.friendly || child.name)}</span></div>`;
      html += `<div class="gv-cr-right">${!hasKids ? _renderCRDefault(child) : ''}</div>`;
    }
    html += `</div>`;
    if (hasKids && expanded) html += _renderControlRigChildRows(node, child, depth + 1, childPrefix, side);
  }
  return html;
}

function _renderCRPinDot(node, pin, side, opts = {}) {
  const color = getUEPinColor(pin.category);
  const filled = (pin.linkedTo && pin.linkedTo.length > 0) || opts.connected;
  const exec = pin.category === 'exec';
  const cls = 'gv-pin-dot' + (filled ? ' connected' : '') + (exec ? ' exec-pin' : '');
  const sty = `border-color:${color};${filled ? 'background:' + color + ';' : ''}`;
  const key = node.id + ' ' + (opts.pinKey || pin.id);
  const dir = side === 'out' ? 'output' : 'input';
  return `<span class="${cls}" style="${sty}" data-pin-key="${escapeHtml(key)}" data-pin-side="${side}" onmousedown="event.stopPropagation()" onclick="traceFromPin(event, '${escapeHtml(node.id)}', '${dir}')"></span>`;
}

function _renderControlRigNode(n, x, y, headerColor, icon, name, connections) {
  const incoming = new Set(connections.filter(c => c.toNode.id === n.id).map(c => c.toPin.id));
  const outgoing = new Set(connections.filter(c => c.fromNode.id === n.id).map(c => c.fromPin.id));
  const inputLike = n.pins.filter(p => p.direction === 'input' || p.io || incoming.has(p.id));
  const outputLike = n.pins.filter(p => p.direction === 'output' || p.io || outgoing.has(p.id));
  const outputById = new Map(outputLike.map(p => [p.id, p]));

  const kindClass = /Forwards Solve/i.test(name) ? ' gv-cr-begin'
    : /Get Transform/i.test(name) ? ' gv-cr-get'
    : /Basic IK/i.test(name) ? ' gv-cr-ik'
    : '';
  let html = `<div class="gv-node gv-controlrig${kindClass}" data-node-id="${escapeHtml(n.id)}" style="left:${x}px;top:${y}px;">`;
  html += `<div class="gv-header" style="background:${headerColor}"><span class="gv-header-icon">${icon}</span><span class="gv-header-title">${escapeHtml(name)}</span></div>`;
  html += `<div class="gv-body gv-cr-body">`;

  const renderedOutputs = new Set();
  for (const p of inputLike) {
    const out = outputById.get(p.id);
    const hasOut = !!out && (p.io || p.category === 'exec' || outgoing.has(p.id));
    if (p.advancedView && !incoming.has(p.id) && !outgoing.has(p.id)) continue;
    const hasChildren = Array.isArray(p.children) && p.children.length > 0;
    const expanded = hasChildren && _crPinExpanded(n, p);
    html += `<div class="gv-cr-row${hasChildren ? ' has-children' : ''}">`;
    html += `<div class="gv-cr-left">${_renderCRPinDot(n, p, 'in', { connected: incoming.has(p.id) })}<span class="gv-cr-expand${hasChildren ? ' is-toggle' : ''}" ${hasChildren ? `onmousedown="event.stopPropagation()" onclick="toggleControlRigPin(event, '${escapeHtml(n.id)}', '${escapeHtml(p.id)}')"` : ''}>${hasChildren ? (expanded ? '▾' : '▸') : ''}</span><span class="gv-pin-name">${escapeHtml(p.friendly || p.name)}</span></div>`;
    html += `<div class="gv-cr-right">${!hasChildren ? _renderCRDefault(p) : ''}${hasOut ? _renderCRPinDot(n, out, 'out', { connected: outgoing.has(out.id) }) : ''}</div>`;
    html += `</div>`;
    if (hasOut) renderedOutputs.add(out.id);

    if (hasChildren && expanded) html += _renderControlRigChildRows(n, p);
  }

  for (const p of outputLike) {
    if (renderedOutputs.has(p.id)) continue;
    const hasChildren = Array.isArray(p.children) && p.children.length > 0;
    const expanded = hasChildren && _crPinExpanded(n, p);
    html += `<div class="gv-cr-row gv-cr-output-only">`;
    html += `<div class="gv-cr-left"></div>`;
    html += `<div class="gv-cr-right">${hasChildren ? `<span class="gv-cr-expand is-toggle" onmousedown="event.stopPropagation()" onclick="toggleControlRigPin(event, '${escapeHtml(n.id)}', '${escapeHtml(p.id)}')">${expanded ? '▾' : '▸'}</span>` : ''}<span class="gv-pin-name">${escapeHtml(p.friendly || p.name)}</span>${_renderCRPinDot(n, p, 'out', { connected: outgoing.has(p.id) })}</div>`;
    html += `</div>`;
    if (hasChildren && expanded) html += _renderControlRigChildRows(n, p, 1, '', 'out');
  }

  html += `</div></div>`;
  return html;
}

function onParseModeChange() {
  const sel = document.getElementById('parse-mode');
  if (!sel) return;
  const mode = sel.value;
  try { localStorage.setItem('nodelens_parse_mode', mode); } catch (_) {}
  sel.classList.toggle('mode-animbp', mode === 'animbp');
  sel.classList.toggle('mode-pcg', mode === 'pcg');
  sel.classList.toggle('mode-controlrig', mode === 'controlrig');
  sel.classList.toggle('mode-widget', mode === 'widget');
  const ta = document.getElementById('input');
  if (ta) {
    if (mode === 'animbp') ta.placeholder = 'Paste your copied UE5 AnimBP nodes here (Ctrl+C from Anim Graph)...';
    else if (mode === 'pcg') ta.placeholder = 'Paste your copied UE5 PCG graph nodes here (Ctrl+C from PCG Graph Editor)...';
    else if (mode === 'material') ta.placeholder = 'Paste your copied UE5 Material graph nodes here (Ctrl+C from Material Editor)...';
    else if (mode === 'controlrig') ta.placeholder = 'Paste your copied UE5 Control Rig nodes here (Ctrl+C from Control Rig graph)...';
    else if (mode === 'widget') ta.placeholder = 'Paste your copied UMG widget(s) here. In the Widget Designer, right-click a panel/widget in the Hierarchy and choose Copy, then Ctrl+V here.';
    else ta.placeholder = 'Paste your copied UE5 Blueprint nodes here (Ctrl+C from BP editor)...';
  }
  dlog('INFO', `Parse mode set to ${mode}`);
}

document.addEventListener('DOMContentLoaded', () => {
  const sel = document.getElementById('parse-mode');
  if (!sel) return;
  try {
    const saved = localStorage.getItem('nodelens_parse_mode');
    if (saved === 'animbp' || saved === 'bp' || saved === 'pcg' || saved === 'material' || saved === 'controlrig' || saved === 'widget') sel.value = saved;
  } catch (_) {}
  onParseModeChange();
  document.querySelectorAll('#parse-mode-tree .tree-row').forEach(r =>
    r.classList.toggle('active', r.dataset.mode === sel.value));

  const detailCb = document.getElementById('pt-include-details');
  if (detailCb) {
    try {
      const pref = localStorage.getItem('nodelens_pt_include_details');
      if (pref === '0') detailCb.checked = false;
    } catch (_) {}
  }

  const ueTermsCb = document.getElementById('pt-ue-terms');
  if (ueTermsCb) {
    try {
      const pref = localStorage.getItem('nodelens_pt_ue_terms');
      if (pref === '1') ueTermsCb.checked = true;
    } catch (_) {}
  }
});

function parse() {
  const raw = document.getElementById('input').value.trim();
  if (!raw) return;

  // ── Widget auto-detect ────────────────────────────────────────────────
  // If the raw input is clearly a UMG widget paste (multiple /Script/UMG.* blocks)
  // but the parse mode is NOT widget, the BP parser will produce useless output
  // (every widget falls into the unparsed bucket and Plain Text emits a fake
  // "BLUEPRINT GRAPH" header). Auto-switch to widget mode so the user gets the
  // hierarchy view they expect, and tell them via a toast so they understand why
  // the mode flipped.
  let _mode = getCurrentParseMode();
  if (_mode !== 'widget') {
    const umgMatches = raw.match(/Begin Object Class=\/Script\/UMG\./g);
    if (umgMatches && umgMatches.length >= 3) {
      const fromMode = _mode;
      _mode = 'widget';
      try { localStorage.setItem('nodelens_parse_mode', 'widget'); } catch (_) {}
      const sel = document.getElementById('parse-mode');
      if (sel) sel.value = 'widget';
      // Sync the sidebar tree highlight so the selected row matches the new mode
      document.querySelectorAll('#parse-mode-tree .tree-row').forEach(r =>
        r.classList.toggle('active', r.dataset.mode === 'widget'));
      // onParseModeChange updates the textarea placeholder + saves localStorage,
      // but we already saved above. Calling it keeps the placeholder fresh.
      try { onParseModeChange(); } catch (_) {}
      const toast = document.getElementById('toast');
      if (toast) {
        toast.textContent = `UMG widget data detected — switched to Widget Hierarchy mode`;
        toast.classList.add('show');
        setTimeout(() => { toast.classList.remove('show'); toast.textContent = 'Copied to clipboard!'; }, 3500);
      }
      dlog('INFO', `Auto-switched parse mode ${fromMode} → widget (${umgMatches.length} UMG blocks detected)`);
    }
  }
  if (_mode !== 'controlrig') {
    const crMatches = raw.match(/Begin Object Class=\/Script\/RigVMDeveloper\.RigVM(?:UnitNode|VariableNode|ParameterNode|DispatchNode|TemplateNode)\b/g);
    if (crMatches && crMatches.length >= 1) {
      const fromMode = _mode;
      _mode = 'controlrig';
      try { localStorage.setItem('nodelens_parse_mode', 'controlrig'); } catch (_) {}
      const sel = document.getElementById('parse-mode');
      if (sel) sel.value = 'controlrig';
      document.querySelectorAll('#parse-mode-tree .tree-row').forEach(r =>
        r.classList.toggle('active', r.dataset.mode === 'controlrig'));
      try { onParseModeChange(); } catch (_) {}
      const toast = document.getElementById('toast');
      if (toast) {
        toast.textContent = `Control Rig data detected — switched to Control Rig mode`;
        toast.classList.add('show');
        setTimeout(() => { toast.classList.remove('show'); toast.textContent = 'Copied to clipboard!'; }, 3500);
      }
      dlog('INFO', `Auto-switched parse mode ${fromMode} → controlrig (${crMatches.length} RigVM nodes detected)`);
    }
  }

  const lines = raw.split('\n').length;
  document.getElementById('input-stats').textContent = `${lines} lines`;
  dlog('INFO', `Parsing ${lines} lines (mode: ${_mode})...`);

  try {
    parsedData = (_mode === 'pcg') ? parsePCG(raw)
      : (_mode === 'material') ? parseMaterial(raw)
      : (_mode === 'controlrig') ? parseControlRig(raw)
      : (_mode === 'widget') ? parseWidget(raw)
      : parseBlueprint(raw);
    lastFailedBlocks = []; // Reset failed blocks
    _advancedPinsExpanded.clear(); // Advanced-pin toggles reset per parse
    _controlRigExpandedPins.clear();
    _controlRigCollapsedPins.clear();
    // Linked custom-function bodies are per-paste. If we don't clear them, a body
    // linked for the PREVIOUS graph silently rides along in THIS graph's AI payload
    // (generatePlainText appends every entry), contaminating an unrelated parse.
    for (const k of Object.keys(linkedFunctionBodies)) delete linkedFunctionBodies[k];
    if (typeof _resetGraphNav === 'function') _resetGraphNav(); // Drop any "stepped into function" state from the previous parse

    // If on a non-render tab, switch to Plain Text so user sees output
    if (currentMode === 'history' || currentMode === 'diff') {
      switchTab('plain');
    }

    // Widget mode is a static tree, not a graph — short-circuit the rest of
    // the post-parse pipeline (unparsed-block tracking, coverage, history).
    if (_mode === 'widget') {
      renderWidgetTree(parsedData);
      const flat = _flattenWidgetTree(parsedData.tree, 0, []);
      document.getElementById('input-stats').textContent = `${flat.length} widgets`;
      return;
    }

    // Identify blocks the regex parser missed. Count only blocks we WOULD have parsed —
    // skip bindings, sub-graph containers, and sub-graph children (those are intentional skips).
    const mode = getCurrentParseMode();
    // Enumerate the SAME top-level blocks the parser sees (depth-counting extractor),
    // not a naive split. The naive `split(/(?=Begin Object Class=)/)` chopped nested
    // children (function/macro/collapsed-graph inner nodes) out as if they were
    // top-level, and _isSkippableBlock only exempted EventGraph/AnimGraph nesting —
    // so children of other sub-graphs were falsely flagged "unparsed". _extractFullBlocks
    // keeps children inside their parent, eliminating those false positives.
    const allBlocks = _extractFullBlocks(raw);
    const parsedIds = new Set(parsedData.map(n => n.id));
    const failed = [];
    let expectedBlocks = 0;
    for (const block of allBlocks) {
      const classMatch = block.match(/Begin Object Class=([^\s]+)\s+Name="([^"]+)"/);
      if (!classMatch) continue;
      if (_isSkippableBlock(block, classMatch[1], mode)) continue;
      expectedBlocks++;
      const blockName = classMatch[2];
      if (!parsedIds.has(blockName)) {
        failed.push({ className: classMatch[1], name: blockName, raw: block.substring(0, 3000) });
      }
    }
    lastFailedBlocks = failed;
    _recordCoverageFailures(failed);
    _updateUnparsedChip();
    _updateCustomFnChip();

    renderOutput(parsedData);
    saveToHistory(raw, parsedData);
    _updatePtSizeHint();
    const ps = document.getElementById('parser-search');
    if (ps && currentMode !== 'history') ps.style.display = '';
    const psi = document.getElementById('parser-search-input');
    if (psi && psi.value.trim()) setTimeout(_parserSearchExec, 0);

    const parsedCount = parsedData.length;
    const missedCount = failed.length;
    const skippedCount = allBlocks.length - expectedBlocks;
    dlog('OK', `Parsed ${parsedCount}/${expectedBlocks} nodes, ${missedCount} missed (${skippedCount} non-node blocks ignored)`);

    // If regex parser missed blocks, point the user at the unparsed-blocks
    // inspector (⚠ chip). Raw blocks are still appended to the AI payload.
    if (missedCount > 0) {
      const output = document.getElementById('output');
      const notice = document.createElement('div');
      notice.className = 'ai-fallback-notice';
      notice.innerHTML = `<span>⚡ Parser got ${parsedCount}/${expectedBlocks} nodes. ${missedCount} unrecognized (${failed.map(f => f.className.split(/[./]/).pop()).join(', ')}) — click the <b>⚠ unparsed</b> chip to inspect the raw blocks. They are still included in the AI payload as-is.</span>`;
      output.prepend(notice);
    }
  } catch (e) {
    dlog('ERR', `Parse error: ${e.message}`);
    document.getElementById('output').innerHTML = `<div class="empty-state"><div class="empty-icon">⚠</div><p>Parse error: ${e.message}</p></div>`;
  }
}

// Plain Text detail toggle — when off, skips per-node "note:" and "default:" lines
// to keep the AI payload lean. Preference persists across sessions.
function _ptIncludeDetails() {
  const cb = document.getElementById('pt-include-details');
  if (cb) return cb.checked;
  try { return localStorage.getItem('nodelens_pt_include_details') !== '0'; }
  catch (_) { return true; }
}
function toggleIncludeNodeDetails() {
  const cb = document.getElementById('pt-include-details');
  if (!cb) return;
  try { localStorage.setItem('nodelens_pt_include_details', cb.checked ? '1' : '0'); } catch (_) {}
  plainText = '';  // invalidate cache so copy/save rebuild with the new flag
  if (currentMode === 'plain' && parsedData) renderOutput(parsedData);
  _updatePtSizeHint();
}

// "Use UE editor terms" — opt-in. When on, the plain text payload includes a
// short instruction telling the AI to use UE BP editor display names instead
// of NodeLens's internal K2Node_* class names when giving editing steps.
// Off by default so existing prompts are unchanged for users who don't need it.
function _ptUseUEEditorTerms() {
  const cb = document.getElementById('pt-ue-terms');
  if (cb) return cb.checked;
  try { return localStorage.getItem('nodelens_pt_ue_terms') === '1'; }
  catch (_) { return false; }
}
function toggleUseUEEditorTerms() {
  const cb = document.getElementById('pt-ue-terms');
  if (!cb) return;
  try { localStorage.setItem('nodelens_pt_ue_terms', cb.checked ? '1' : '0'); } catch (_) {}
  plainText = '';
  if (currentMode === 'plain' && parsedData) renderOutput(parsedData);
  _updatePtSizeHint();
}

// Live payload size indicator — shows estimated token count for the Plain Text
// payload (~4 chars/token heuristic). Updates on parse + toggle.
function _updatePtSizeHint() {
  const span = document.getElementById('pt-size-hint');
  if (!span) return;
  if (!parsedData || parsedData.length === 0) { span.textContent = ''; span.title = ''; return; }
  let text = plainText;
  if (!text) {
    const connections = buildConnections(parsedData);
    text = generatePlainText(parsedData, connections);
    plainText = text;
  }
  const chars = text.length;
  const lines = text ? text.split('\n').length : 0;
  const tokens = Math.ceil(chars / 4);
  // Show all three so toggling "node details" visibly moves the payload size
  // (tokens AND chars AND lines), not just the token estimate.
  span.textContent = `~${tokens.toLocaleString()} tok · ${chars.toLocaleString()} chars · ${lines.toLocaleString()} lines`;
  span.title = `${chars.toLocaleString()} chars · ${lines.toLocaleString()} lines · ~${tokens.toLocaleString()} tokens (rough estimate, 4 chars/token)`;
}

// If the user has selected a subset of nodes in Graph mode, return that
// subset + wiring between them — otherwise null (meaning: use full graph).
// Selection is the intended scoping mechanism for large graphs where only
// one subsystem matters for the AI payload.
// Show/hide the persistent "N unparsed" chip near output stats based on
// lastFailedBlocks. Called after every parse and tab switch.
function _updateUnparsedChip() {
  const chip = document.getElementById('parse-warning-chip');
  if (!chip) return;
  const n = lastFailedBlocks.length;
  if (n > 0) {
    chip.style.display = '';
    chip.textContent = `⚠ ${n} unparsed`;
  } else {
    chip.style.display = 'none';
  }
}

// ── Parser coverage tally ─────────────────────────────────────
// Cumulative count of parse failures per node-class, persisted to
// localStorage. Tells the user which parsers are worth writing next
// rather than guessing from the current paste only.
const COVERAGE_KEY = 'nodelens_parser_coverage_v1';

function _readCoverage() {
  try {
    const raw = localStorage.getItem(COVERAGE_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw);
    return (obj && typeof obj === 'object') ? obj : {};
  } catch (e) { return {}; }
}

function _writeCoverage(obj) {
  try { localStorage.setItem(COVERAGE_KEY, JSON.stringify(obj)); } catch (e) {}
}

// UE engine version the user is currently copying from. There's no reliable
// version marker inside T3D, so this is a manual toggle (sidebar) — flip it when
// you switch engines. Stamped onto every stored failure so we can tell whether
// failures cluster on a version (NodeLens was built against 5.7; 5.8's T3D differs).
const UE_VERSION_KEY = 'nodelens_ue_version';
function getUEVersion() {
  try { return localStorage.getItem(UE_VERSION_KEY) || '5.7'; } catch (_) { return '5.7'; }
}
function setUEVersion(v) {
  try { localStorage.setItem(UE_VERSION_KEY, v); } catch (_) {}
  dlog('INFO', `UE version set to ${v} (tags future parse failures)`);
}
// Reflect the persisted UE version in the sidebar selector on load.
document.addEventListener('DOMContentLoaded', () => {
  const sel = document.getElementById('ue-version');
  if (sel) sel.value = getUEVersion();
});

const _FAILURE_SAMPLE_CAP = 1500;   // chars per stored raw sample
const _FAILURE_SAMPLES_PER_CLASS = 3;

function _recordCoverageFailures(failed) {
  if (!failed || failed.length === 0) return;
  const cov = _readCoverage();
  const now = Date.now();
  const mode = getCurrentParseMode();
  const ueVersion = getUEVersion();
  for (const b of failed) {
    const cls = (b.className || '').split(/[./]/).pop() || 'Unknown';
    if (!cov[cls]) cov[cls] = { count: 0, firstSeen: now, lastSeen: 0, versions: {}, modes: {}, samples: [] };
    const e = cov[cls];
    e.count += 1;
    e.lastSeen = now;
    if (e.firstSeen === undefined) e.firstSeen = now;
    e.versions = e.versions || {}; e.versions[ueVersion] = (e.versions[ueVersion] || 0) + 1;
    e.modes = e.modes || {}; e.modes[mode] = (e.modes[mode] || 0) + 1;
    e.samples = e.samples || [];
    // Keep a few DISTINCT raw samples per class (not every occurrence) so the
    // store stays bounded but still carries enough real T3D to fix the parser.
    const raw = (b.raw || '').slice(0, _FAILURE_SAMPLE_CAP);
    const seen = e.samples.some(s => s.raw === raw);
    if (!seen && e.samples.length < _FAILURE_SAMPLES_PER_CLASS) {
      e.samples.push({ ts: now, mode, ueVersion, name: b.name || '', raw });
    }
  }
  _writeCoverage(cov);
}

// Dump the accumulated failure log (raw samples + version + mode + counts) so it
// can be reviewed out-of-browser. Uses the File System Access API save picker when
// available (so it can land straight in the repo folder), else a
// plain download. localStorage can't be read outside the browser, so this is the
// bridge that lets failures reach a code review.
async function exportFailureLog() {
  const cov = _readCoverage();
  const classes = Object.keys(cov);
  if (classes.length === 0) {
    alert('No parse failures recorded yet — nothing to export.');
    return;
  }
  const payload = {
    exportedAt: new Date().toISOString(),
    appVersion: (typeof NODELENS_VERSION !== 'undefined') ? NODELENS_VERSION : 'unknown',
    ueVersionCurrent: getUEVersion(),
    totalFailures: classes.reduce((s, c) => s + (cov[c].count || 0), 0),
    classCount: classes.length,
    failures: cov
  };
  const json = JSON.stringify(payload, null, 2);
  const stamp = new Date().toISOString().slice(0, 10);
  const suggested = `nodelens-failures-${stamp}.json`;
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: suggested,
        types: [{ description: 'NodeLens failure log', accept: { 'application/json': ['.json'] } }]
      });
      const w = await handle.createWritable();
      await w.write(json);
      await w.close();
      dlog('OK', `Exported failure log (${payload.totalFailures} failures, ${payload.classCount} classes)`);
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
      dlog('ERR', 'showSaveFilePicker: ' + e.message); // fall through to download
    }
  }
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = suggested;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  dlog('OK', `Downloaded failure log (${payload.totalFailures} failures) — keep it for a bug report`);
}

function clearCoverageTally() {
  if (!confirm('Reset the all-time parse-failure tally?')) return;
  _writeCoverage({});
  showUnparsedBlocks();  // re-render
}

function _renderCoverageSection() {
  const cov = _readCoverage();
  const entries = Object.entries(cov).sort((a, b) => b[1].count - a[1].count);
  if (entries.length === 0) {
    return `<div class="coverage-empty">No parse failures recorded yet. This tally grows as you paste blueprints — it tells you which node parsers are worth writing next.</div>`;
  }
  const total = entries.reduce((s, [, v]) => s + v.count, 0);
  let html = `<div class="coverage-header">All-time parse failures by node class <span class="coverage-total">(${total} across ${entries.length} classes)</span> <button class="coverage-clear" onclick="clearCoverageTally()">Reset</button></div>`;
  html += `<div class="coverage-list">`;
  const max = entries[0][1].count;
  for (const [cls, info] of entries) {
    const pct = Math.round((info.count / max) * 100);
    // Compact "5.7·5.8" version tag so a class that only fails on one engine is
    // obvious at a glance (the whole point of tagging failures with UE version).
    const vers = info.versions ? Object.keys(info.versions).sort().join('·') : '';
    const verTag = vers ? ` <span class="coverage-ver">${escapeHtml(vers)}</span>` : '';
    html += `<div class="coverage-row">
      <code class="coverage-class">${escapeHtml(cls)}</code>${verTag}
      <div class="coverage-bar-wrap"><div class="coverage-bar" style="width:${pct}%"></div></div>
      <span class="coverage-count">${info.count}</span>
    </div>`;
  }
  html += `</div>`;
  return html;
}

function showUnparsedBlocks() {
  const modal = document.getElementById('unparsed-modal');
  const list = document.getElementById('unparsed-list');
  if (!modal || !list) return;
  if (lastFailedBlocks.length === 0) {
    list.innerHTML = '<div class="unparsed-empty">No unparsed blocks in this paste — every Begin Object was recognized.</div>';
  } else {
    let html = '';
    for (const b of lastFailedBlocks) {
      const className = (b.className || '').split(/[./]/).pop();
      const preview = (b.raw || '').substring(0, 400);
      html += `<div class="unparsed-block">`;
      html += `<div class="unparsed-block-header"><code>${escapeHtml(className)}</code><span class="unparsed-block-name">${escapeHtml(b.name || '')}</span></div>`;
      html += `<pre class="unparsed-block-body">${escapeHtml(preview)}${b.raw && b.raw.length > 400 ? '\n…' : ''}</pre>`;
      html += `</div>`;
    }
    list.innerHTML = html;
  }
  // Coverage section renders underneath, independent of current paste state.
  const covEl = document.getElementById('coverage-section');
  if (covEl) covEl.innerHTML = _renderCoverageSection();
  modal.classList.add('open');
}

function closeUnparsedModal() {
  const modal = document.getElementById('unparsed-modal');
  if (modal) modal.classList.remove('open');
}

// ═══════════════════════════════════════════════════════════
//  LINKED FUNCTION BODIES (custom-function call → paste body separately)
// ═══════════════════════════════════════════════════════════
// When the user's BP calls a function defined in the same BP, UE's clipboard
// only includes the CALL SITE (a K2Node_CallFunction). The function's BODY
// lives in a separate graph and must be copy-pasted separately. NodeLens
// detects these calls (isCustomFunctionCall flag) and offers a modal where
// the user pastes each body. Bodies are stored in-memory keyed by function
// name and appended to the Plain Text payload as new sections so the AI sees
// the full picture without the user needing to manually concatenate pastes.
//
// Storage is session-only on purpose: cross-BP pollution would be confusing,
// and pastes are cheap to redo.
const linkedFunctionBodies = {};  // funcName → { plainText, nodeCount }

function _customFunctionCallNames() {
  if (!Array.isArray(parsedData)) return [];
  const seen = new Set();
  const names = [];
  for (const n of parsedData) {
    if (n.isCustomFunctionCall && n.functionReference && !seen.has(n.functionReference)) {
      seen.add(n.functionReference);
      names.push(n.functionReference);
    }
  }
  return names;
}

function _updateCustomFnChip() {
  const chip = document.getElementById('custom-fn-chip');
  if (!chip) return;
  const names = _customFunctionCallNames();
  if (names.length === 0) {
    chip.style.display = 'none';
    return;
  }
  chip.style.display = '';
  const linked = names.filter(n => linkedFunctionBodies[n]).length;
  chip.textContent = linked > 0
    ? `🔗 ${linked}/${names.length} custom fn`
    : `🔗 ${names.length} custom fn`;
}

function openLinkedBodies(focusFnName) {
  const modal = document.getElementById('linked-bodies-modal');
  if (!modal) return;
  _renderLinkedBodiesList();
  modal.classList.add('open');
  // If we were opened via a graph-view dblclick on a specific custom-fn node,
  // scroll that row into view and focus its textarea so the user can paste
  // immediately without hunting through the list.
  if (focusFnName) {
    requestAnimationFrame(() => {
      const list = document.getElementById('linked-bodies-list');
      if (!list) return;
      const row = list.querySelector(`.lb-row[data-fn="${CSS.escape(focusFnName)}"]`);
      if (row) {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const ta = row.querySelector('.lb-textarea');
        if (ta) ta.focus();
        row.classList.add('lb-row-flash');
        setTimeout(() => row.classList.remove('lb-row-flash'), 1200);
      }
    });
  }
}

// Attach a single dblclick listener on the graph canvas. Custom-fn nodes
// carry data-custom-fn="1" — double-clicking one opens the linked-bodies
// modal scrolled to that function so the user can paste its body inline,
// matching the muscle-memory of double-clicking a function call in UE5
// to enter the function's graph.
function _setupCustomFnDblClick() {
  const canvas = document.getElementById('gv-canvas');
  if (!canvas || canvas._customFnDblClickAttached) return;
  canvas.addEventListener('dblclick', (e) => {
    const node = e.target.closest('.gv-node[data-custom-fn="1"]');
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    const fnName = node.getAttribute('data-fn-ref');
    if (!fnName) return;
    // If the body has been linked, step INTO its graph (UE-style nav).
    // Otherwise open the modal so the user can paste the body first.
    if (linkedFunctionBodies[fnName] && Array.isArray(linkedFunctionBodies[fnName].nodes)) {
      stepIntoFunction(fnName);
    } else {
      openLinkedBodies(fnName);
    }
  });
  canvas._customFnDblClickAttached = true;
}

function closeLinkedBodies() {
  const modal = document.getElementById('linked-bodies-modal');
  if (modal) modal.classList.remove('open');
  // Invalidate plain text so next copy/save/AI rebuild includes any newly
  // linked bodies in the payload.
  plainText = '';
  if (currentMode === 'plain' && parsedData) renderOutput(parsedData);
  _updatePtSizeHint();
  _updateCustomFnChip();
}

function _renderLinkedBodiesList() {
  const list = document.getElementById('linked-bodies-list');
  const clearAllBtn = document.getElementById('btn-clear-linked-all');
  if (!list) return;
  const names = _customFunctionCallNames();
  if (names.length === 0) {
    list.innerHTML = '<div class="empty-state" style="padding:20px;"><p>No custom-function calls detected in the current paste.</p></div>';
    if (clearAllBtn) clearAllBtn.style.display = 'none';
    return;
  }
  list.innerHTML = names.map(name => {
    const linked = linkedFunctionBodies[name];
    const status = linked
      ? `<span class="lb-status ok">linked · ${linked.nodeCount} nodes</span>`
      : `<span class="lb-status">not linked</span>`;
    return `
      <div class="lb-row" data-fn="${escapeHtml(name)}">
        <div class="lb-row-head">
          <strong>${escapeHtml(name)}</strong>
          ${status}
          ${linked ? `<button class="btn-clear lb-clear-btn" onclick="clearLinkedBody('${escapeHtml(name).replace(/'/g, "\\'")}')">Clear</button>` : ''}
        </div>
        <textarea class="lb-textarea" id="lb-input-${escapeHtml(name)}" rows="6" placeholder="Open this function in UE (My Blueprint → double-click), select all nodes inside, Ctrl+C, paste here..."></textarea>
        <button class="btn-save lb-save-btn" onclick="saveLinkedBody('${escapeHtml(name).replace(/'/g, "\\'")}')">${linked ? 'Replace body' : 'Save body'}</button>
      </div>
    `;
  }).join('');
  if (clearAllBtn) {
    const anyLinked = names.some(n => linkedFunctionBodies[n]);
    clearAllBtn.style.display = anyLinked ? '' : 'none';
  }
}

function saveLinkedBody(funcName) {
  const ta = document.getElementById('lb-input-' + funcName);
  if (!ta) return;
  const raw = ta.value.trim();
  if (!raw) {
    alert('Paste the function body text first.');
    return;
  }
  try {
    const bodyNodes = parseBlueprint(raw);
    if (!Array.isArray(bodyNodes) || bodyNodes.length === 0) {
      alert('Could not parse any nodes from that paste. Make sure it is BP clipboard text from inside the function graph.');
      return;
    }
    const connections = buildConnections(bodyNodes);
    // Generate a Plain Text representation of just the body. We bypass the
    // top-level header (NodeLens / engine version) since that already lives
    // at the top of the main payload. Just call the same generator and strip
    // the leading header lines to keep things consistent.
    const fullText = generatePlainText(bodyNodes, connections);
    // Strip top "# NodeLens — ..." header + the "=== ... GRAPH ===" banner so
    // the inlined body reads as a sub-section, not a duplicate top-level doc.
    const stripped = fullText
      .replace(/^# NodeLens[^\n]*\n+/, '')
      .replace(/^=== [A-Z ]+ GRAPH ===\n+/, '');
    linkedFunctionBodies[funcName] = {
      rawText: raw,        // original paste, kept for re-parse if needed
      nodes: bodyNodes,    // parsed nodes — used by stepIntoFunction to render
                           // the body in the graph view (step-in navigation)
      plainText: stripped,
      nodeCount: bodyNodes.length
    };
    dlog('OK', `Linked body for '${funcName}' (${bodyNodes.length} nodes, ${stripped.length} chars)`);
    _renderLinkedBodiesList();
  } catch (e) {
    dlog('ERR', `Failed to parse linked body for '${funcName}': ${e.message}`);
    alert('Parse error: ' + e.message);
  }
}

function clearLinkedBody(funcName) {
  delete linkedFunctionBodies[funcName];
  _renderLinkedBodiesList();
}

function clearAllLinkedBodies() {
  for (const k of Object.keys(linkedFunctionBodies)) delete linkedFunctionBodies[k];
  _renderLinkedBodiesList();
}

// ═══════════════════════════════════════════════════════════
//  GRAPH NAVIGATION (step into / step out of function bodies)
// ═══════════════════════════════════════════════════════════
// Mirrors UE's "double-click a function call to enter its graph" muscle
// memory. When the user double-clicks a custom-fn node and that function
// has a linked body, we swap parsedData to the body's nodes and re-render.
// A breadcrumb bar shows the chain so the user can step back out.
//
// We swap parsedData (not just _graphViewData) so that downstream features
// like Copy for AI / Save .txt / Plain Text all reflect the
// graph the user is currently looking at — same as UE, where a copy from
// inside a function's graph copies that function's nodes, not the caller's.
const _graphNavStack = [];           // [{ nodes, view, label, plainText }]
let _currentGraphLabel = 'Event Graph';

function stepIntoFunction(funcName) {
  const body = linkedFunctionBodies[funcName];
  if (!body || !Array.isArray(body.nodes) || body.nodes.length === 0) {
    // No body linked yet — fall back to the modal so the user can paste it
    openLinkedBodies(funcName);
    return;
  }
  if (!Array.isArray(parsedData)) return;  // safety; widget kind has no graph view

  const vp = document.getElementById('graph-viewport');
  _graphNavStack.push({
    nodes: parsedData,
    view: (vp && vp._getView) ? vp._getView() : null,
    label: _currentGraphLabel,
    plainText: plainText
  });
  _currentGraphLabel = funcName;
  parsedData = body.nodes;
  plainText = '';  // invalidate cache so Copy/Save/AI rebuild from the new graph
  if (currentMode !== 'graph') switchTab('graph');
  renderGraphView(parsedData);
  _updateGraphBreadcrumb();
  dlog('INFO', `Stepped into function '${funcName}' (${body.nodes.length} nodes)`);
}

function stepOutOfFunction() {
  if (_graphNavStack.length === 0) return;
  const prev = _graphNavStack.pop();
  parsedData = prev.nodes;
  plainText = prev.plainText || '';
  _currentGraphLabel = prev.label || 'Event Graph';
  renderGraphView(parsedData);
  // _setView reads element dimensions, so wait one frame for the re-render
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const vp = document.getElementById('graph-viewport');
      if (vp && vp._setView && prev.view) vp._setView(prev.view);
    });
  });
  _updateGraphBreadcrumb();
  dlog('INFO', `Stepped out → '${_currentGraphLabel}'`);
}

function stepOutToRoot() {
  while (_graphNavStack.length > 1) _graphNavStack.pop();
  if (_graphNavStack.length === 1) stepOutOfFunction();
}

// Reset nav state when a fresh parse happens — the previous root is gone,
// keeping pointers to it would only confuse the breadcrumb and waste memory.
function _resetGraphNav() {
  _graphNavStack.length = 0;
  _currentGraphLabel = 'Event Graph';
  _updateGraphBreadcrumb();
}

function _updateGraphBreadcrumb() {
  let bar = document.getElementById('gv-breadcrumb');
  if (_graphNavStack.length === 0) {
    if (bar) bar.style.display = 'none';
    return;
  }
  // Build the full chain so the user can see how deep they've gone
  // (e.g. Event Graph › AppendDigit › ValidateInput).
  const chain = [..._graphNavStack.map(f => f.label), _currentGraphLabel];
  // Lazily create the bar if the graph view didn't include one yet.
  if (!bar) {
    const vp = document.getElementById('graph-viewport');
    if (!vp) return;
    bar = document.createElement('div');
    bar.id = 'gv-breadcrumb';
    bar.className = 'gv-breadcrumb';
    vp.appendChild(bar);
  }
  bar.style.display = '';
  // Render: each step except the current is clickable to jump back N levels.
  // Use HTML buttons so keyboard users can tab to them.
  const html = chain.map((label, i) => {
    const isCurrent = i === chain.length - 1;
    const stepsBack = chain.length - 1 - i;
    if (isCurrent) {
      return `<span class="gv-bc-current">${escapeHtml(label)}</span>`;
    }
    return `<button class="gv-bc-step" onclick="_stepBackBy(${stepsBack})" title="Step back to ${escapeHtml(label)}">${escapeHtml(label)}</button>`;
  }).join('<span class="gv-bc-sep">›</span>');
  bar.innerHTML = `<button class="gv-bc-back" onclick="stepOutOfFunction()" title="Step back one level (Esc)">← back</button>${html}`;
}

function _stepBackBy(n) {
  for (let i = 0; i < n; i++) stepOutOfFunction();
}

// Esc key steps out one level (when in the graph view + nav stack non-empty)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (_graphNavStack.length === 0) return;
  if (currentMode !== 'graph') return;
  // Don't hijack Esc when typing in any input/textarea/contenteditable
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  e.preventDefault();
  stepOutOfFunction();
});

function _updateSelectionIndicator() {
  const chip = document.getElementById('selection-chip');
  const btn = document.getElementById('btn-copy-main');
  if (!chip || !btn) return;
  const canvas = document.getElementById('gv-canvas');
  const count = canvas ? canvas.querySelectorAll('.gv-node.gv-selected').length : 0;
  if (count > 0 && currentMode === 'graph') {
    chip.style.display = '';
    chip.textContent = `${count} selected ✕`;
    btn.textContent = `⎘ Copy ${count} selected`;
  } else {
    chip.style.display = 'none';
    btn.textContent = '⎘ Copy for AI';
  }
}

function clearGraphSelection() {
  const canvas = document.getElementById('gv-canvas');
  if (!canvas) return;
  canvas.querySelectorAll('.gv-node.gv-selected').forEach(el => el.classList.remove('gv-selected'));
  _updateSelectionIndicator();
}

function _getSelectedSubset() {
  if (!parsedData || currentMode !== 'graph') return null;
  const canvas = document.getElementById('gv-canvas');
  if (!canvas) return null;
  const selectedIds = new Set();
  canvas.querySelectorAll('.gv-node.gv-selected').forEach(el => {
    if (el.dataset.nodeId) selectedIds.add(el.dataset.nodeId);
  });
  if (selectedIds.size === 0) return null;
  const nodes = parsedData.filter(n => selectedIds.has(n.id));
  return { nodes, count: selectedIds.size, total: parsedData.length };
}

function copyOutput() {
  const subset = _getSelectedSubset();
  let text;
  if (subset) {
    const conns = buildConnections(subset.nodes);
    text = `# Selection: ${subset.count} of ${subset.total} nodes\n` + generatePlainText(subset.nodes, conns);
  } else {
    if (!plainText) {
      if (parsedData) {
        const connections = buildConnections(parsedData);
        plainText = generatePlainText(parsedData, connections);
      } else return;
    }
    text = plainText;
  }

  navigator.clipboard.writeText(text).then(() => {
    const toast = document.getElementById('toast');
    toast.textContent = subset ? `Copied ${subset.count} selected nodes` : 'Copied to clipboard!';
    toast.classList.add('show');
    setTimeout(() => {
      toast.classList.remove('show');
      toast.textContent = 'Copied to clipboard!';
    }, 2000);
  });
}

function saveOutputAsTxt() {
  const subset = _getSelectedSubset();
  let text;
  if (subset) {
    const conns = buildConnections(subset.nodes);
    text = `# Selection: ${subset.count} of ${subset.total} nodes\n` + generatePlainText(subset.nodes, conns);
  } else {
    text = plainText;
    if (!text) {
      if (parsedData) {
        const connections = buildConnections(parsedData);
        text = generatePlainText(parsedData, connections);
      } else return;
    }
  }
  // Build filename from first graph title or default
  let fname = 'nodelens-output';
  if (parsedData && parsedData.length > 0) {
    const first = parsedData[0];
    const title = first.title || first.name || '';
    if (title) fname = 'nodelens-' + title.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 40);
  }
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fname + '.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

