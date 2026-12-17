import { data, local, saveLocal, setSetting, setKey } from '../store.js';
import { sync, testConnection } from '../sync.js';
import { $, esc, toast } from '../ui.js';

export function mount(root) {
  const g = local.github;
  const ready = !!data.keys.groq;
  root.innerHTML = `
    <h1>Settings</h1>
    <div class="muted" style="margin:-6px 0 14px">Everything is free. You only need two things, once.</div>

    <div class="card stack">
      <h2>1 · Groq key — makes the AI work (free)</h2>
      <div class="muted small">Captions, word details, translator, screenshots and chat all run on Groq's free plan.
        Sign in at <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a>
        (Google login works) → <b>Create API Key</b> → copy it here. No credit card.</div>
      <label class="field"><span>Groq API key</span>
        <input type="password" id="gk" value="${esc(data.keys.groq)}" placeholder="gsk_…" autocomplete="off"></label>
      <div class="row"><button class="btn primary" id="saveKeys">Save</button>${ready ? '<span class="small" style="color:var(--green)">✓ Saved</span>' : ''}</div>
    </div>

    <div class="card stack">
      <h2>2 · GitHub token — syncs PC ↔ phone</h2>
      <div class="muted small">Your progress, words and chats are saved in your private repo <code>${esc(g.repo)}</code>.
        On <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">this GitHub page</a>:
        give it any name → Expiration: <b>No expiration</b> → Repository access: <b>Only select repositories</b> → pick <code>${esc(g.repo.split('/')[1] || '')}</code>
        → Permissions → Repository permissions → <b>Contents: Read and write</b> → Generate token → copy it here.</div>
      <label class="field"><span>GitHub token</span><input type="password" id="tok" value="${esc(g.token)}" placeholder="github_pat_…" autocomplete="off"></label>
      <label class="row small"><input type="checkbox" id="syncKeys" ${data.settings.syncKeys ? 'checked' : ''}>
        Also sync the Groq key (then on the phone you only paste the GitHub token)</label>
      <div class="row"><button class="btn primary" id="saveGh">Save & sync</button><span id="ghMsg" class="small muted"></span></div>
      <details class="small muted"><summary>Advanced</summary>
        <label class="field" style="margin-top:8px"><span>Data repo (owner/name)</span><input type="text" id="repo" value="${esc(g.repo)}"></label>
      </details>
    </div>

    <div class="card stack">
      <h2>Install on your phone</h2>
      <div class="muted small">Open this page in Chrome on Android → menu ⋮ → <b>Add to Home screen</b> / <b>Install app</b>.
        On iPhone: Safari → Share → <b>Add to Home Screen</b>.</div>
      <div class="muted small">Free plan limits: about 100 word lookups/translations and 100 captioned video parts per day. Word details you already looked up are remembered and don't count again.</div>
      <div class="muted small">Device: <code>${esc(local.deviceId)}</code> · Last sync: ${local.lastSync ? new Date(local.lastSync).toLocaleString() : 'never'}</div>
    </div>`;

  $('#saveKeys', root).onclick = () => {
    setKey('groq', $('#gk', root).value.trim());
    sync().catch(() => {});
    toast('Saved ✓');
    mount(root);
  };
  $('#saveGh', root).onclick = async () => {
    const msg = $('#ghMsg', root);
    g.repo = $('#repo', root).value.trim();
    g.token = $('#tok', root).value.trim();
    setSetting('syncKeys', $('#syncKeys', root).checked);
    saveLocal();
    msg.textContent = 'Checking…';
    try {
      await testConnection();
      await sync();
      toast('Synced ✓');
      mount(root); // the Groq key may have arrived from the other device
      $('#ghMsg', root).textContent = '✓ Connected';
    } catch (e) { msg.textContent = '✗ ' + e.message; }
  };
}
