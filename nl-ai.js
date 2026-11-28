// ═══════════════════════════════════════════════════════════
//  AI SETTINGS & GEMINI API
// ═══════════════════════════════════════════════════════════

const AI_PROVIDER_STORE = 'nodelens_ai_provider';
const AI_GEMINI_KEY_STORE = 'nodelens_gemini_key';
const AI_OPENAI_KEY_STORE = 'nodelens_openai_key';
const AI_ANTHROPIC_KEY_STORE = 'nodelens_anthropic_key';
// Model storage keys are per-provider so switching providers does not send
// a Gemini model name to OpenAI's endpoint. Gemini keeps its original key
// (nodelens_gemini_model) so existing users do not lose their saved model.
const AI_GEMINI_MODEL_STORE = 'nodelens_gemini_model';
const AI_OPENAI_MODEL_STORE = 'nodelens_openai_model';
const AI_ANTHROPIC_MODEL_STORE = 'nodelens_anthropic_model';
const PROVIDER_DEFAULT_MODEL = {
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o',
  anthropic: 'claude-sonnet-4-6'
};

const PROVIDER_MODELS = {
  gemini: [
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (fast, free tier)' },
    { value: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (fastest, free tier)' },
    { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (best, free tier)' },
    { value: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview (frontier)' }
  ],
  openai: [
    { value: 'gpt-4o', label: 'GPT-4o (latest, multimodal)' },
    { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
    { value: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo (fast, cheap)' }
  ],
  anthropic: [
    { value: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6 (recommended, multimodal)' },
    { value: 'claude-opus-4-7', label: 'Claude Opus 4.7 (most capable)' },
    { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5 (fast, cheap)' },
    { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet (legacy, stable)' }
  ]
};

const PROVIDER_HINTS = {
  gemini: 'Free — get yours in 30 seconds at <a href="https://aistudio.google.com/apikey" target="_blank">aistudio.google.com</a>. Your key stays in this browser only.',
  openai: 'Get from <a href="https://platform.openai.com/api-keys" target="_blank">platform.openai.com/api-keys</a>. Your key stays in this browser only.',
  anthropic: 'Get from <a href="https://console.anthropic.com/keys" target="_blank">console.anthropic.com/keys</a>. Your key stays in this browser only.',
  copy: 'No API key needed. Parse will be copied to clipboard ready to paste into any AI chat.'
};

function getAIProvider() { return localStorage.getItem(AI_PROVIDER_STORE) || 'gemini'; }
function getAIKey() {
  const provider = getAIProvider();
  if (provider === 'gemini') return localStorage.getItem(AI_GEMINI_KEY_STORE) || '';
  if (provider === 'openai') return localStorage.getItem(AI_OPENAI_KEY_STORE) || '';
  if (provider === 'anthropic') return localStorage.getItem(AI_ANTHROPIC_KEY_STORE) || '';
  return '';
}
function _modelStoreFor(provider) {
  if (provider === 'gemini') return AI_GEMINI_MODEL_STORE;
  if (provider === 'openai') return AI_OPENAI_MODEL_STORE;
  if (provider === 'anthropic') return AI_ANTHROPIC_MODEL_STORE;
  return null;
}
function getAIModel() {
  const provider = getAIProvider();
  const store = _modelStoreFor(provider);
  if (!store) return PROVIDER_DEFAULT_MODEL.gemini;
  return localStorage.getItem(store) || PROVIDER_DEFAULT_MODEL[provider] || PROVIDER_DEFAULT_MODEL.gemini;
}

// UI-only sync. Does NOT persist anything to localStorage — that happens only
// on Save. We read the underlying provider's stored key/model directly so the
// modal reflects what each provider has saved without touching the persisted
// "current provider" value.
function onProviderChange() {
  const provider = document.getElementById('ai-provider-select').value;

  const keyLabel = document.getElementById('api-key-label');
  const keyInput = document.getElementById('api-key-input');
  const modelLabel = document.getElementById('ai-model-label');
  const modelSelect = document.getElementById('ai-model-select');
  const hint = document.getElementById('api-hint');
  const modelHint = document.getElementById('model-hint');

  if (provider === 'copy') {
    keyLabel.style.display = 'none';
    keyInput.style.display = 'none';
    hint.style.display = 'none';
    modelLabel.style.display = 'none';
    modelSelect.style.display = 'none';
    modelHint.style.display = 'none';
    return;
  }

  keyLabel.style.display = 'block';
  keyInput.style.display = 'block';
  hint.style.display = 'block';
  modelLabel.style.display = 'block';
  modelSelect.style.display = 'block';
  modelHint.style.display = 'block';

  hint.innerHTML = PROVIDER_HINTS[provider] || '';

  const models = PROVIDER_MODELS[provider] || [];
  modelSelect.innerHTML = models.map(m => `<option value="${m.value}">${m.label}</option>`).join('');

  // Restore this provider's saved model selection (or default)
  const savedModelStore = _modelStoreFor(provider);
  const savedModel = savedModelStore ? localStorage.getItem(savedModelStore) : null;
  modelSelect.value = savedModel || PROVIDER_DEFAULT_MODEL[provider] || models[0]?.value || '';

  if (provider === 'gemini') modelHint.innerHTML = 'Free tier supports up to 2M tokens/day. Higher models have better reasoning.';
  else if (provider === 'openai') modelHint.innerHTML = 'GPT-4o is recommended for vision analysis. Charged per token.';
  else if (provider === 'anthropic') modelHint.innerHTML = 'Sonnet 4.6 is recommended for speed. Opus 4.7 for complex reasoning.';

  // Load this provider's saved key (do NOT call getAIKey() — that uses the
  // currently-saved provider, which may differ from what's selected in the dropdown)
  const keyStore = { gemini: AI_GEMINI_KEY_STORE, openai: AI_OPENAI_KEY_STORE, anthropic: AI_ANTHROPIC_KEY_STORE }[provider];
  keyInput.value = keyStore ? (localStorage.getItem(keyStore) || '') : '';
}

function openSettings() {
  const modal = document.getElementById('settings-modal');
  document.getElementById('ai-provider-select').value = getAIProvider();
  onProviderChange(); // Populates key, model dropdown, and visibility for the selected provider
  const dt = document.getElementById('debug-enabled-toggle');
  if (dt) dt.checked = _debugEnabled;
  document.getElementById('settings-status').className = 'modal-status';
  document.getElementById('settings-status').textContent = '';
  modal.classList.add('open');
}

function closeSettings() {
  document.getElementById('settings-modal').classList.remove('open');
}

function saveSettings() {
  const provider = document.getElementById('ai-provider-select').value;
  const key = document.getElementById('api-key-input').value.trim();
  const model = document.getElementById('ai-model-select').value;

  localStorage.setItem(AI_PROVIDER_STORE, provider);

  if (provider !== 'copy') {
    // Save key + model to provider-specific storage so switching providers
    // does not leak a wrong-shaped model name to the next provider's API.
    const keyStore = {
      gemini: AI_GEMINI_KEY_STORE,
      openai: AI_OPENAI_KEY_STORE,
      anthropic: AI_ANTHROPIC_KEY_STORE
    }[provider];
    if (key && keyStore) localStorage.setItem(keyStore, key);
    else if (keyStore) localStorage.removeItem(keyStore);
    const modelStore = _modelStoreFor(provider);
    if (modelStore && model) localStorage.setItem(modelStore, model);
  }

  updateAIState();
  closeSettings();
}

function clearApiKey() {
  const provider = document.getElementById('ai-provider-select').value;
  document.getElementById('api-key-input').value = '';

  if (provider === 'gemini') localStorage.removeItem(AI_GEMINI_KEY_STORE);
  if (provider === 'openai') localStorage.removeItem(AI_OPENAI_KEY_STORE);
  if (provider === 'anthropic') localStorage.removeItem(AI_ANTHROPIC_KEY_STORE);

  const st = document.getElementById('settings-status');
  st.className = 'modal-status ok';
  st.textContent = 'Key cleared.';
  updateAIState();
}

async function testApiKey() {
  const provider = document.getElementById('ai-provider-select').value;
  const key = document.getElementById('api-key-input').value.trim();
  const model = document.getElementById('ai-model-select').value;
  const st = document.getElementById('settings-status');

  if (provider === 'copy') {
    st.className = 'modal-status ok';
    st.textContent = '✓ Copy mode: no key needed.';
    return;
  }

  if (!key) { st.className = 'modal-status err'; st.textContent = 'Enter a key first.'; return; }
  st.className = 'modal-status ok'; st.textContent = 'Testing...';

  try {
    let success = false;
    if (provider === 'gemini') {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with only: OK' }] }] })
      });
      success = r.ok;
      if (!r.ok) {
        const err = await r.json();
        st.className = 'modal-status err';
        st.textContent = '✗ ' + (err.error?.message || 'API error ' + r.status);
        return;
      }
    } else if (provider === 'openai') {
      const r = await fetch('https://api.openai.com/v1/models', {
        headers: { 'Authorization': `Bearer ${key}` }
      });
      success = r.ok;
      if (!r.ok) {
        st.className = 'modal-status err';
        st.textContent = '✗ Invalid key or API error ' + r.status;
        return;
      }
    } else if (provider === 'anthropic') {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': key,
          'content-type': 'application/json',
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({ model: model, max_tokens: 10, messages: [{ role: 'user', content: 'OK' }] })
      });
      success = r.ok || r.status === 400; // 400 ok (invalid input msg, but auth succeeded)
      if (!success) {
        st.className = 'modal-status err';
        st.textContent = '✗ Invalid key or API error ' + r.status;
        return;
      }
    }

    if (success) {
      st.className = 'modal-status ok';
      st.textContent = `✓ Key works! Connected to ${provider === 'gemini' ? model : provider}`;
    }
  } catch (e) {
    st.className = 'modal-status err';
    st.textContent = '✗ Network error: ' + e.message;
  }
}

// ── Feedback ────────────────────────────────────────────────────
const FB_REPO = 'FrankODarko/nodelens-public';
const FB_RATE_KEY = 'nodelens_fb_submits';
const FB_LIMIT_SHORT = { windowMs: 10 * 60_000, max: 3 };   // 3 / 10min
const FB_LIMIT_LONG  = { windowMs: 24 * 3600_000, max: 10 }; // 10 / day
const FB_URL_MAX = 7500; // GitHub's pre-fill URL budget before browsers start truncating

function openFeedback() {
  const m = document.getElementById('feedback-modal');
  document.getElementById('fb-status').className = 'modal-status';
  document.getElementById('fb-status').textContent = '';
  document.getElementById('fb-hp').value = '';
  m.classList.add('open');
}

function closeFeedback() {
  document.getElementById('feedback-modal').classList.remove('open');
}

function _fbSetStatus(kind, msg) {
  const st = document.getElementById('fb-status');
  st.className = 'modal-status ' + (kind || '');
  st.textContent = msg || '';
}

function _fbReadSubmits() {
  try {
    const raw = JSON.parse(localStorage.getItem(FB_RATE_KEY) || '[]');
    const now = Date.now();
    return raw.filter(t => typeof t === 'number' && (now - t) < FB_LIMIT_LONG.windowMs);
  } catch { return []; }
}

function _fbRecordSubmit() {
  const arr = _fbReadSubmits();
  arr.push(Date.now());
  try { localStorage.setItem(FB_RATE_KEY, JSON.stringify(arr)); } catch {}
}

function _fbRateCheck() {
  const now = Date.now();
  const arr = _fbReadSubmits();
  const short = arr.filter(t => (now - t) < FB_LIMIT_SHORT.windowMs).length;
  if (short >= FB_LIMIT_SHORT.max) {
    return { ok: false, reason: `Slow down — max ${FB_LIMIT_SHORT.max} reports per 10 min.` };
  }
  if (arr.length >= FB_LIMIT_LONG.max) {
    return { ok: false, reason: `Daily limit reached (${FB_LIMIT_LONG.max}/day).` };
  }
  return { ok: true };
}

function _fbTypeLabel(t) {
  return { bug: 'Bug', feature: 'Feature', question: 'Question', other: 'Other' }[t] || 'Other';
}

function _fbBuildReport() {
  const type = document.getElementById('fb-type').value;
  const title = (document.getElementById('fb-title').value || '').trim();
  const body = (document.getElementById('fb-body').value || '').trim();
  const attachCtx = document.getElementById('fb-attach-ctx').checked;
  const hp = document.getElementById('fb-hp').value;

  // Honeypot — humans can't see the field, bots happily fill it.
  if (hp) return { error: 'Submission blocked.' };

  if (title.length < 6) return { error: 'Title is too short (min 6 chars).' };
  if (body.length < 20) return { error: 'Description is too short (min 20 chars).' };

  const ua = (navigator.userAgent || '').slice(0, 200);
  const when = new Date().toISOString();

  let md = '';
  md += `**Type:** ${_fbTypeLabel(type)}\n`;
  md += `**When:** ${when}\n`;
  md += `**Browser:** \`${ua}\`\n\n`;
  md += `### Description\n\n${body}\n`;

  if (attachCtx) {
    const ctxBlocks = [];
    if (typeof plainText === 'string' && plainText.trim()) {
      ctxBlocks.push(['Parsed Blueprint (plain text)', plainText.trim()]);
    }
    if (typeof inspectorRawText === 'string' && inspectorRawText.trim()) {
      ctxBlocks.push(['Inspector output', inspectorRawText.trim()]);
    }
    if (ctxBlocks.length) {
      md += `\n### Attached context\n`;
      for (const [label, text] of ctxBlocks) {
        const clipped = text.length > 12000 ? (text.slice(0, 12000) + '\n…[truncated]') : text;
        md += `\n<details><summary>${label}</summary>\n\n\`\`\`\n${clipped}\n\`\`\`\n\n</details>\n`;
      }
    } else {
      md += `\n_(attach requested but nothing loaded — parse a Blueprint or load inspector output first)_\n`;
    }
  }

  const labels = { bug: 'bug', feature: 'enhancement', question: 'question', other: '' }[type];
  return { title: `[${_fbTypeLabel(type)}] ${title}`, body: md, labels };
}

function submitFeedback() {
  const rate = _fbRateCheck();
  if (!rate.ok) { _fbSetStatus('err', rate.reason); return; }

  const rep = _fbBuildReport();
  if (rep.error) { _fbSetStatus('err', rep.error); return; }

  const params = new URLSearchParams();
  params.set('title', rep.title);
  params.set('body', rep.body);
  if (rep.labels) params.set('labels', rep.labels);
  let url = `https://github.com/${FB_REPO}/issues/new?${params.toString()}`;

  // If the URL blows past what browsers/GitHub will safely prefill, strip the
  // attachment and tell the user to paste it manually after the page opens.
  if (url.length > FB_URL_MAX) {
    const bodyNoCtx = rep.body.replace(/\n### Attached context[\s\S]*$/, '') +
      `\n\n_(context too large to prefill — paste it here after the issue page opens, or click "Copy report" instead.)_\n`;
    params.set('body', bodyNoCtx);
    url = `https://github.com/${FB_REPO}/issues/new?${params.toString()}`;
    _fbSetStatus('ok', 'Attached context was too large for the URL — opening GitHub without it. Use "Copy report" to paste it manually.');
  } else {
    _fbSetStatus('ok', 'Opening GitHub — post the issue there to send it.');
  }

  _fbRecordSubmit();
  window.open(url, '_blank', 'noopener,noreferrer');
}

async function copyFeedbackReport() {
  const rep = _fbBuildReport();
  if (rep.error) { _fbSetStatus('err', rep.error); return; }
  const text = `# ${rep.title}\n\n${rep.body}`;
  try {
    await navigator.clipboard.writeText(text);
    _fbSetStatus('ok', 'Report copied to clipboard.');
  } catch (e) {
    _fbSetStatus('err', 'Copy failed: ' + (e && e.message || e));
  }
}

function updateAIState() {
  const hasKey = !!getAIKey();
  const inspBtn = document.getElementById('btn-insp-explain');
  const gear = document.getElementById('settings-btn');
  const badge = document.getElementById('ai-badge');
  if (inspBtn) inspBtn.disabled = !hasKey;
  if (gear) gear.classList.toggle('has-key', hasKey);
  if (badge) badge.textContent = hasKey ? getAIModel() : '';
}

// ── Provider-specific API calls ────────────────────────────

async function callGemini(prompt) {
  const key = getAIKey();
  const model = getAIModel();
  if (!key) throw new Error('No API key set. Click ⚙ to add your Gemini key.');
  dlog('API', `callGemini → ${model} (${prompt.length} chars)`);
  const t0 = performance.now();
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 4096 }
    })
  });
  if (!r.ok) {
    const err = await r.json();
    const msg = err.error?.message || 'Gemini API error ' + r.status;
    dlog('ERR', `Gemini ${r.status}: ${msg}`);
    throw new Error(msg);
  }
  const data = await r.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  dlog('OK', `Gemini responded in ${((performance.now()-t0)/1000).toFixed(1)}s (${text.length} chars)`);
  return text;
}

