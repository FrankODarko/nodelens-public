// ═══════════════════════════════════════════════════════════
//  ASSET INSPECTOR
// ═══════════════════════════════════════════════════════════

let inspectorMode = 'formatted';
let inspectorAIExplanation = '';    // cached AI Explain response (survives tab switches)
let inspectorAIPresetUsed = '';     // which preset produced inspectorAIExplanation
let inspectorRawText = '';
let inspectorParsed = null;
let inspectorChecked = { components: true, variables: true, details: true, graphs: true, assetProps: true, animPreview: true, animSettings: true, animAssets: true, hierarchy: true, solverStack: true, ikChains: true, opStack: true, ikDetails: true };
let inspectorBoneChecked = {};
let inspectorCompChecked = {};  // per-component detail checkboxes: { compName: true/false }
let inspectorVarChecked = {};   // per-variable checkboxes: { varName: true/false }
let inspectorLastFile = null;   // remember last loaded File for refresh (fallback)
let inspectorLastHandle = null; // FileSystemFileHandle (survives file replacement)
let inspectorLastFilename = ''; // last loaded file name (for messaging)
let inspectorSort = 'default';  // 'default' | 'alpha' | 'alpha-desc' | 'type'

function switchInspectorTab(mode) {
  inspectorMode = mode;
  document.getElementById('itab-formatted').classList.toggle('active', mode === 'formatted');
  document.getElementById('itab-ai').classList.toggle('active', mode === 'ai');
  const tabExplain = document.getElementById('itab-explain');
  if (tabExplain) tabExplain.classList.toggle('active', mode === 'explain');
  if (inspectorRawText) renderInspector(inspectorRawText);
}

const INSP_SCRIPT_PATH_KEY = 'nodelens_inspector_script_cmd';
const INSP_BROWSER_FLAG_KEY = 'nodelens_inspector_include_browser';

function _stripBrowserFlag(cmd) {
  return cmd.replace(/\s+--(?:no|skip)-browser\b/g, '').replace(/\s{2,}/g, ' ').trim();
}

function _applyBrowserFlag(cmd, include) {
  const stripped = _stripBrowserFlag(cmd);
  return include ? stripped : `${stripped} --no-browser`;
}

function _getIncludeBrowser() {
  const cb = document.getElementById('insp-include-browser');
  if (cb) return cb.checked;
  try { return localStorage.getItem(INSP_BROWSER_FLAG_KEY) !== '0'; } catch (e) { return true; }
}

function saveScriptPath() {
  const codeEl = document.getElementById('insp-script-cmd');
  if (!codeEl) return;
  // Store the command WITHOUT the flag so the flag-toggle stays authoritative.
  try { localStorage.setItem(INSP_SCRIPT_PATH_KEY, _stripBrowserFlag(codeEl.textContent)); } catch (e) {}
}

function restoreScriptPath() {
  const codeEl = document.getElementById('insp-script-cmd');
  if (!codeEl) return;
  const saved = localStorage.getItem(INSP_SCRIPT_PATH_KEY);
  if (saved) codeEl.textContent = saved;
  // Restore the include-browser checkbox state
  const cb = document.getElementById('insp-include-browser');
  if (cb) {
    try {
      const v = localStorage.getItem(INSP_BROWSER_FLAG_KEY);
      cb.checked = (v === null) ? true : (v !== '0');
    } catch (e) {}
  }
  _refreshScriptCmdDisplay();
}
document.addEventListener('DOMContentLoaded', restoreScriptPath);

function _refreshScriptCmdDisplay() {
  const codeEl = document.getElementById('insp-script-cmd');
  if (!codeEl) return;
  codeEl.textContent = _applyBrowserFlag(codeEl.textContent, _getIncludeBrowser());
}

function toggleIncludeBrowser() {
  const cb = document.getElementById('insp-include-browser');
  try { localStorage.setItem(INSP_BROWSER_FLAG_KEY, cb && cb.checked ? '1' : '0'); } catch (e) {}
  _refreshScriptCmdDisplay();
}

function toggleBoneDetail(name) {
  inspectorBoneChecked[name] = !inspectorBoneChecked[name];
  if (inspectorRawText) renderInspector(inspectorRawText);
}

function copyScript() {
  const codeEl = document.getElementById('insp-script-cmd') || document.querySelector('.script-box code');
  const raw = codeEl ? codeEl.textContent : 'py "path/to/asset_inspector.py"';
  const cmd = _applyBrowserFlag(raw, _getIncludeBrowser());
  navigator.clipboard.writeText(cmd).then(() => {
    const toast = document.getElementById('toast');
    toast.textContent = 'Script command copied!';
    toast.classList.add('show');
    setTimeout(() => { toast.classList.remove('show'); toast.textContent = 'Copied to clipboard!'; }, 2000);
  });
}

function clearInspector() {
  document.getElementById('inspector-preview').innerHTML = `<div class="empty-state" style="min-height:200px;"><div class="empty-icon">⬡</div><p>Waiting for output file...</p></div>`;
  document.getElementById('inspector-input-stats').textContent = '';
  document.getElementById('inspector-output-stats').textContent = '';
  document.getElementById('inspector-output').innerHTML = `<div class="empty-state"><div class="empty-icon">⬡</div><p>Load the inspector output file to see results here.</p></div>`;
  document.getElementById('load-status').textContent = '';
  document.getElementById('load-status').className = 'load-status';
  document.getElementById('insp-search-input').value = '';
  document.getElementById('insp-search-count').textContent = '';
  document.getElementById('btn-refresh').classList.remove('visible');
  document.getElementById('insp-sort').value = 'default';
  inspectorRawText = '';
  inspectorParsed = null;
  inspectorChecked = { components: true, variables: true, details: true, graphs: true, assetProps: true, animPreview: true, animSettings: true, animAssets: true, hierarchy: true, solverStack: true, ikChains: true, opStack: true, ikDetails: true };
  inspectorCompChecked = {};
  inspectorVarChecked = {};
  inspectorLastFile = null;
  inspectorLastHandle = null;
  inspectorLastFilename = '';
  inspectorAIExplanation = '';
  inspectorAIPresetUsed = '';
  inspectorSort = 'default';
}

function handleInspectorFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  inspectorLastFile = file;
  inspectorLastHandle = null;  // input-picker path — no durable handle
  inspectorLastFilename = file.name;
  loadInspectorFromFile(file);
  event.target.value = '';
}

// Use File System Access API when available — picks a FileSystemFileHandle
// that survives the Python script overwriting inspector_output.txt on disk.
// (file:// pages don't support this; we fall back to the <input type="file"> flow.)
async function openInspectorPicker() {
  if (window.showOpenFilePicker) {
    try {
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: 'Inspector output', accept: { 'text/plain': ['.txt'] } }],
        multiple: false
      });
      inspectorLastHandle = handle;
      inspectorLastFilename = handle.name;
      const file = await handle.getFile();
      inspectorLastFile = file;
      loadInspectorFromFile(file);
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
      dlog('ERR', 'showOpenFilePicker: ' + e.message);
      // Fall through to legacy picker
    }
  }
  document.getElementById('inspector-file-input').click();
}

function loadInspectorFromFile(file) {
  const status = document.getElementById('load-status');
  status.textContent = 'Loading...';
  status.className = 'load-status';

  const reader = new FileReader();
  reader.onload = function(e) {
    const raw = e.target.result.trim();
    if (!raw) {
      status.textContent = 'File is empty.';
      status.className = 'load-status error';
      return;
    }
    inspectorRawText = raw;
    const lines = raw.split('\n').length;
    document.getElementById('inspector-input-stats').textContent = `${lines} lines loaded`;
    status.textContent = `✓ Loaded ${file.name} (${lines} lines)`;
    status.className = 'load-status success';

    // Show refresh button
    document.getElementById('btn-refresh').classList.add('visible');

    // Show a preview in the left panel
    const preview = document.getElementById('inspector-preview');
    const previewText = raw.length > 800 ? raw.substring(0, 800) + '\n...' : raw;
    preview.textContent = previewText;

    renderInspector(raw);
  };
  reader.onerror = function() {
    status.textContent = 'Error reading file.';
    status.className = 'load-status error';
  };
  reader.readAsText(file);
}

