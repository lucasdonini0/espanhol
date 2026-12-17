// Records the audio of a YouTube video by playing it in a hidden, silent window.
// Used for videos without captions: YouTube blocks downloading their audio, but its own
// player can still play it. The sound is routed into a recorder instead of the speakers,
// so nothing is heard. It takes as long as the video lasts.
const { BrowserWindow, session } = require('electron');

const RATE = 16000; // Whisper works at 16 kHz mono

// Runs inside the YouTube page.
const PAGE_SCRIPT = `(() => {
  if (window.__cap) return;
  const RATE = ${RATE};
  const S = window.__cap = { state: 'loading', t: 0, dur: 0, chunks: [], loud: 0, err: '' };
  const player = () => document.getElementById('movie_player');
  const isAd = () => !!player()?.classList.contains('ad-showing');
  let v, ctx;
  const setup = () => {
    v = document.querySelector('video');
    if (!v) return false;
    ctx = new AudioContext({ sampleRate: RATE });
    const src = ctx.createMediaElementSource(v); // the sound now goes only here, not to the speakers
    const proc = ctx.createScriptProcessor(4096, 2, 1);
    src.connect(proc);
    proc.connect(ctx.destination); // needed for the processor to run; its output stays silent
    proc.onaudioprocess = (e) => {
      if (v.paused || v.seeking || v.ended || v.readyState < 3 || isAd()) return;
      const n = e.inputBuffer.numberOfChannels;
      const L = e.inputBuffer.getChannelData(0), R = n > 1 ? e.inputBuffer.getChannelData(1) : L;
      const pcm = new Int16Array(L.length);
      for (let i = 0; i < L.length; i++) {
        const x = Math.max(-1, Math.min(1, (L[i] + R[i]) / 2));
        pcm[i] = x * 32767;
        if (x > 0.01 || x < -0.01) S.loud++;
      }
      const start = v.currentTime - L.length / RATE - (ctx.baseLatency || 0);
      S.chunks.push([Math.max(0, start), pcm]);
    };
    v.addEventListener('ended', () => { if (!isAd()) S.state = 'done'; });
    return true;
  };
  const tick = () => {
    const err = document.querySelector('.ytp-error-content-wrap-reason, .ytp-error');
    if (err && err.innerText.trim()) { S.state = 'error'; S.err = err.innerText.trim().split('\\n')[0]; return; }
    if (!v && !setup()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (v.paused && !v.ended) v.play().catch(() => {});
    if (!isAd()) {
      S.t = v.currentTime;
      if (v.duration && isFinite(v.duration)) S.dur = v.duration;
      if (S.state === 'loading' && v.currentTime > 0) S.state = 'recording';
      if (S.dur && v.currentTime >= S.dur - 0.3 && S.state === 'recording') S.state = 'done';
    }
  };
  setInterval(tick, 500);
  // Silence for the whole video means the sound couldn't be captured
  window.__capWav = () => {
    const total = Math.ceil((S.dur || S.t) * RATE);
    const pcm = new Int16Array(total);
    for (const [t, c] of S.chunks) {
      const at = Math.round(t * RATE);
      if (at < total) pcm.set(c.subarray(0, total - at), at);
    }
    const head = new DataView(new ArrayBuffer(44));
    const w = (o, s) => [...s].forEach((ch, i) => head.setUint8(o + i, ch.charCodeAt(0)));
    w(0, 'RIFF'); head.setUint32(4, 36 + pcm.byteLength, true); w(8, 'WAVE'); w(12, 'fmt ');
    head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
    head.setUint32(24, RATE, true); head.setUint32(28, RATE * 2, true); head.setUint16(32, 2, true);
    head.setUint16(34, 16, true); w(36, 'data'); head.setUint32(40, pcm.byteLength, true);
    window.__capBytes = new Uint8Array(44 + pcm.byteLength);
    window.__capBytes.set(new Uint8Array(head.buffer), 0);
    window.__capBytes.set(new Uint8Array(pcm.buffer), 44);
    S.chunks = [];
    return window.__capBytes.length;
  };
  window.__capPart = (from, len) => new Promise((ok) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.readAsDataURL(new Blob([window.__capBytes.subarray(from, from + len)]));
  });
})();`;

let active = null; // only one recording at a time

function cancelCapture() {
  if (active) active.cancel();
}

/** Plays the video hidden and returns its audio as a 16 kHz mono WAV (Buffer). */
function captureAudio(id, onProgress) {
  if (!/^[\w-]{11}$/.test(id)) return Promise.reject(new Error('Bad video id'));
  cancelCapture();
  const ses = session.fromPartition('chileno-capture');
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/*'] }, (d, cb) => {
    if (!d.requestHeaders.Referer) d.requestHeaders.Referer = 'https://lucasdonini0.github.io/';
    cb({ requestHeaders: d.requestHeaders });
  });
  const w = new BrowserWindow({
    show: false, width: 640, height: 360,
    webPreferences: { session: ses, sandbox: true, contextIsolation: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  w.webContents.setAudioMuted(true); // extra safety: never play through the speakers
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  return new Promise((resolve, reject) => {
    let done = false, timer, started = Date.now();
    const finish = (err, val) => {
      if (done) return;
      done = true;
      clearInterval(timer);
      active = null;
      if (!w.isDestroyed()) w.destroy();
      err ? reject(err) : resolve(val);
    };
    active = { cancel: () => finish(new Error('Cancelled')) };
    w.on('closed', () => finish(new Error('Cancelled')));

    const collect = async () => {
      const size = await w.webContents.executeJavaScript('window.__capWav()');
      const parts = [];
      const STEP = 2 * 1024 * 1024;
      for (let i = 0; i < size; i += STEP) {
        parts.push(Buffer.from(await w.webContents.executeJavaScript(`window.__capPart(${i}, ${STEP})`), 'base64'));
      }
      return Buffer.concat(parts);
    };

    w.webContents.on('did-finish-load', () => {
      if (timer) return;
      w.webContents.executeJavaScript(PAGE_SCRIPT).catch(() => {});
      timer = setInterval(async () => {
        if (done) return;
        try {
          const s = await w.webContents.executeJavaScript('window.__cap && { state: __cap.state, t: __cap.t, dur: __cap.dur, loud: __cap.loud, err: __cap.err }');
          if (!s) return;
          onProgress?.({ t: s.t, dur: s.dur });
          if (s.state === 'error') return finish(new Error(`YouTube: ${s.err}`));
          if (s.state === 'loading' && Date.now() - started > 45000) return finish(new Error('The video did not start playing. Try again later.'));
          if (s.state === 'recording' && s.t > 20 && !s.loud) return finish(new Error('Could not capture the sound of this video.'));
          if (s.state === 'done') {
            clearInterval(timer);
            finish(null, await collect());
          }
        } catch (e) {
          if (!done) finish(w.isDestroyed() ? new Error('Cancelled') : e);
        }
      }, 1000);
    });
    w.loadURL(`https://www.youtube.com/embed/${id}?autoplay=1&controls=0&rel=0&playsinline=1`).catch((e) => finish(new Error('Could not open the video: ' + e.message)));
  });
}

module.exports = { captureAudio, cancelCapture };
