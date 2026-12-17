// Android app: checks GitHub Releases for a newer APK and installs it over the old one.
// The native side deletes previously downloaded APKs, so old versions never pile up.
// (The Windows app updates itself from the same releases in electron/main.js.)
import { openSheet, closeSheet, esc, toast } from './ui.js';

const REPO = 'lucasdonini0/espanhol';

const newer = (a, b) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
};

export async function checkForUpdate() {
  const cap = window.Capacitor;
  if (!cap?.isNativePlatform?.() || cap.getPlatform() !== 'android') return;
  const Updater = cap.Plugins.AppUpdater;
  if (!Updater) return;
  try {
    await Updater.cleanup(); // delete APKs left over from the last update
    const { version } = await Updater.getVersion();
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { cache: 'no-store' });
    if (!r.ok) return;
    const rel = await r.json();
    const latest = (rel.tag_name || '').replace(/^v/, '');
    const apk = rel.assets?.find((a) => a.name.endsWith('.apk'));
    if (!apk || !newer(latest, version)) return;
    const body = openSheet(`
      <h2>Update available</h2>
      <div class="muted">Version ${esc(latest)} is ready (you have ${esc(version)}).</div>
      <div class="row" style="margin-top:16px">
        <button class="btn primary grow" id="upd">Update now</button>
        <button class="btn" data-close>Later</button>
      </div>`);
    body.querySelector('#upd').onclick = async (e) => {
      e.target.disabled = true;
      e.target.innerHTML = '<span class="spinner"></span> Downloading…';
      try {
        await Updater.downloadAndInstall({ url: apk.browser_download_url, version: latest });
        closeSheet();
      } catch (err) {
        toast(err.message || 'Update failed', 5000);
        e.target.disabled = false;
        e.target.textContent = 'Update now';
      }
    };
  } catch { /* offline: try next time */ }
}