async function refreshInspectorFile() {
  const status = document.getElementById('load-status');

  // Preferred path: durable FileSystemFileHandle re-reads from disk even after Python replaced the file
  if (inspectorLastHandle) {
    try {
      const file = await inspectorLastHandle.getFile();
      inspectorLastFile = file;
      loadInspectorFromFile(file);
      return;
    } catch (e) {
      dlog('ERR', 'Refresh via handle failed: ' + e.message);
    }
  }

  // Fallback: the stored File reference. If the UE script has replaced the file on disk,
  // the browser typically invalidates this handle — so we detect the read error and auto-reopen the picker.
  if (inspectorLastFile) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const raw = (e.target.result || '').trim();
      if (!raw) {
        status.textContent = '✗ Refresh: file is empty. Re-opening picker...';
        status.className = 'load-status error';
        setTimeout(openInspectorPicker, 400);
        return;
      }
      // Manually replay the success path so we don't reload the potentially-stale file twice
      inspectorRawText = raw;
      const lines = raw.split('\n').length;
      document.getElementById('inspector-input-stats').textContent = `${lines} lines loaded`;
      status.textContent = `✓ Refreshed ${inspectorLastFilename || 'file'} (${lines} lines)`;
      status.className = 'load-status success';
      document.getElementById('btn-refresh').classList.add('visible');
      const preview = document.getElementById('inspector-preview');
      preview.textContent = raw.length > 800 ? raw.substring(0, 800) + '\n...' : raw;
      renderInspector(raw);
    };
    reader.onerror = () => {
      status.textContent = '✗ The file was replaced on disk — please pick it again.';
      status.className = 'load-status error';
      setTimeout(openInspectorPicker, 500);
    };
    try {
      reader.readAsText(inspectorLastFile);
    } catch (e) {
      status.textContent = '✗ Cannot re-read file — please pick it again.';
      status.className = 'load-status error';
      setTimeout(openInspectorPicker, 500);
    }
    return;
  }

  status.textContent = 'Please load the file first.';
  status.className = 'load-status error';
}

function toggleInspectorSection(sectionId) {
  const el = document.getElementById('insp-sec-' + sectionId);
  if (el) el.classList.toggle('collapsed');
}

function onInspectorCheck(sectionKey, checkbox) {
  inspectorChecked[sectionKey] = checkbox.checked;
  // If in AI mode, re-render to update the text
  if (inspectorMode === 'ai') renderInspector(inspectorRawText);
}

function onInspectorSort() {
  inspectorSort = document.getElementById('insp-sort').value;
  if (inspectorRawText) renderInspector(inspectorRawText);
}

function sortComponents(components, details) {
  // Make a shallow copy so we don't mutate the parsed data
  let sorted = [...components];
  if (inspectorSort === 'default') return sorted;
  // When sorting, strip depth so the list is flat (hierarchy doesn't apply)
  sorted = sorted.map(c => ({...c, depth: 0}));
  if (inspectorSort === 'alpha') {
    sorted.sort((a, b) => a.name.localeCompare(b.name));
  } else if (inspectorSort === 'alpha-desc') {
    sorted.sort((a, b) => b.name.localeCompare(a.name));
  } else if (inspectorSort === 'type') {
    sorted.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  }
  return sorted;
}

