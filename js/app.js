import { data, local, setActiveFeature } from './store.js';
import { startAutoSync, sync, onSyncStatus } from './sync.js';
import { $, $$, toast } from './ui.js';
import { speak } from './tts.js';
import { checkForUpdate } from './updater.js';
import * as watch from './views/watch.js';
import * as translate from './views/translate.js';
import * as chat from './views/chat.js';
import * as words from './views/words.js';
import * as progress from './views/progress.js';
import * as settings from './views/settings.js';

const VIEWS = {
  watch: { mod: watch, feature: 'video' },
  translate: { mod: translate, feature: 'translate' },
  chat: { mod: chat, feature: 'chat' },
  words: { mod: words, feature: 'words' },
  progress: { mod: progress, feature: null },
  settings: { mod: settings, feature: null },
};

let cleanup = null;
function route() {
  let name = location.hash.slice(1) || 'watch';
  if (!VIEWS[name]) name = 'watch';
  cleanup?.();
  const root = $('#view');
  root.onclick = null;
  root.innerHTML = '';
  setActiveFeature(VIEWS[name].feature);
  cleanup = VIEWS[name].mod.mount(root) || null;
  $$('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
  window.scrollTo(0, 0);
}

// Any element with data-say reads its text aloud
document.addEventListener('click', (e) => {
  const s = e.target.closest('[data-say]');
  if (s) { e.stopPropagation(); speak(s.dataset.say, { slow: !!s.dataset.slow }); }
}, true);

document.addEventListener('click', (e) => {
  const n = e.target.closest('[data-nav]');
  if (n) { location.hash = n.dataset.nav; }
});
window.addEventListener('hashchange', route);

onSyncStatus(({ state, msg }) => {
  $('#syncDot').className = 'dot ' + ({ ok: 'ok', busy: 'busy', err: 'err' }[state] || '');
  $('#syncLabel').textContent = state === 'off' ? 'Offline' : state === 'busy' ? 'Syncing' : state === 'err' ? 'Sync error' : 'Synced';
  $('#syncBtn').title = msg;
});
$('#syncBtn').onclick = () => {
  if (!local.github.token) { location.hash = 'settings'; return; }
  sync().then(() => { toast('Synced ✓'); route(); }).catch((e) => toast(e.message, 5000));
};

if (!local.github.token && !data.keys.groq && !location.hash) location.hash = 'settings';
route();
startAutoSync();

if ('serviceWorker' in navigator && location.hostname.endsWith('github.io')) navigator.serviceWorker.register('sw.js').catch(() => {});
checkForUpdate();
