// Windows desktop app: serves the web app from a private app:// origin and updates itself
// from GitHub Releases. The installer replaces the old version in place, and leftover
// downloaded installers are deleted, so old versions don't pile up.
const { app, BrowserWindow, protocol, net, shell, dialog, ipcMain, session, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { autoUpdater } = require('electron-updater');
const { captureAudio, cancelCapture } = require('./capture');

const ROOT = path.join(__dirname, '..');

protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
}]);

if (!app.requestSingleInstanceLock()) app.quit();

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 820, minWidth: 380, minHeight: 500,
    backgroundColor: '#ffffff',
    autoHideMenuBar: true,
    icon: path.join(ROOT, 'icons', 'icon-512.png'),
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  win.loadURL('app://chileno/index.html');
  // Links (GitHub, Groq…) open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) { e.preventDefault(); shell.openExternal(url); }
  });
}

const newer = (a, b) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
};

function cleanOldInstallers() {
  // electron-updater keeps downloaded installers in %LOCALAPPDATA%\chileno-updater\pending.
  // Delete them once they're installed; keep one that is still waiting to be installed.
  const dir = path.join(process.env.LOCALAPPDATA || app.getPath('cache'), `${app.getName().toLowerCase()}-updater`);
  try {
    const pending = path.join(dir, 'pending');
    const files = fs.existsSync(pending) ? fs.readdirSync(pending) : [];
    const exe = files.find((f) => f.endsWith('.exe'));
    const v = exe?.match(/(\d+\.\d+\.\d+)/)?.[1];
    if (!v || !newer(v, app.getVersion())) fs.rmSync(dir, { recursive: true, force: true });
  } catch {}
}

function setupUpdates() {
  if (!app.isPackaged) return;
  cleanOldInstallers();
  // Right after an update the installer is still running and locks its own file: try again later.
  setTimeout(cleanOldInstallers, 30 * 1000);
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', async (info) => {
    const { response } = await dialog.showMessageBox(win, {
      type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0,
      title: 'Update ready', message: `Chileno ${info.version} is ready. Restart to update?`,
    });
    if (response === 0) autoUpdater.quitAndInstall(true, true);
  });
  autoUpdater.on('error', () => {});
  autoUpdater.checkForUpdates().catch(() => {});
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 6 * 60 * 60 * 1000);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

// API keys are also kept in a file (encrypted with Windows' DPAPI when available),
// so they are never lost, even if the page storage is.
const keysFile = () => path.join(app.getPath('userData'), 'keys.json');
function readKeys() {
  try {
    const raw = JSON.parse(fs.readFileSync(keysFile(), 'utf8'));
    if (raw.enc && safeStorage.isEncryptionAvailable()) return JSON.parse(safeStorage.decryptString(Buffer.from(raw.enc, 'base64')));
    return { groq: raw.groq || '', githubToken: raw.githubToken || '' };
  } catch { return { groq: '', githubToken: '' }; }
}
function writeKeys(keys) {
  const clean = { groq: String(keys.groq || ''), githubToken: String(keys.githubToken || '') };
  const body = safeStorage.isEncryptionAvailable()
    ? { enc: safeStorage.encryptString(JSON.stringify(clean)).toString('base64') }
    : clean;
  fs.writeFileSync(keysFile(), JSON.stringify(body));
}
ipcMain.on('chileno:keys:get', (e) => { e.returnValue = readKeys(); });
ipcMain.on('chileno:keys:set', (_e, keys) => {
  const cur = readKeys();
  const next = { groq: keys?.groq || cur.groq, githubToken: keys?.githubToken || cur.githubToken };
  let plain = true;
  try { plain = !fs.readFileSync(keysFile(), 'utf8').includes('"enc"'); } catch {}
  if (!next.groq && !next.githubToken) return;
  if (next.groq !== cur.groq || next.githubToken !== cur.githubToken || plain) {
    try { writeKeys(next); } catch {}
  }
});

// Only YouTube requests are allowed through the native bridge.
const ALLOWED_HOSTS = new Set(['www.youtube.com', 'youtube.com', 'm.youtube.com']);
ipcMain.handle('chileno:http', async (_e, { url, method = 'GET', headers = {}, body } = {}) => {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.hostname)) throw new Error('Host not allowed');
  const r = await net.fetch(url, { method, headers, body });
  return { status: r.status, text: await r.text() };
});

// Records a YouTube video's audio in a hidden, silent player (for videos without captions)
ipcMain.handle('chileno:capture', async (e, { id } = {}) => {
  const wav = await captureAudio(String(id || ''), (p) => {
    if (!e.sender.isDestroyed()) e.sender.send('chileno:capture:progress', p);
  });
  return new Uint8Array(wav);
});
ipcMain.on('chileno:capture:cancel', () => cancelCapture());

app.whenReady().then(() => {
  // The embedded YouTube player refuses to play without a referrer (pages on app:// send none).
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['https://www.youtube.com/*', 'https://www.youtube-nocookie.com/*'] },
    (d, cb) => {
      if (!d.requestHeaders.Referer) d.requestHeaders.Referer = 'https://lucasdonini0.github.io/';
      cb({ requestHeaders: d.requestHeaders });
    });
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
    if (!file.startsWith(ROOT)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
  setupUpdates();
  // Write page storage to disk often, so nothing is lost if the app is closed abruptly (e.g. by an update)
  setInterval(() => session.defaultSession.flushStorageData(), 15 * 1000);
});

app.on('window-all-closed', () => app.quit());