function renderInspector(raw) {
  const output = document.getElementById('inspector-output');
  output.style.overflow = '';
  output.style.padding = '';

  const parsed = parseInspectorText(raw);
  inspectorParsed = parsed;

  if (inspectorMode === 'ai') {
    renderInspectorAI(parsed, output);
    return;
  }
  if (inspectorMode === 'explain') {
    renderInspectorExplain(output);
    return;
  }

  // ── Formatted view ──
  let html = '';

  // Asset header
  if (parsed.name) html += `<div class="insp-meta"><span class="label">Asset: </span><span class="value">${escapeHtml(parsed.name)}</span></div>`;
  if (parsed.assetClass) html += `<div class="insp-meta"><span class="label">Class: </span><span class="value">${escapeHtml(parsed.assetClass)}</span></div>`;
  if (parsed.path) html += `<div class="insp-meta" style="margin-bottom:16px;"><span class="label">Path: </span><span class="value" style="font-size:10px;color:var(--muted)">${escapeHtml(parsed.path)}</span></div>`;
  if (parsed.parent) html += `<div class="insp-meta"><span class="label">Parent Class: </span><span class="value">${escapeHtml(parsed.parent)}</span></div>`;
  if (parsed.kind) html += `<div class="insp-meta" style="margin-bottom:16px;"><span class="label">Kind: </span><span class="value" style="color:#78d6ff;">${escapeHtml(parsed.kind)}</span></div>`;

  // Anim Preview / Skeleton (AnimBP only)
  if (parsed.animPreview.length > 0) {
    html += buildCollapsibleSection('animPreview', `Anim Preview &amp; Skeleton (${parsed.animPreview.length})`, parsed.animPreview.length, () => {
      let inner = '';
      for (const p of parsed.animPreview) {
        inner += `<div class="insp-detail-prop"><span class="prop-name">${escapeHtml(p.key)}</span> = <span class="prop-val">${escapeHtml(p.val)}</span></div>`;
      }
      return inner;
    });
  }

  // Hierarchy (IK Rig / IK Retargeter)
  if (parsed.hierarchy.length > 0 || parsed.hierarchyNote) {
    const boneCount = parsed.hierarchy.filter(r => !r.isLabel).length;
    html += buildCollapsibleSection('hierarchy', `Hierarchy (${boneCount} bones)`, boneCount, () => {
      let inner = '<div class="insp-defaults-note">ⓘ Rig Element ↔ Retarget Chain pairing, as shown in the UE5 panel</div>';
      if (parsed.hierarchyNote) {
        inner += `<div class="insp-detail-prop" style="color:var(--muted);font-style:italic">${escapeHtml(parsed.hierarchyNote)}</div>`;
      }
      inner += '<div class="insp-hierarchy-grid">';
      for (const row of parsed.hierarchy) {
        if (row.isLabel) {
          inner += `<div class="insp-hierarchy-label">${escapeHtml(row.name)}</div>`;
          continue;
        }
        const pad = (row.depth || 0) * 14;
        inner += `<div class="insp-hierarchy-row" style="padding-left:${pad}px">`;
        inner += `<span class="insp-hierarchy-bone">${escapeHtml(row.name)}</span>`;
        if (row.chain) inner += `<span class="insp-hierarchy-chain">${escapeHtml(row.chain)}</span>`;
        else inner += `<span class="insp-hierarchy-chain insp-hierarchy-empty">—</span>`;
        inner += `</div>`;
      }
      inner += '</div>';
      return inner;
    });
  }

  // Solver Stack (IK Rig)
  if (parsed.solverStack.length > 0) {
    html += buildCollapsibleSection('solverStack', `Solver Stack (${parsed.solverStack.length})`, parsed.solverStack.length, () => {
      let inner = '';
      for (const s of parsed.solverStack) {
        inner += `<div class="insp-graph-item">`;
        inner += `<span class="insp-graph-name">${s.index} — ${escapeHtml(s.label)}</span>`;
        if (s.cls) inner += `<span class="insp-graph-type">${escapeHtml(s.cls)}</span>`;
        inner += `</div>`;
      }
      return inner;
    });
  }

  // IK Retargeting — chains table
  if (parsed.ikChains.length > 0) {
    html += buildCollapsibleSection('ikChains', `IK Retargeting (${parsed.ikChains.length} chains)`, parsed.ikChains.length, () => {
      let inner = '<div class="insp-defaults-note">ⓘ Chain Name · Start Bone · End Bone · IK Goal</div>';
      inner += '<div class="insp-chains-table">';
      inner += `<div class="insp-chains-head"><span>Chain</span><span>Start</span><span>End</span><span>Goal</span></div>`;
      for (const c of parsed.ikChains) {
        inner += `<div class="insp-chains-row">`;
        inner += `<span class="insp-chain-name">${escapeHtml(c.name)}</span>`;
        inner += `<span>${escapeHtml(c.start || '—')}</span>`;
        inner += `<span>${escapeHtml(c.end || '—')}</span>`;
        inner += `<span class="insp-chain-goal">${escapeHtml(c.goal || 'None')}</span>`;
        inner += `</div>`;
      }
      inner += '</div>';
      return inner;
    });
  }

  // Op Stack (IK Retargeter)
  if (parsed.opStack.length > 0) {
    html += buildCollapsibleSection('opStack', `Op Stack (${parsed.opStack.length})`, parsed.opStack.length, () => {
      let inner = '';
      for (const op of parsed.opStack) {
        inner += `<div class="insp-graph-item"><span class="insp-graph-name">${op.index} — ${escapeHtml(op.cls)}</span></div>`;
      }
      return inner;
    });
  }

  // Preview Settings (AnimBP only; UE5 Preview Settings panel, non-defaults only)
  if (parsed.animSettings.length > 0 || parsed.animSettingsAllDefault) {
    const count = parsed.animSettings.length;
    const title = count > 0
      ? `Preview Settings — ${count} override${count === 1 ? '' : 's'}`
      : `Preview Settings — all defaults`;
    html += buildCollapsibleSection('animSettings', title, count, () => {
      if (count === 0) {
        return '<div class="insp-defaults-note">ⓘ Every Preview Settings field is at its default value.</div>';
      }
      let inner = '<div class="insp-defaults-note">ⓘ Only non-default Preview Settings fields are shown</div>';
      for (const p of parsed.animSettings) {
        inner += `<div class="insp-detail-prop"><span class="prop-name">${escapeHtml(p.key)}</span> = <span class="prop-val">${escapeHtml(p.val)}</span></div>`;
      }
      return inner;
    });
  }

  // Asset Browser (skeleton-compatible animations, AnimBP only)
  const animAssetTypes = Object.keys(parsed.animAssets);
  if (animAssetTypes.length > 0) {
    const total = animAssetTypes.reduce((s, k) => s + parsed.animAssets[k].length, 0);
    html += buildCollapsibleSection('animAssets', `Asset Browser — Compatible Animations (${total})`, total, () => {
      let inner = '';
      for (const cls of animAssetTypes.sort()) {
        const names = parsed.animAssets[cls];
        inner += `<div class="insp-asset-bucket"><div class="insp-asset-bucket-header">${escapeHtml(cls)} <span class="insp-asset-bucket-count">${names.length}</span></div>`;
        for (const n of names) {
          inner += `<div class="insp-asset-item">${escapeHtml(n)}</div>`;
        }
        inner += `</div>`;
      }
      return inner;
    });
  }

  // IK Rig / Retargeter Details (per-solver, per-chain, per-bone, per-op blocks)
  if (parsed.ikDetails.length > 0) {
    const total = parsed.ikDetails.reduce((s, d) => s + (d.props ? d.props.length : 0), 0);
    const boneCount = parsed.ikDetails.filter(d => d.kind === 'bone').length;
    const headerLabel = boneCount > 0
      ? `IK Details (${parsed.ikDetails.length} blocks, ${total} props, ${boneCount} bones collapsed)`
      : `IK Details (${parsed.ikDetails.length} blocks, ${total} props)`;
    html += buildCollapsibleSection('ikDetails', headerLabel, total, () => {
      let inner = '<div class="insp-defaults-note">ⓘ Only non-default property values are shown. Tick a bone to include + expand it.</div>';
      for (let i = 0; i < parsed.ikDetails.length; i++) {
        const d = parsed.ikDetails[i];
        const isBone = d.kind === 'bone';
        inner += `<div class="insp-detail-block${isBone ? ' insp-bone-block' : ''}">`;
        if (isBone) {
          const checked = !!(inspectorBoneChecked && inspectorBoneChecked[d.name]);
          inner += `<label class="insp-detail-header insp-bone-header">`;
          inner += `<input type="checkbox" data-bone="${escapeHtml(d.name)}" ${checked ? 'checked' : ''} onchange="toggleBoneDetail('${escapeHtml(d.name).replace(/'/g, "\\'")}')">`;
          inner += ` <span>${escapeHtml(d.name)}</span>`;
          inner += `</label>`;
          if (checked) {
            inner += `<div class="insp-bone-body">`;
            if (d.props && d.props.length > 0) {
              for (const p of d.props) {
                inner += `<div class="insp-detail-prop"><span class="prop-name">${escapeHtml(p.key)}</span> = <span class="prop-val">${escapeHtml(p.val)}</span></div>`;
              }
            } else {
              inner += `<div class="insp-detail-prop" style="color:var(--muted);font-style:italic">(no overrides)</div>`;
            }
            inner += `</div>`;
          }
        } else {
          inner += `<div class="insp-detail-header">${escapeHtml(d.name)}${d.type ? ` <span style="color:var(--muted);font-size:10px">(${escapeHtml(d.type)})</span>` : ''}</div>`;
          if (d.props && d.props.length > 0) {
            for (const p of d.props) {
              inner += `<div class="insp-detail-prop"><span class="prop-name">${escapeHtml(p.key)}</span> = <span class="prop-val">${escapeHtml(p.val)}</span></div>`;
            }
          } else {
            inner += `<div class="insp-detail-prop" style="color:var(--muted);font-style:italic">(all default values)</div>`;
          }
        }
        inner += `</div>`;
      }
      return inner;
    });
  }

  // Components — with inline expandable details
  if (parsed.components.length > 0) {
    // Build a lookup: component name → detail data
    const detailMap = {};
    for (const d of parsed.details) {
      detailMap[d.name] = d;
    }

    const sortedComps = sortComponents(parsed.components, parsed.details);

    html += buildCollapsibleSection('components', `Components (${parsed.components.length})`, parsed.components.length, () => {
      let inner = '<div class="insp-defaults-note">ⓘ Only non-default property values are shown when expanded</div>';
      let dividerInserted = false;
      for (let ci = 0; ci < sortedComps.length; ci++) {
        const c = sortedComps[ci];
        const detail = detailMap[c.name];
        const propCount = detail ? detail.props.length : 0;
        const compKey = 'c' + ci;
        const depth = c.depth || 0;
        const depthStyle = depth > 0 ? ` style="margin-left:${depth * 20}px; border-left: 1px solid var(--border); padding-left: 8px;"` : '';

        // Visual separator between scene (attached) and non-scene (actor) components
        if (c.isNonScene && !dividerInserted) {
          inner += '<div class="insp-comp-divider"><span>non-scene components</span></div>';
          dividerInserted = true;
        }

        inner += `<div class="insp-component" id="insp-comp-${compKey}"${depthStyle}>`;
        inner += `<div class="insp-comp-row" onclick="toggleCompDetail('${compKey}')">`;
        inner += `<span class="insp-comp-chevron">▶</span>`;
        inner += `<input type="checkbox" class="insp-comp-check" ${inspectorCompChecked[c.name] ? 'checked' : ''} onclick="event.stopPropagation(); onCompCheck('${escapeHtml(c.name)}', this)" title="Include details in AI copy">`;
        inner += `<span class="insp-comp-name">${escapeHtml(c.name)}</span>`;
        inner += `<span class="insp-comp-type">${escapeHtml(c.type)}</span>`;
        if (c.origin) inner += `<span class="insp-origin-tag ${c.origin.toLowerCase()}">${c.origin}</span>`;
        if (propCount > 0) inner += `<span class="insp-comp-detail-count">${propCount} props</span>`;
        else inner += `<span class="insp-comp-detail-count" style="font-style:italic">defaults</span>`;
        inner += `</div>`;

        // Inline detail panel
        inner += `<div class="insp-comp-details">`;
        if (detail && detail.props.length > 0) {
          for (const p of detail.props) {
            inner += `<div class="insp-detail-prop"><span class="prop-name">${escapeHtml(p.key)}</span> = <span class="prop-val">${escapeHtml(p.val)}</span></div>`;
          }
        } else {
          inner += `<div class="insp-detail-prop" style="color:var(--muted);font-style:italic">(all default values)</div>`;
        }
        inner += `</div>`;
        inner += `</div>`;
      }
      return inner;
    });
  }

  // Variables — each gets a checkbox controlling whether its value ships to AI copy
  if (parsed.variables.length > 0) {
    // Seed default state: all variables start checked
    for (const v of parsed.variables) {
      if (!(v.name in inspectorVarChecked)) inspectorVarChecked[v.name] = true;
    }
    html += buildCollapsibleSection('variables', `Variables (${parsed.variables.length})`, parsed.variables.length, () => {
      let inner = '<div class="insp-defaults-note">ⓘ Name &amp; type always shown — tick to include type/value in AI copy; click row to peek at the value</div>';
      for (let vi = 0; vi < parsed.variables.length; vi++) {
        const v = parsed.variables[vi];
        const varKey = 'v' + vi;
        const checked = inspectorVarChecked[v.name] ? 'checked' : '';
        const hasValue = !!v.value;
        inner += `<div class="insp-component" id="insp-var-${varKey}">`;
        inner += `<div class="insp-comp-row" onclick="toggleVarDetail('${varKey}')">`;
        inner += hasValue ? `<span class="insp-comp-chevron">▶</span>` : `<span class="insp-comp-chevron" style="visibility:hidden">▶</span>`;
        inner += `<input type="checkbox" class="insp-comp-check" ${checked} onclick="event.stopPropagation(); onVarCheck('${escapeHtml(v.name)}', this)" title="Include this variable's type/value in AI copy">`;
        inner += `<span class="insp-comp-name">${escapeHtml(v.name)}</span>`;
        if (v.type) inner += `<span class="insp-comp-type">${escapeHtml(v.type)}</span>`;
        if (hasValue) inner += `<span class="insp-comp-detail-count">value</span>`;
        else inner += `<span class="insp-comp-detail-count" style="font-style:italic">no value</span>`;
        inner += `</div>`;
        inner += `<div class="insp-comp-details">`;
        if (hasValue) {
          inner += `<div class="insp-detail-prop"><span class="prop-name">value</span> = <span class="prop-val">${escapeHtml(v.value)}</span></div>`;
        } else {
          inner += `<div class="insp-detail-prop" style="color:var(--muted);font-style:italic">(no value captured)</div>`;
        }
        inner += `</div>`;
        inner += `</div>`;
      }
      return inner;
    });
  }

  // Graphs & Functions
  if (parsed.graphs.length > 0 || parsed.functions.length > 0) {
    const count = parsed.graphs.length + parsed.functions.length;
    html += buildCollapsibleSection('graphs', `Graphs & Functions`, count, () => {
      let inner = '';
      for (const g of parsed.graphs) {
        inner += `<div class="insp-graph-item"><span class="insp-graph-name">${escapeHtml(g.name)}</span><span class="insp-graph-type">${escapeHtml(g.type)}</span></div>`;
      }
      for (const f of parsed.functions) {
        inner += `<div class="insp-graph-item"><span class="insp-graph-name">${escapeHtml(f.name)}</span><span class="insp-graph-type">${escapeHtml(f.type)}</span></div>`;
      }
      return inner;
    });
  }

  // Generic asset section
  if (parsed.assetProps.length > 0) {
    html += buildCollapsibleSection('assetProps', `Asset Properties`, parsed.assetProps.length, () => {
      let inner = '';
      for (const p of parsed.assetProps) {
        inner += `<div class="insp-detail-prop"><span class="prop-name">${escapeHtml(p.key)}</span> = <span class="prop-val">${escapeHtml(p.val)}</span></div>`;
      }
      return inner;
    });
  }

  if (!html) html = `<div class="empty-state"><div class="empty-icon">⚠</div><p>Could not parse the output. Make sure the file is valid inspector_output.txt.</p></div>`;

  output.innerHTML = html;
  document.getElementById('inspector-output-stats').textContent = `${parsed.components.length} components · ${parsed.variables.length} variables`;
}

