// Local state, usage tracking and a small IndexedDB cache.
// Everything in `data` is synced to GitHub; `local` stays on this device.

const DATA_KEY = 'chileno.data';
const LOCAL_KEY = 'chileno.local';

export const FEATURES = {
  video: { label: 'Watching', color: '#0039A6' },
  translate: { label: 'Translator', color: '#D52B1E' },
  screenshot: { label: 'Screenshots', color: '#6d8fd6' },
  chat: { label: 'Chat', color: '#f08a80' },
  words: { label: 'Words', color: '#9ca3af' },
  practice: { label: 'Exercises', color: '#7f1d1d' },
};
export const COUNTERS = {
  lookups: 'Words looked up',
  saved: 'Words saved',
  messages: 'Chat messages',
  translations: 'Translations',
  screenshots: 'Screenshots translated',
  videos: 'Videos captioned',
  exercises: 'Exercises done',
};

function load(key, fallback) {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
  catch { return { ...fallback }; }
}

export const local = load(LOCAL_KEY, {
  deviceId: '',
  github: { token: '', repo: 'lucasdonini0/espanhol-data', path: 'data.json' },
  files: {},     // video files present on this device (by library id)
  lastSync: 0,
  lastSha: '',
});
if (!local.deviceId) local.deviceId = 'd' + Math.random().toString(36).slice(2, 10);
export function saveLocal() { localStorage.setItem(LOCAL_KEY, JSON.stringify(local)); backupKeys(); }
localStorage.setItem(LOCAL_KEY, JSON.stringify(local));

export const data = load(DATA_KEY, {
  v: 1,
  stats: {},     // stats[deviceId][yyyy-mm-dd][metric] = number (seconds or counts)
  vocab: {},     // vocab[id] = { word, lemma, en, pos, register, sentence, card, createdAt, updatedAt, deleted? }
  videos: {},    // videos[id] = { name, youtube?, segments, en, source, createdAt, updatedAt, deleted? }
  practice: {},  // practice[topicId] = { best, rounds, updatedAt }
  chats: {},     // chats[id] = { scenario, title, messages:[...], updatedAt, deleted? }
  settings: { updatedAt: 0, syncKeys: true },
  keys: { updatedAt: 0, groq: '' },
});

// PC and Android apps: the keys are also kept outside the page storage (PC: encrypted file;
// Android: the app's private settings), restored from there if the page storage loses them.
const native = globalThis.window?.chilenoNative;
const androidKeys = globalThis.window?.Capacitor?.Plugins?.Keys;
let savedKeys = '';
function backupKeys() {
  const k = { groq: data.keys.groq || '', githubToken: local.github.token || '' };
  if (!k.groq && !k.githubToken) return;
  const s = JSON.stringify(k);
  if (s === savedKeys) return;
  savedKeys = s;
  if (native?.setKeys) native.setKeys(k);
  else androidKeys?.set(k).catch(() => {});
}
try {
  const k = native?.getKeys ? native.getKeys() : androidKeys ? await androidKeys.get() : null;
  if (k) {
    if (!data.keys.groq && k.groq) { data.keys = { ...data.keys, groq: k.groq, updatedAt: data.keys.updatedAt || 1 }; localStorage.setItem(DATA_KEY, JSON.stringify(data)); }
    if (!local.github.token && k.githubToken) { local.github = { ...local.github, token: k.githubToken }; saveLocal(); }
  }
} catch {}
backupKeys();

let dirty = false;
const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function saveData() {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
  backupKeys();
  dirty = true;
  listeners.forEach((fn) => fn());
}
export function isDirty() { return dirty; }
export function clearDirty() { dirty = false; }

export function replaceData(next) {
  for (const k of Object.keys(data)) delete data[k];
  Object.assign(data, next);
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
  listeners.forEach((fn) => fn());
}
export function setSetting(k, v) { data.settings[k] = v; data.settings.updatedAt = Date.now(); saveData(); }
export function setKey(k, v) { data.keys[k] = v; data.keys.updatedAt = Date.now(); saveData(); }

