// Sync via a private GitHub repo (one JSON file), using a fine-grained personal access token.
import { data, local, saveLocal, replaceData, isDirty, clearDirty } from './store.js';

const API = 'https://api.github.com';
let status = { state: 'off', msg: 'Not connected' };
const listeners = new Set();
export function onSyncStatus(fn) { listeners.add(fn); fn(status); }
function setStatus(state, msg) { status = { state, msg }; listeners.forEach((fn) => fn(status)); }

const b64encode = (str) => {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

function headers() {
  return {
    Authorization: `Bearer ${local.github.token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function gh(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: { ...headers(), ...(opts.headers || {}) }, cache: 'no-store' });
  return r;
}

async function getRemote() {
  const { repo, path } = local.github;
  const r = await gh(`/repos/${repo}/contents/${encodeURIComponent(path)}`);
  if (r.status === 404) return { json: null, sha: '' };
  if (r.status === 401) throw new Error('GitHub token is invalid or expired.');
  if (r.status === 403) throw new Error('GitHub token has no access to this repo (needs Contents: read & write).');
  if (!r.ok) throw new Error(`GitHub error ${r.status}`);
  const j = await r.json();
  let content = j.content;
  if (!content && j.sha) { // files > 1 MB: read through the blobs API
    const b = await gh(`/repos/${repo}/git/blobs/${j.sha}`);
    content = (await b.json()).content;
  }
  return { json: content ? JSON.parse(b64decode(content)) : null, sha: j.sha };
}

async function putRemote(obj, sha) {
  const { repo, path } = local.github;
  const body = { message: `sync from ${local.deviceId}`, content: b64encode(JSON.stringify(obj)) };
  if (sha) body.sha = sha;
  const r = await gh(`/repos/${repo}/contents/${encodeURIComponent(path)}`, { method: 'PUT', body: JSON.stringify(body) });
  if (r.status === 409 || r.status === 422) return { conflict: true };
  if (!r.ok) throw new Error(`GitHub error ${r.status} while saving`);
  const j = await r.json();
  return { sha: j.content.sha };
}

// ---------- merge ----------
function newer(a, b) { return (b?.updatedAt || 0) > (a?.updatedAt || 0) ? b : a; }
function mergeMap(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = out[k] ? newer(out[k], v) : v;
  return out;
}
function mergeStats(a = {}, b = {}) {
  const out = structuredClone(a);
  for (const [dev, days] of Object.entries(b)) {
    const od = (out[dev] ||= {});
    for (const [day, metrics] of Object.entries(days)) {
      const om = (od[day] ||= {});
      for (const [m, v] of Object.entries(metrics)) om[m] = Math.max(om[m] || 0, v);
    }
  }
  return out;
}
export function merge(a, b) {
  if (!b) return a;
  return {
    v: 1,
    stats: mergeStats(a.stats, b.stats),
    vocab: mergeMap(a.vocab, b.vocab),
    chats: mergeMap(a.chats, b.chats),
    practice: mergeMap(a.practice, b.practice),
    videos: mergeMap(a.videos, b.videos),
    settings: newer(a.settings, b.settings),
    keys: newer(a.keys, b.keys || {}),
  };
}

function forUpload(d) {
  const copy = structuredClone(d);
  if (!d.settings?.syncKeys) copy.keys = { updatedAt: d.keys?.updatedAt || 0, groq: '' };
  return copy;
}

let running = null;
export function sync() {
  running ||= doSync().finally(() => { running = null; });
  return running;
}

async function doSync() {
  if (!local.github.token || !local.github.repo) { setStatus('off', 'Not connected'); return; }
  setStatus('busy', 'Syncing…');
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { json: remote, sha } = await getRemote();
      const merged = merge(structuredClone(data), remote);
      // When API keys are not synced, this device keeps its own keys.
      if (!merged.settings.syncKeys) merged.keys = data.keys;
      const localChanged = JSON.stringify(merged) !== JSON.stringify(data);
      if (localChanged) replaceData(merged);
      const upload = forUpload(merged);
      if (JSON.stringify(upload) !== JSON.stringify(remote)) {
        const r = await putRemote(upload, sha);
        if (r.conflict) continue; // someone else wrote in between: re-read and merge again
        local.lastSha = r.sha;
      } else {
        local.lastSha = sha;
      }
      clearDirty();
      local.lastSync = Date.now();
      saveLocal();
      setStatus('ok', 'Synced');
      return;
    }
    throw new Error('Sync conflict, will retry');
  } catch (e) {
    setStatus('err', e.message || 'Sync failed');
    throw e;
  }
}

export async function testConnection() {
  const r = await gh(`/repos/${local.github.repo}`);
  if (r.status === 401) throw new Error('Token is invalid or expired.');
  if (r.status === 404) throw new Error('Repo not found, or the token has no access to it.');
  if (!r.ok) throw new Error(`GitHub error ${r.status}`);
  const j = await r.json();
  if (!j.permissions?.push) throw new Error('Token can read but not write. Give it Contents: Read and write.');
  return j;
}

export function startAutoSync() {
  sync().catch(() => {});
  setInterval(() => { if (isDirty()) sync().catch(() => {}); }, 60 * 1000);
  setInterval(() => sync().catch(() => {}), 5 * 60 * 1000); // pick up changes from other devices
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && isDirty()) sync().catch(() => {});
    if (document.visibilityState === 'visible') sync().catch(() => {});
  });
}