function buildCollapsibleSection(key, title, count, buildContent) {
  const checked = inspectorChecked[key] ? 'checked' : '';
  return `<div class="insp-section" id="insp-sec-${key}">
    <div class="insp-section-header" onclick="toggleInspectorSection('${key}')">
      <span class="insp-chevron">▼</span>
      <input type="checkbox" class="insp-check" ${checked} onclick="event.stopPropagation(); onInspectorCheck('${key}', this)" title="Include in AI copy">
      <span class="insp-section-label">${title}</span>
      <span class="insp-section-count">${count}</span>
    </div>
    <div class="insp-section-body">${buildContent()}</div>
  </div>`;
}

function toggleCompDetail(compKey) {
  const el = document.getElementById('insp-comp-' + compKey);
  if (el) el.classList.toggle('expanded');
}

function toggleVarDetail(varKey) {
  const el = document.getElementById('insp-var-' + varKey);
  if (el) el.classList.toggle('expanded');
}

function onCompCheck(compName, checkbox) {
  inspectorCompChecked[compName] = checkbox.checked;
  if (inspectorMode === 'ai') renderInspector(inspectorRawText);
}

function onVarCheck(varName, checkbox) {
  inspectorVarChecked[varName] = checkbox.checked;
  if (inspectorMode === 'ai') renderInspector(inspectorRawText);
}

const INSPECTOR_AI_PROMPTS = {
  explain: {
    label: 'Explain this asset',
    body: `You are a senior Unreal Engine 5 engineer reviewing an asset for a teammate.
Produce a concise explanation with these sections in plain markdown:
- **Purpose** — one sentence describing what this asset is.
- **Key components** — bullet the 3-6 most important components and what each contributes.
- **Notable settings** — any non-default property values worth flagging (performance, collision, physics, etc.).
- **Potential concerns** — anything that looks unusual, risky, or likely a bug.
Be direct. Skip hedging. Do not restate the input.`
  },
  optimize: {
    label: 'Optimize for performance',
    body: `You are a senior UE5 performance engineer. Review this asset specifically for performance.
Output plain markdown with these sections:
- **Cost hotspots** — which components/settings are the most expensive at runtime, and why.
- **Concrete wins** — specific changes (with property names + values) that would reduce cost. Cite the exact property each time.
- **Keep as-is** — settings that look cheap/correct so the teammate doesn't "fix" them by mistake.
Ignore gameplay design; focus only on perf (tick, physics, ray tracing, reflection captures, decals, overlap events, etc.).`
  },
  naming: {
    label: 'Critique variable naming',
    body: `You are a code-review bot focused on variable naming quality.
Review ONLY the variables list. For each name that is unclear, cryptic, inconsistent, or violates UE Blueprint conventions, output:
- **\`current_name\`** → suggested_name — one-line reason.
Ignore anything that is already well-named. If the list is entirely clean, say so in one sentence and stop.
Do not comment on components, settings, or gameplay.`
  },
  redundancy: {
    label: 'Find redundant properties',
    body: `You are a UE5 editor specialist. Scan the property dumps for redundant or duplicate data.
In UE5 some fields alias each other (e.g. \`relative_location\` vs \`relative_translation\`, \`skeletal_mesh\` vs \`skeletal_mesh_asset\` vs \`skinned_asset\`, \`capsule_height\` vs \`capsule_half_height\`).
Output:
- **Redundant pairs** — list each pair/triple with the property names and the component they live on.
- **Data mismatches** — cases where supposedly-equivalent properties actually disagree.
Skip anything that is not redundant.`
  },
  cpp: {
    label: 'Translate to C++',
    body: `You are a senior C++ programmer who specializes in Unreal Engine.
A teammate has a Blueprint or asset and wants to know how to implement the same logic/structure in C++.
Produce a concise C++ code outline with these sections in markdown:
- **Class declaration** — \`UCLASS()\` with appropriate flags based on the asset type.
- **Key properties** — the member variables (\`UPROPERTY()\`) that correspond to Blueprint components and variables.
- **Constructor + BeginPlay** — any runtime setup from the Blueprint graphs/initialization.
- **Core methods** — the main functions the Blueprint implements, as skeletal C++ signatures.
- **Notes** — any APIs, plugins, or Blueprint-specific behavior that doesn't map 1:1 to C++.
Generate pseudocode, not production code. Do not implement entire functions. Focus on structure and naming.`
  },
  teach: {
    label: 'Explain for a beginner',
    body: `You are a patient UE5 tutor. The reader has never opened this project before.
Write 2-3 short paragraphs in plain English — no jargon unless you define it.
Describe what this asset is, what it does in the game, and how the major components fit together.
Do not use bullet points or code fences.`
  }
};

