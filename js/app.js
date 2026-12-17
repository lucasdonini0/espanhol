import { data, local, setActiveFeature } from './store.js';
import { startAutoSync, sync, onSyncStatus } from './sync.js';
import { $, $$, toast } from './ui.js';
import { speak } from './tts.js';
import { checkForUpdate } from './updater.js';
import { icon, FLAG } from './icons.js';
import * as watch from './views/watch.js';
import * as translate from './views/translate.js';
import * as chat from './views/chat.js';
import * as practice from './views/practice.js';
import * as words from './views/words.js';
import * as progress from './views/progress.js';
import * as settings from './views/settings.js';

const VIEWS = {
  watch: { mod: watch, feature: 'video' },
  translate: { mod: translate, feature: 'translate' },
  practice: { mod: practice, feature: 'practice' },
  chat: { mod: chat, feature: 'chat' },
  words: { mod: words, feature: 'words' },
  progress: { mod: progress, feature: null },
  settings: { mod: settings, feature: null },
};

// Static chrome: icons + flag
$('#logo').innerHTML = FLAG;
$('#gear').innerHTML = icon('settings');

// Light / dark theme (light by default)
const drawTheme = () => {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('#themeBtn').innerHTML = dark ? `${icon('sun')}<span>Light</span>` : `${icon('moon')}<span>Dark</span>`;
  document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#ffffff';
};
$('#themeBtn').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('chileno.theme', next);
  drawTheme();
};
drawTheme();
$$('.tabbar button').forEach((b) => b.insertAdjacentHTML('afterbegin', icon(b.dataset.ic)));
const TABS = ['watch', 'translate', 'practice', 'chat', 'words', 'progress'];

let cleanup = null;
function route() {
  let name = location.hash.slice(1) || 'watch';
  if (!VIEWS[name]) name = 'watch';
  cleanup?.();
  const root = $('#view');
  root.onclick = null;
  root.innerHTML = '';
  root.classList.remove('page'); void root.offsetWidth; root.classList.add('page');
  setActiveFeature(VIEWS[name].feature);
  cleanup = VIEWS[name].mod.mount(root) || null;
  $$('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
  const i = TABS.indexOf(name);
  $('#tabInd').style.setProperty('--i', i);
  $('#tabInd').style.opacity = i < 0 ? '0' : '';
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
  $('#syncLabel').textContent = state === 'off' ? 'Not synced' : state === 'busy' ? 'Syncing' : state === 'err' ? 'Sync error' : 'Synced';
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