async function callOpenAI(prompt) {
  const key = getAIKey();
  const model = getAIModel();
  if (!key) throw new Error('No API key set. Click ⚙ to add your OpenAI key.');
  dlog('API', `callOpenAI → ${model} (${prompt.length} chars)`);
  const t0 = performance.now();
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`
    },
    body: JSON.stringify({
      model: model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 4096
    })
  });
  if (!r.ok) {
    const err = await r.json();
    const msg = err.error?.message || 'OpenAI API error ' + r.status;
    dlog('ERR', `OpenAI ${r.status}: ${msg}`);
    throw new Error(msg);
  }
  const data = await r.json();
  const text = data.choices?.[0]?.message?.content || '';
  dlog('OK', `OpenAI responded in ${((performance.now()-t0)/1000).toFixed(1)}s (${text.length} chars)`);
  return text;
}

async function callAnthropic(prompt) {
  const key = getAIKey();
  const model = getAIModel();
  if (!key) throw new Error('No API key set. Click ⚙ to add your Claude key.');
  dlog('API', `callAnthropic → ${model} (${prompt.length} chars)`);
  const t0 = performance.now();
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: model,
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  if (!r.ok) {
    const err = await r.json();
    const msg = err.error?.message || 'Claude API error ' + r.status;
    dlog('ERR', `Claude ${r.status}: ${msg}`);
    throw new Error(msg);
  }
  const data = await r.json();
  const text = data.content?.[0]?.text || '';
  dlog('OK', `Claude responded in ${((performance.now()-t0)/1000).toFixed(1)}s (${text.length} chars)`);
  return text;
}

// ── Abstracted API dispatcher ────────────────────────────

async function callAI(prompt) {
  const provider = getAIProvider();
  if (provider === 'copy') {
    // Copy mode: copy to clipboard without API call
    await navigator.clipboard.writeText(prompt);
    dlog('OK', 'Prompt copied to clipboard (copy mode)');
    throw new Error('Prompt copied to clipboard. Paste into your favorite AI chat (ChatGPT, Claude, etc.) and continue the conversation.');
  }
  if (provider === 'openai') return callOpenAI(prompt);
  if (provider === 'anthropic') return callAnthropic(prompt);
  return callGemini(prompt);
}

// Markdown to HTML helper (kept: general-purpose renderer for AI responses,
// planned for reuse by the v2.1 AI Proposal view)
function mdToHtml(text) {
  let html = text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/```([\s\S]*?)```/g, '<pre>$1</pre>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h3>$1</h3>')
    .replace(/^# (.+)$/gm, '<h3>$1</h3>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/^\* (.+)$/gm, '<li>$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li>$1. $2</li>')
    .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>')
    .replace(/\n{2,}/g, '<br><br>')
    .replace(/\n/g, '<br>');
  html = html.replace(/(<li>(?:.|\n)*?<\/li>(?:\s*<br>\s*<li>(?:.|\n)*?<\/li>)*)/g, '<ul>$1</ul>');
  html = html.replace(/<ul>\s*<ul>/g, '<ul>').replace(/<\/ul>\s*<\/ul>/g, '</ul>');
  return html;
}

// Init AI state on load
document.addEventListener('DOMContentLoaded', updateAIState);

function switchTab(mode) {
  currentMode = mode;
  document.getElementById('tab-visual').classList.toggle('active', mode === 'visual');
  document.getElementById('tab-plain').classList.toggle('active', mode === 'plain');
  document.getElementById('tab-graph').classList.toggle('active', mode === 'graph');
  document.getElementById('tab-diff').classList.toggle('active', mode === 'diff');
  document.getElementById('tab-history').classList.toggle('active', mode === 'history');
  if (mode === 'history') {
    renderHistory();
  } else if (mode === 'diff') {
    renderDiffView();
  } else if (parsedData) {
    renderOutput(parsedData);
    // Re-apply any active parser search after re-rendering
    const psi = document.getElementById('parser-search-input');
    if (psi && psi.value.trim()) setTimeout(_parserSearchExec, 0);
  }

  // Hide search bar for history / diff views (not meaningful there)
  const ps = document.getElementById('parser-search');
  if (ps) ps.style.display = (mode === 'history' || mode === 'diff') ? 'none' : '';

  // Selection chip is meaningful only in Graph mode (where selection lives).
  _updateSelectionIndicator();
  // Unparsed + custom-fn chips persist across tabs — re-sync in case DOM was wiped.
  _updateUnparsedChip();
  _updateCustomFnChip();
}

function clearInput() {
  document.getElementById('input').value = '';
  document.getElementById('input-stats').textContent = '';
  document.getElementById('output-stats').textContent = '';
  document.getElementById('output').innerHTML = `<div class="empty-state"><div class="empty-icon">◈</div><p>Paste your Blueprint nodes on the left and hit Parse.</p></div>`;
  parsedData = null;
}