function renderInspectorExplain(output) {
  const presetLabel = INSPECTOR_AI_PROMPTS[inspectorAIPresetUsed]?.label || '';
  if (!inspectorAIExplanation) {
    output.innerHTML = `<div class="empty-state">
      <div class="empty-icon">🔮</div>
      <p>No AI response yet. Pick a mode above and click <strong>Ask AI</strong> to generate one.<br>
      The response will appear here and persist across tab switches.</p>
    </div>`;
    document.getElementById('inspector-output-stats').textContent = '';
    return;
  }
  output.innerHTML = `<div class="insp-ai-explain">
    <div class="insp-ai-explain-header">
      <span>🔮 ${escapeHtml(presetLabel || 'AI Response')}</span>
      <button class="btn-copy-sm" onclick="copyInspectorAIExplain()">⎘ Copy</button>
    </div>
    <div class="insp-ai-explain-body"></div>
  </div>`;
  output.querySelector('.insp-ai-explain-body').textContent = inspectorAIExplanation;
  document.getElementById('inspector-output-stats').textContent = `${inspectorAIExplanation.length} chars`;
}

function copyInspectorAIExplain() {
  if (!inspectorAIExplanation) return;
  navigator.clipboard.writeText(inspectorAIExplanation).then(() => {
    const toast = document.getElementById('toast');
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2000);
  });
}

async function runInspectorExplain() {
  if (!inspectorParsed) {
    alert('Load an inspector file first.');
    return;
  }
  const btn = document.getElementById('btn-insp-explain');
  const presetSel = document.getElementById('insp-ai-preset');
  const preset = presetSel ? presetSel.value : 'explain';
  const spec = INSPECTOR_AI_PROMPTS[preset] || INSPECTOR_AI_PROMPTS.explain;

  const payload = buildAIText(inspectorParsed);
  if (!payload.trim()) {
    alert('Nothing selected — check at least one section in the Formatted tab.');
    return;
  }

  // Switch to the AI tab immediately so the user sees we're working
  switchInspectorTab('explain');
  const output = document.getElementById('inspector-output');
  const provider = getAIProvider();
  const providerName = provider === 'copy' ? 'copy mode' : (provider === 'openai' ? 'ChatGPT' : provider === 'anthropic' ? 'Claude' : 'Gemini');
  output.innerHTML = `<div class="empty-state"><div class="empty-icon">⏳</div><p>Asking ${providerName} (${escapeHtml(spec.label)})...</p></div>`;

  btn.disabled = true;
  const origLabel = btn.textContent;
  btn.textContent = '⏳ Thinking...';

  const prompt = `${spec.body}\n\n=== ASSET DUMP ===\n${payload}`;

  try {
    dlog('API', `inspector AI (${preset}) → sending ${payload.length} chars`);
    const result = await callAI(prompt);
    inspectorAIExplanation = result;
    inspectorAIPresetUsed = preset;
    renderInspectorExplain(output);
  } catch (e) {
    dlog('ERR', `inspector AI (${preset}) failed: ${e.message}`);
    output.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠</div><p>AI request failed: ${escapeHtml(e.message)}</p></div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = origLabel;
  }
}