// ---------- dates ----------
export function dayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- stats ----------
function bucket(day = dayKey()) {
  const dev = (data.stats[local.deviceId] ||= {});
  return (dev[day] ||= {});
}
export function addTime(feature, seconds) {
  if (!seconds) return;
  const b = bucket();
  b['t_' + feature] = Math.round(((b['t_' + feature] || 0) + seconds) * 10) / 10;
  saveData();
}
export function count(counter, n = 1) {
  const b = bucket();
  b['c_' + counter] = (b['c_' + counter] || 0) + n;
  saveData();
}

/** Sum stats over all devices: returns { [day]: { metric: value } } */
export function statsByDay() {
  const out = {};
  for (const dev of Object.values(data.stats)) {
    for (const [day, metrics] of Object.entries(dev)) {
      const o = (out[day] ||= {});
      for (const [m, v] of Object.entries(metrics)) o[m] = (o[m] || 0) + v;
    }
  }
  return out;
}

// Active-time tracker: counts seconds for the current feature while the page is visible
// and the user has interacted recently (2 min idle timeout). Video time is counted
// separately while a video is playing.
let activeFeature = null;
let lastInteraction = Date.now();
let videoPlaying = false;
const IDLE_MS = 2 * 60 * 1000;
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) =>
  window.addEventListener(ev, () => { lastInteraction = Date.now(); }, { passive: true, capture: true }));

export function setActiveFeature(f) { activeFeature = f; lastInteraction = Date.now(); }
export function setVideoPlaying(p) { videoPlaying = p; }

let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min((now - lastTick) / 1000, 10);
  lastTick = now;
  if (document.visibilityState !== 'visible') return;
  if (videoPlaying) { addTime('video', dt); return; }
  if (activeFeature && activeFeature !== 'video' && now - lastInteraction < IDLE_MS) addTime(activeFeature, dt);
}, 5000);

// ---------- vocab ----------
export function vocabList() {
  return Object.entries(data.vocab)
    .filter(([, v]) => !v.deleted)
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.createdAt - a.createdAt);
}
export function vocabId(word) { return 'w_' + word.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '_'); }
let savedSet = null;
onChange(() => { savedSet = null; });
export function isSaved(word) {
  if (!savedSet) {
    savedSet = new Set();
    for (const v of Object.values(data.vocab)) {
      if (v.deleted) continue;
      if (v.word) savedSet.add(v.word.toLowerCase());
      if (v.lemma) savedSet.add(v.lemma.toLowerCase());
    }
  }
  return savedSet.has(String(word).toLowerCase());
}
export function saveWord(card, sentence) {
  const id = vocabId(card.lemma || card.word);
  const now = Date.now();
  data.vocab[id] = {
    word: card.word, lemma: card.lemma, en: card.english, pos: card.part_of_speech,
    register: card.register, sentence: sentence || '', card,
    createdAt: data.vocab[id]?.createdAt || now, updatedAt: now,
  };
  count('saved');
  saveData();
}
export function removeWord(id) {
  if (!data.vocab[id]) return;
  data.vocab[id] = { deleted: true, updatedAt: Date.now() };
  saveData();
}

// ---------- IndexedDB (transcripts + word card cache, device only) ----------
let dbp;
function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('chileno', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('transcripts');
      r.result.createObjectStore('cache');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
export const idb = {
  get: (store, key) => tx(store, 'readonly', (s) => s.get(key)),
  set: (store, key, val) => tx(store, 'readwrite', (s) => s.put(val, key)),
  del: (store, key) => tx(store, 'readwrite', (s) => s.delete(key)),
  all: async (store) => {
    const d = await db();
    return new Promise((res, rej) => {
      const out = [];
      const c = d.transaction(store).objectStore(store).openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.push({ key: cur.key, value: cur.value }); cur.continue(); } else res(out); };
      c.onerror = () => rej(c.error);
    });
  },
};
