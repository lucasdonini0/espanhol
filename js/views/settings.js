import { data, local, saveLocal, setSetting, setKey } from '../store.js';
import { MODELS } from '../ai.js';
import { sync, testConnection } from '../sync.js';
import { $, esc, toast } from '../ui.js';

export function mount(root) {
  const g = local.github;
  root.innerHTML = `
    <h1>Settings</h1>

    <div class="card stack">
      <h2>1 · Sync (GitHub)</h2>
      <div class="muted small">Your progress, saved words and chats are stored in a <b>private</b> GitHub repo, so PC and phone stay in sync.
        Create a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">fine-grained token</a>
        → Repository access: <b>Only select repositories</b> → <code>${esc(g.repo.split('/')[1] || 'espanhol-data')}</code> → Permissions: <b>Contents: Read and write</b>.
        Paste it below on each device.</div>
      <label class="field"><span>Data repo (owner/name)</span><input type="text" id="repo" value="${esc(g.repo)}"></label>
      <label class="field"><span>GitHub token</span><input type="password" id="tok" value="${esc(g.token)}" placeholder="github_pat_…" autocomplete="off"></label>
      <div class="row"><button class="btn primary" id="saveGh">Save & sync</button><span id="ghMsg" class="small muted"></span></div>
    </div>

    <div class="card stack">
      <h2>2 · AI keys</h2>
      <label class="field"><span>Anthropic API key — word details, translator, screenshots, chat
        (<a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">get one</a>)</span>
        <input type="password" id="ak" value="${esc(data.keys.anthropic)}" placeholder="sk-ant-…" autocomplete="off"></label>
      <label class="field"><span>Groq API key — free video transcription
        (<a href="https://console.groq.com/keys" target="_blank" rel="noopener">get one free</a>)</span>
        <input type="password" id="gk" value="${esc(data.keys.groq)}" placeholder="gsk_…" autocomplete="off"></label>
      <label class="row small"><input type="checkbox" id="syncKeys" ${data.settings.syncKeys ? 'checked' : ''}>
        Sync these keys through my private repo (then the phone only needs the GitHub token)</label>
      <div class="row"><button class="btn primary" id="saveKeys">Save keys</button></div>
    </div>

    <div class="card stack">
      <h2>3 · AI model</h2>
      <label class="field"><span>Claude model</span><select id="model">${MODELS.map((m) =>
        `<option value="${m.id}" ${data.settings.model === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label>
      <label class="field"><span>Effort (higher = smarter but slower and pricier)</span><select id="effort">${['low', 'medium', 'high'].map((e) =>
        `<option ${data.settings.effort === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
    </div>

    <div class="card stack">
      <h2>Install on your phone</h2>
      <div class="muted small">Open this page in Chrome on Android → menu ⋮ → <b>Add to Home screen</b> / <b>Install app</b>.
        On iPhone: Safari → Share → <b>Add to Home Screen</b>. On PC: the install icon in the address bar.</div>
      <div class="muted small">Device id: <code>${esc(local.deviceId)}</code> · Last sync: ${local.lastSync ? new Date(local.lastSync).toLocaleString() : 'never'}</div>
    </div>`;

  $('#saveGh', root).onclick = async () => {
    const msg = $('#ghMsg', root);
    g.repo = $('#repo', root).value.trim();
    g.token = $('#tok', root).value.trim();
    saveLocal();
    msg.textContent = 'Checking…';
    try {
      await testConnection();
      await sync();
      msg.textContent = '✓ Connected and synced';
      mount(root); // keys may have arrived from the other device
      toast('Synced ✓');
    } catch (e) { msg.textContent = '✗ ' + e.message; }
  };
  $('#saveKeys', root).onclick = () => {
    setKey('anthropic', $('#ak', root).value.trim());
    setKey('groq', $('#gk', root).value.trim());
    setSetting('syncKeys', $('#syncKeys', root).checked);
    sync().catch(() => {});
    toast('Keys saved');
  };
  $('#model', root).onchange = (e) => { setSetting('model', e.target.value); toast('Model saved'); };
  $('#effort', root).onchange = (e) => { setSetting('effort', e.target.value); toast('Saved'); };
}