function buildAIText(parsed) {
  let text = '';

  // Always include asset header
  if (parsed.name) text += `ASSET: ${parsed.name}\n`;
  if (parsed.assetClass) text += `CLASS: ${parsed.assetClass}\n`;
  if (parsed.path) text += `PATH: ${parsed.path}\n`;
  if (parsed.parent) text += `Parent Class: ${parsed.parent}\n`;
  if (parsed.kind) text += `Kind: ${parsed.kind}\n`;
  if (text) text += '\n';

  if (inspectorChecked.animPreview && parsed.animPreview.length > 0) {
    text += `── ANIM PREVIEW / SKELETON ──\n`;
    for (const p of parsed.animPreview) text += `  ${p.key}: ${p.val}\n`;
    text += '\n';
  }
  if (inspectorChecked.hierarchy && (parsed.hierarchy.length > 0 || parsed.hierarchyNote)) {
    text += `── HIERARCHY ──\n`;
    if (parsed.hierarchyNote) text += `  ${parsed.hierarchyNote}\n`;
    for (const row of parsed.hierarchy) {
      if (row.isLabel) { text += `  ${row.name}\n`; continue; }
      const indent = '  ' + '  '.repeat(row.depth || 0);
      const chain = row.chain ? `    ${row.chain}` : '';
      text += `${indent}${row.name}${chain}\n`;
    }
    text += '\n';
  }
  if (inspectorChecked.solverStack && parsed.solverStack.length > 0) {
    text += `── SOLVER STACK (${parsed.solverStack.length}) ──\n`;
    for (const s of parsed.solverStack) text += `  ${s.index} - ${s.label}${s.cls ? `  (${s.cls})` : ''}\n`;
    text += '\n';
  }
  if (inspectorChecked.ikChains && parsed.ikChains.length > 0) {
    text += `── IK RETARGETING (${parsed.ikChains.length} chains) ──\n`;
    text += `  ${'Chain'.padEnd(20)} ${'Start'.padEnd(20)} ${'End'.padEnd(20)} Goal\n`;
    for (const c of parsed.ikChains) {
      text += `  ${(c.name||'').padEnd(20)} ${(c.start||'').padEnd(20)} ${(c.end||'').padEnd(20)} ${c.goal||''}\n`;
    }
    text += '\n';
  }
  if (inspectorChecked.opStack && parsed.opStack.length > 0) {
    text += `── OP STACK (${parsed.opStack.length}) ──\n`;
    for (const op of parsed.opStack) text += `  ${op.index} - ${op.cls}\n`;
    text += '\n';
  }
  if (inspectorChecked.animSettings && (parsed.animSettings.length > 0 || parsed.animSettingsAllDefault)) {
    text += `── PREVIEW SETTINGS ──\n`;
    if (parsed.animSettings.length === 0) {
      text += `  (all default values)\n`;
    } else {
      text += `  (only non-default values shown)\n`;
      for (const p of parsed.animSettings) text += `  ${p.key}: ${p.val}\n`;
    }
    text += '\n';
  }
  const animAssetTypes = Object.keys(parsed.animAssets || {});
  if (inspectorChecked.animAssets && animAssetTypes.length > 0) {
    const total = animAssetTypes.reduce((s, k) => s + parsed.animAssets[k].length, 0);
    text += `── ASSET BROWSER — COMPATIBLE ANIMATIONS (${total}) ──\n`;
    for (const cls of animAssetTypes.sort()) {
      const names = parsed.animAssets[cls];
      text += `[${cls}] (${names.length})\n`;
      for (const n of names) text += `  ${n}\n`;
    }
    text += '\n';
  }

  // Build selected sections from the raw text sections
  if (inspectorChecked.components && parsed.components.length > 0) {
    // Build detail lookup
    const detailMap = {};
    for (const d of parsed.details) detailMap[d.name] = d;
    const sortedComps = sortComponents(parsed.components, parsed.details);
    const checkedComps = sortedComps.filter(c => inspectorCompChecked[c.name]);

    text += `── COMPONENTS (${parsed.components.length}) ──\n`;
    for (const c of sortedComps) {
      const indent = '  ' + '    '.repeat(c.depth || 0);
      const origin = c.origin ? `  [${c.origin}]` : '';
      text += `${indent}${c.name}  (${c.type})${origin}\n`;
    }
    text += '\n';

    // Output details only for individually checked components
    if (checkedComps.length > 0) {
      text += `── COMPONENT DETAILS (${checkedComps.length} selected) ──\n`;
      text += `(only non-default values are shown)\n`;
      for (const c of checkedComps) {
        const detail = detailMap[c.name];
        text += `[${c.name}] (${c.type})\n`;
        if (detail && detail.props.length > 0) {
          for (const p of detail.props) text += `  ${p.key} = ${p.val}\n`;
        } else {
          text += `  (all default values)\n`;
        }
        text += '\n';
      }
    }
  }
  if (inspectorChecked.variables && parsed.variables.length > 0) {
    const withDetails = parsed.variables.filter(v => inspectorVarChecked[v.name] !== false).length;
    text += `── VARIABLES (${parsed.variables.length}, ${withDetails} with details) ──\n`;
    for (const v of parsed.variables) {
      const showDetails = inspectorVarChecked[v.name] !== false;
      text += `  ${v.name}`;
      if (showDetails) {
        if (v.type) text += ` : ${v.type}`;
        if (v.value) text += ` = ${v.value}`;
      }
      text += '\n';
    }
    text += '\n';
  }
  if (inspectorChecked.graphs && (parsed.graphs.length > 0 || parsed.functions.length > 0)) {
    text += `── GRAPHS ──\n`;
    if (parsed.graphs.length > 0) {
      text += `Graphs:\n`;
      for (const g of parsed.graphs) text += `  ${g.name}  (${g.type})\n`;
    }
    if (parsed.functions.length > 0) {
      text += `Functions:\n`;
      for (const f of parsed.functions) text += `  ${f.name}  (${f.type})\n`;
    }
    text += '\n';
  }
  if (inspectorChecked.assetProps && parsed.assetProps.length > 0) {
    text += `── ASSET PROPERTIES ──\n`;
    for (const p of parsed.assetProps) text += `  ${p.key} = ${p.val}\n`;
    text += '\n';
  }
  if (inspectorChecked.ikDetails && parsed.ikDetails.length > 0) {
    text += `── IK DETAILS ──\n  (only non-default values are shown)\n`;
    for (const d of parsed.ikDetails) {
      // Bone entries are opt-in via per-bone checkbox.
      if (d.kind === 'bone' && !inspectorBoneChecked[d.name]) continue;
      text += `[${d.name}]${d.type ? ` (${d.type})` : ''}\n`;
      if (d.props && d.props.length > 0) {
        for (const p of d.props) text += `  ${p.key} = ${p.val}\n`;
      } else {
        text += `  (all default values)\n`;
      }
      text += '\n';
    }
  }

  return text.trimEnd();
}

function renderInspectorAI(parsed, output) {
  const text = buildAIText(parsed);

  // Show checkboxes hint + the text
  let hint = '<div class="insp-ai-hint">Use the <strong>section checkboxes</strong> to include/exclude sections. Use the <strong>component checkboxes</strong> (☑) to pick which component details appear here.</div>';
  output.innerHTML = hint + `<div class="insp-ai-text">${escapeHtml(text)}</div>`;
  document.getElementById('inspector-output-stats').textContent = `${text.length} chars`;
}

function copyInspectorOutput() {
  if (!inspectorParsed) return;

  const textToCopy = buildAIText(inspectorParsed);

  navigator.clipboard.writeText(textToCopy).then(() => {
    const toast = document.getElementById('toast');
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2000);
  });
}

function parseInspectorText(raw) {
  const result = {
    name: '', assetClass: '', path: '', parent: '', kind: '',
    components: [], variables: [], details: [],
    graphs: [], functions: [], assetProps: [],
    // AnimBP-specific
    animPreview: [],          // [{key, val}] — target skeleton, preview mesh, etc.
    animSettings: [],         // [{key, val}] — non-default preview settings
    animSettingsAllDefault: false,
    animAssets: {},           // { AnimSequence: ['name1', 'name2'], BlendSpace: [...] }
    // IK Rig / IK Retargeter
    hierarchy: [],            // [{name, chain, depth}] — bone tree with retarget chain pairing
    hierarchyNote: '',        // e.g. "(bone tree unavailable — listing chain endpoints instead)"
    solverStack: [],          // [{index, label, cls}]
    ikChains: [],             // [{name, start, end, goal}]
    opStack: [],              // [{index, cls}]
    ikDetails: []             // [{name, cls, props: [{key, val}]}]
  };
  let animAssetBucket = null;

  const lines = raw.split('\n');
  let section = 'header';
  let currentDetail = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^={5,}$/.test(trimmed)) continue;
    if (trimmed === '') continue;

    if (trimmed.startsWith('ASSET:')) { result.name = trimmed.replace('ASSET:', '').trim(); continue; }
    if (trimmed.startsWith('CLASS:')) { result.assetClass = trimmed.replace('CLASS:', '').trim(); continue; }
    if (trimmed.startsWith('PATH:')) { result.path = trimmed.replace('PATH:', '').trim(); continue; }
    if (trimmed.startsWith('FORMAT:')) { result.format = trimmed.replace('FORMAT:', '').trim(); continue; }
    if (trimmed.startsWith('Parent Class')) { result.parent = trimmed.replace(/Parent Class.*?:\s*/, '').trim(); continue; }
    if (trimmed.startsWith('Kind')) { result.kind = trimmed.replace(/Kind\s*:\s*/, '').trim(); continue; }

    if (trimmed.startsWith('── COMPONENTS')) { section = 'components'; continue; }
    if (trimmed.startsWith('── VARIABLES')) { section = 'variables'; continue; }
    if (trimmed.startsWith('── COMPONENT DETAILS')) { section = 'details'; continue; }
    if (trimmed.startsWith('── GRAPHS')) { section = 'graphs'; continue; }
    if (trimmed.startsWith('── ANIM PREVIEW')) { section = 'animPreview'; continue; }
    if (trimmed.startsWith('── PREVIEW SETTINGS')) { section = 'animSettings'; continue; }
    if (trimmed.startsWith('── ASSET BROWSER')) { section = 'animAssets'; animAssetBucket = null; continue; }
    if (trimmed.startsWith('── HIERARCHY')) { section = 'hierarchy'; continue; }
    if (trimmed.startsWith('── SOLVER STACK')) { section = 'solverStack'; continue; }
    if (trimmed.startsWith('── IK RETARGETING')) { section = 'ikChains'; continue; }
    if (trimmed.startsWith('── OP STACK')) { section = 'opStack'; continue; }
    if (trimmed.startsWith('── IK RIG DETAILS') || trimmed.startsWith('── IK RETARGETER DETAILS')) { section = 'ikDetails'; continue; }
    if (trimmed.startsWith('[') && section === 'header') { section = 'asset'; }

    if (trimmed.startsWith('Found ') || trimmed.startsWith('>>>')) continue;

    if (section === 'components') {
      // Divider: run of dashes separates scene-components from non-scene actor components
      if (/^-{5,}$/.test(trimmed)) {
        result._nonSceneDivider = true;
        continue;
      }
      // Strip tree chars: ├─ │
      const cleaned = trimmed.replace(/[│├─]/g, '').trim();
      // Calculate depth from leading whitespace / tree chars in original line
      const leadingMatch = line.match(/^(\s*)/);
      const leading = leadingMatch ? leadingMatch[1].length : 0;
      const depth = Math.max(0, Math.floor((leading - 4) / 4));
      // Match: Name  (Type)  [Origin]
      const m = cleaned.match(/^(.+?)\s+\((.+?)\)\s*(?:\[(\w+)\])?$/);
      if (m) result.components.push({
        name: m[1].trim(), type: m[2].trim(),
        origin: m[3] || '', depth: depth,
        isNonScene: !!result._nonSceneDivider
      });
    }
    else if (section === 'variables') {
      const m = trimmed.match(/^(\S+)\s*:\s*(\S+)\s*=\s*(.+)$/);
      if (m) {
        result.variables.push({ name: m[1], type: m[2], value: m[3].trim() });
      } else {
        const m2 = trimmed.match(/^(\S+)\s*=\s*(.+)$/);
        if (m2) result.variables.push({ name: m2[1], type: '', value: m2[2].trim() });
      }
    }
    else if (section === 'details') {
      const hdr = trimmed.match(/^\[(.+?)\]\s*\((.+)\)/);
      if (hdr) {
        currentDetail = { name: hdr[1], type: hdr[2], props: [] };
        result.details.push(currentDetail);
        continue;
      }
      if (currentDetail) {
        const pm = trimmed.match(/^(\S+)\s*=\s*(.+)$/);
        if (pm) currentDetail.props.push({ key: pm[1], val: pm[2].trim() });
      }
    }
    else if (section === 'graphs') {
      if (trimmed.startsWith('Graphs (') || trimmed === 'Graphs:') continue;
      if (trimmed.startsWith('Functions (') || trimmed === 'Functions:') { section = 'functions'; continue; }
      const m = trimmed.match(/^(.+?)\s+\((.+)\)$/);
      if (m) result.graphs.push({ name: m[1].trim(), type: m[2].trim() });
    }
    else if (section === 'functions') {
      const m = trimmed.match(/^(.+?)\s+\((.+)\)$/);
      if (m) result.functions.push({ name: m[1].trim(), type: m[2].trim() });
    }
    else if (section === 'asset') {
      const secHdr = trimmed.match(/^\[(.+)\]$/);
      if (secHdr) continue;
      const pm = trimmed.match(/^(\S+)\s*=\s*(.+)$/);
      if (pm) result.assetProps.push({ key: pm[1], val: pm[2].trim() });
    }
    else if (section === 'animPreview') {
      // Lines look like:  "Target Skeleton    : SK_Mannequin"
      const pm = trimmed.match(/^([A-Za-z][A-Za-z ]+?)\s*:\s*(.+)$/);
      if (pm) result.animPreview.push({ key: pm[1].trim(), val: pm[2].trim() });
    }
    else if (section === 'animSettings') {
      if (trimmed.startsWith('(only non-default')) continue;
      if (trimmed.startsWith('(all default')) { result.animSettingsAllDefault = true; continue; }
      const pm = trimmed.match(/^([A-Za-z][A-Za-z ]+?)\s*:\s*(.+)$/);
      if (pm) result.animSettings.push({ key: pm[1].trim(), val: pm[2].trim() });
    }
    else if (section === 'animAssets') {
      if (trimmed.startsWith('Found ')) continue;
      // Bucket header: "[AnimSequence] (42)"
      const hdr = trimmed.match(/^\[([^\]]+)\]\s*(?:\((\d+)\))?$/);
      if (hdr) { animAssetBucket = hdr[1]; if (!result.animAssets[animAssetBucket]) result.animAssets[animAssetBucket] = []; continue; }
      if (animAssetBucket && trimmed && !trimmed.startsWith('(')) {
        result.animAssets[animAssetBucket].push(trimmed);
      }
    }
    else if (section === 'hierarchy') {
      // Skip header/divider rows
      if (trimmed.startsWith('Rig Element') || /^-{3,}/.test(trimmed)) continue;
      if (trimmed.startsWith('(')) { result.hierarchyNote = trimmed; continue; }
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        // Sub-heading like "[Target Rig]" inside Retargeter hierarchy
        result.hierarchy.push({ name: trimmed, chain: '', depth: 0, isLabel: true });
        continue;
      }
      const leadingMatch = line.match(/^(\s*)/);
      const leading = leadingMatch ? leadingMatch[1].length : 0;
      // Script prints "    " (4 spaces) indent + 2 spaces per depth
      const depth = Math.max(0, Math.floor((leading - 4) / 2));
      // Split the line on 2+ spaces — left = bone, right = chain
      const parts = trimmed.split(/\s{2,}/);
      if (parts.length >= 1 && parts[0]) {
        result.hierarchy.push({
          name: parts[0].trim(),
          chain: (parts[1] || '').trim(),
          depth: depth,
          isLabel: false
        });
      }
    }
    else if (section === 'solverStack') {
      if (trimmed.startsWith('Found ') || trimmed.startsWith('(')) continue;
      // "1 - Full Body IK  (IKRigFBIKSolver)"
      const m = trimmed.match(/^(\d+)\s*-\s*(.+?)\s*\(([^)]+)\)\s*$/);
      if (m) result.solverStack.push({ index: parseInt(m[1], 10), label: m[2].trim(), cls: m[3].trim() });
      else {
        const m2 = trimmed.match(/^(\d+)\s*-\s*(.+)$/);
        if (m2) result.solverStack.push({ index: parseInt(m2[1], 10), label: m2[2].trim(), cls: '' });
      }
    }
    else if (section === 'ikChains') {
      if (trimmed.startsWith('Found ') || trimmed.startsWith('(')) continue;
      if (trimmed.startsWith('Chain Name') || /^-{3,}/.test(trimmed)) continue;
      const parts = trimmed.split(/\s{2,}/).map(s => s.trim()).filter(Boolean);
      if (parts.length >= 4) {
        result.ikChains.push({ name: parts[0], start: parts[1], end: parts[2], goal: parts[3] });
      } else if (parts.length >= 2) {
        result.ikChains.push({ name: parts[0], start: parts[1] || '', end: parts[2] || '', goal: parts[3] || '' });
      }
    }
    else if (section === 'opStack') {
      if (trimmed.startsWith('Found ') || trimmed.startsWith('(')) continue;
      const m = trimmed.match(/^(\d+)\s*-\s*(.+)$/);
      if (m) result.opStack.push({ index: parseInt(m[1], 10), cls: m[2].trim() });
    }
    else if (section === 'ikDetails') {
      if (trimmed.startsWith('(only non-default')) continue;
      // Block header: "[Solver 1 — Full Body IK] (IKRigFBIKSolver)" or "[Chain — Root]" or "[Bone — pelvis]"
      const hdr = trimmed.match(/^\[(.+?)\](?:\s*\(([^)]+)\))?\s*$/);
      if (hdr) {
        const name = hdr[1].trim();
        let kind = 'other';
        if (/^Solver\b/i.test(name)) kind = 'solver';
        else if (/^Chain\b/i.test(name) || name.startsWith('Chain —')) kind = 'chain';
        else if (name.startsWith('Bone —') || /^Bone\b/i.test(name)) kind = 'bone';
        currentDetail = { name, type: (hdr[2] || '').trim(), kind, props: [] };
        result.ikDetails.push(currentDetail);
        continue;
      }
      if (currentDetail && currentDetail.props) {
        const pm = trimmed.match(/^(\S+)\s*=\s*(.+)$/);
        if (pm) currentDetail.props.push({ key: pm[1], val: pm[2].trim() });
      }
    }
  }

  return result;
}

// ═══════════════════════════════════════════════════════════
//  INSPECTOR SEARCH
// ═══════════════════════════════════════════════════════════

let _inspSearchTimer = null;
function inspectorSearch() {
  clearTimeout(_inspSearchTimer);
  _inspSearchTimer = setTimeout(_inspectorSearchExec, 200);
}

function _inspectorSearchExec() {
  const query = document.getElementById('insp-search-input').value.trim().toLowerCase();
  const output = document.getElementById('inspector-output');
  const countEl = document.getElementById('insp-search-count');

  if (!query) {
    clearInspectorSearch();
    return;
  }

  // Remove old highlights
  output.querySelectorAll('.insp-highlight').forEach(el => {
    el.replaceWith(el.textContent);
  });

  // In formatted mode: show/hide items + highlight matches
  if (inspectorMode === 'formatted') {
    let matchCount = 0;

    // Search through all section items
    const items = output.querySelectorAll('.insp-component, .insp-var, .insp-graph-item');
    items.forEach(item => {
      const text = item.textContent.toLowerCase();
      if (text.includes(query)) {
        item.style.display = '';
        matchCount++;
        // Highlight matching text in the row part
        highlightInElement(item, query);
        // Auto-expand the parent section if collapsed
        const section = item.closest('.insp-section');
        if (section && section.classList.contains('collapsed')) {
          section.classList.remove('collapsed');
        }
        // If it's a component, auto-expand it to show matching detail props
        if (item.classList.contains('insp-component')) {
          const detailPane = item.querySelector('.insp-comp-details');
          if (detailPane && detailPane.textContent.toLowerCase().includes(query)) {
            item.classList.add('expanded');
          }
        }
      } else {
        item.style.display = 'none';
      }
    });

    countEl.textContent = matchCount > 0 ? `${matchCount} found` : 'no matches';
  }
  // In AI mode: highlight in the text block
  else {
    const aiBlock = output.querySelector('.insp-ai-text');
    if (aiBlock) {
      const text = aiBlock.textContent;
      const regex = new RegExp(`(${escapeRegex(query)})`, 'gi');
      const matches = text.match(regex);
      aiBlock.innerHTML = escapeHtml(text).replace(
        new RegExp(`(${escapeRegex(escapeHtml(query))})`, 'gi'),
        '<span class="insp-highlight">$1</span>'
      );
      countEl.textContent = matches ? `${matches.length} found` : 'no matches';
    }
  }
}

function clearInspectorSearch() {
  const input = document.getElementById('insp-search-input');
  input.value = '';
  document.getElementById('insp-search-count').textContent = '';

  const output = document.getElementById('inspector-output');
  // Show all hidden items
  output.querySelectorAll('.insp-component, .insp-var, .insp-graph-item').forEach(el => {
    el.style.display = '';
  });
  // Remove highlights
  output.querySelectorAll('.insp-highlight').forEach(el => {
    el.replaceWith(el.textContent);
  });
}

function highlightInElement(el, query, className) {
  const cls = className || 'insp-highlight';
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  for (const node of textNodes) {
    // Don't re-wrap inside an existing highlight span
    if (node.parentNode && node.parentNode.classList && node.parentNode.classList.contains(cls)) continue;
    const lower = node.textContent.toLowerCase();
    const idx = lower.indexOf(query);
    if (idx === -1) continue;
    const span = document.createElement('span');
    span.className = cls;
    const range = document.createRange();
    range.setStart(node, idx);
    range.setEnd(node, idx + query.length);
    range.surroundContents(span);
    highlightInElement(el, query, cls);
    return;
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ═══════════════════════════════════════════════════════════
//  BACK TO TOP BUTTONS
// ═══════════════════════════════════════════════════════════
// Body has overflow:hidden (page fills viewport), so the scrollable targets
// are the inner containers, not the window. One button scrolls the active
// output panel (right side), a second scrolls the raw-input textarea.

const _TOP_THRESHOLD = 160;

function _activeOutputScroller() {
  const nodes = document.getElementById('page-nodes');
  const inspector = document.getElementById('page-inspector');
  if (nodes && nodes.style.display !== 'none') return document.getElementById('output');
  if (inspector && inspector.style.display !== 'none') return document.getElementById('inspector-output');
  return null;
}

function scrollToTop() {
  const el = _activeOutputScroller();
  if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
}

function scrollInputToTop() {
  const ta = document.getElementById('input');
  if (ta) ta.scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('DOMContentLoaded', () => {
  // Stamp the version into the footer + splash from the single source const.
  const footerVer = document.getElementById('footer-version');
  if (footerVer) footerVer.textContent = `NodeLens v${NODELENS_VERSION} · UE5 → AI`;
  const splashVer = document.getElementById('splash-version');
  if (splashVer) splashVer.textContent = `v${NODELENS_VERSION}`;

  const btn = document.getElementById('btn-top');
  const btnInput = document.getElementById('btn-top-input');

  function updateOutputBtn() {
    const el = _activeOutputScroller();
    if (btn) btn.classList.toggle('visible', !!el && el.scrollTop > _TOP_THRESHOLD);
  }
  function updateInputBtn() {
    const ta = document.getElementById('input');
    // Only show on the BP parser page (inspector page has no raw input)
    const nodes = document.getElementById('page-nodes');
    const onNodesPage = nodes && nodes.style.display !== 'none';
    if (btnInput) btnInput.classList.toggle('visible', onNodesPage && !!ta && ta.scrollTop > _TOP_THRESHOLD);
  }

  const mainOutput = document.getElementById('output');
  if (mainOutput) mainOutput.addEventListener('scroll', updateOutputBtn);
  const io = document.getElementById('inspector-output');
  if (io) io.addEventListener('scroll', updateOutputBtn);
  const ta = document.getElementById('input');
  if (ta) ta.addEventListener('scroll', updateInputBtn);

  // Re-evaluate visibility when pages are switched
  window._refreshTopButtons = () => { updateOutputBtn(); updateInputBtn(); };

  // Reflect debug-enabled state on the toolbar LOG buttons
  if (!_debugEnabled) document.querySelectorAll('.btn-log').forEach(b => b.classList.add('disabled'));

  // Ctrl/Cmd+Enter on the raw BP input triggers Parse
  const inputTA = document.getElementById('input');
  if (inputTA) {
    inputTA.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        parse();
      }
    });
  }
});

// ═══════════════════════════════════════════════════════════
//  SELECT ALL / DESELECT ALL
// ═══════════════════════════════════════════════════════════

function toggleSelectAll() {
  const cb = document.getElementById('insp-select-all-cb');
  const checked = cb.checked;

  // Toggle all section checkboxes
  for (const key of Object.keys(inspectorChecked)) {
    inspectorChecked[key] = checked;
  }
  // Toggle all component checkboxes
  for (const key of Object.keys(inspectorCompChecked)) {
    inspectorCompChecked[key] = checked;
  }
  // Toggle all variable checkboxes
  for (const key of Object.keys(inspectorVarChecked)) {
    inspectorVarChecked[key] = checked;
  }

  // Update visible checkboxes
  document.querySelectorAll('.insp-check').forEach(el => { el.checked = checked; });
  document.querySelectorAll('.insp-comp-check').forEach(el => { el.checked = checked; });

  if (inspectorMode === 'ai') renderInspector(inspectorRawText);
}

// ═══════════════════════════════════════════════════════════
//  SPLASH SCREEN
// ═══════════════════════════════════════════════════════════

(function() {
  const splash = document.getElementById('splash');
  if (!splash) return;
  setTimeout(() => {
    splash.classList.add('fade-out');
    setTimeout(() => splash.remove(), 600);
  }, 2000);
})();
