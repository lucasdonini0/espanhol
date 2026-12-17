// YouTube support: reads the video's Spanish captions (YouTube's own, incl. auto-generated)
// and plays the video with the official embedded player.
// Needs the PC or Android app: browsers block these requests from a web page.

export function parseYouTubeId(text) {
  const s = String(text || '').trim();
  const m = s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/i) || s.match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}

export function canReadYouTube() {
  return !!(window.chilenoNative?.request || window.Capacitor?.isNativePlatform?.());
}

async function nativeRequest({ url, method = 'GET', headers = {}, body }) {
  if (window.chilenoNative?.request) return window.chilenoNative.request({ url, method, headers, body });
  const http = window.Capacitor?.Plugins?.CapacitorHttp;
  if (http) {
    const r = await http.request({ url, method, headers, data: body ? JSON.parse(body) : undefined, responseType: 'text' });
    return { status: r.status, text: typeof r.data === 'string' ? r.data : JSON.stringify(r.data) };
  }
  throw new Error('YouTube links work in the Chileno app for PC and Android.');
}

const CLIENTS = [
  { clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 34, ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip' },
  { clientName: 'IOS', clientVersion: '20.10.4', deviceModel: 'iPhone16,2', ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)' },
];

async function nativeBytes(url, headers = {}) {
  if (window.chilenoNative?.requestBytes) return window.chilenoNative.requestBytes({ url, headers });
  const http = window.Capacitor?.Plugins?.CapacitorHttp;
  if (http) {
    const r = await http.request({ url, method: 'GET', headers, responseType: 'arraybuffer' });
    const bin = atob(r.data || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { status: r.status, bytes };
  }
  throw new Error('Downloading needs the Chileno app for PC or Android.');
}

let audioFormats = {}; // videoId → audio formats seen in the player responses

async function playerInfo(id) {
  let best = null;
  audioFormats[id] = [];
  for (const { ua, ...client } of CLIENTS) {
    const r = await nativeRequest({
      url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': ua },
      body: JSON.stringify({ context: { client: { ...client, hl: 'es' } }, videoId: id }),
    });
    if (r.status !== 200) continue;
    const j = JSON.parse(r.text);
    // Media links only work when fetched as the same app that asked for them
    audioFormats[id].push(...(j.streamingData?.adaptiveFormats || []).filter((f) => f.url && /^audio\//.test(f.mimeType)).map((f) => ({ ...f, ua })));
    const score = (x) => (x.playabilityStatus?.status === 'OK' ? 2 : 0) + (x.captions ? 1 : 0);
    if (!best || score(j) > score(best)) best = j;
    if (best.captions && audioFormats[id].length) break;
  }
  return best;
}

/** Returns { title, segments:[{start,end,text}], auto } using the video's Spanish captions. */
export async function youTubeTranscript(id) {
  const info = await playerInfo(id);
  if (!info) throw new Error('Could not reach YouTube. Check your internet connection.');
  const status = info.playabilityStatus?.status;
  if (status && status !== 'OK') throw new Error(info.playabilityStatus?.reason || 'This video is not available.');
  const tracks = info.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  const es = tracks.filter((t) => /^es/i.test(t.languageCode));
  const track = es.find((t) => t.kind !== 'asr' && /^es-(CL|419|US|MX)/i.test(t.languageCode))
    || es.find((t) => t.kind !== 'asr') || es.find((t) => t.kind === 'asr');
  if (!track) return { title: info.videoDetails?.title || 'YouTube video', noCaptions: true };
  const r = await nativeRequest({ url: track.baseUrl.replace(/&fmt=[^&]*/, '') + '&fmt=json3' });
  if (r.status !== 200) throw new Error(`YouTube captions failed (${r.status}).`);
  const segments = toSegments(JSON.parse(r.text), track.kind === 'asr');
  if (!segments.length) throw new Error('The Spanish captions of this video are empty.');
  return { title: info.videoDetails?.title || 'YouTube video', segments, auto: track.kind === 'asr' };
}

/** Downloads the smallest audio stream of a video (for Whisper). Returns a File. */
export async function youTubeAudio(id, onProgress) {
  const fmts = (audioFormats[id] || []).filter((f) => /mp4|webm/.test(f.mimeType))
    .sort((a, b) => (a.bitrate || 0) - (b.bitrate || 0));
  // Smallest stream that is still fine for speech (≥ 40 kbps)
  const f = fmts.find((x) => (x.bitrate || 0) >= 40000) || fmts[0];
  if (!f) throw new Error('YouTube did not offer a download for this video.');
  const total = +f.contentLength || 0;
  const CHUNK = 4 * 1024 * 1024; // YouTube throttles big single requests: download in pieces
  const parts = [];
  let got = 0;
  for (let start = 0; !total || start < total; start += CHUNK) {
    const end = total ? Math.min(start + CHUNK, total) - 1 : start + CHUNK - 1;
    const r = await nativeBytes(`${f.url}&range=${start}-${end}`, { 'User-Agent': f.ua });
    if (r.status === 403) throw new Error('YouTube blocked the audio download of this video, so it can\'t be captioned automatically. Download the video and open the file instead.');
    if (r.status !== 200 && r.status !== 206) throw new Error(`Download failed (${r.status}). Try again later.`);
    parts.push(r.bytes);
    got += r.bytes.length;
    onProgress?.(total ? got / total : 0);
    if (!total && r.bytes.length < CHUNK) break;
  }
  const mime = f.mimeType.split(';')[0];
  return new File(parts, `audio.${mime.includes('webm') ? 'webm' : 'm4a'}`, { type: mime });
}

// Caption events → readable lines. Auto captions come word by word, so they are regrouped
// into sentence-sized lines (break on punctuation, pauses, or ~7 s / 90 characters).
function toSegments(j, auto) {
  const words = [];
  for (const ev of j.events || []) {
    if (!ev.segs) continue;
    const t0 = (ev.tStartMs || 0) / 1000;
    const dur = (ev.dDurationMs || 0) / 1000;
    if (!auto) {
      const text = ev.segs.map((s) => s.utf8).join('').replace(/\s+/g, ' ').trim();
      if (text) words.push({ t: t0, end: t0 + dur, text, line: true });
      continue;
    }
    for (const s of ev.segs) {
      const text = (s.utf8 || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      words.push({ t: t0 + (s.tOffsetMs || 0) / 1000, end: t0 + dur, text });
    }
  }
  const clean = (t) => t.replace(/[♪♫]/g, '').replace(/\s+/g, ' ').trim();
  if (!auto) return words.map((w) => ({ start: w.t, end: w.end, text: clean(w.text) })).filter((w) => w.text);
  const out = [];
  let cur = null;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!cur) cur = { start: w.t, end: w.t, text: '' };
    cur.text = (cur.text + ' ' + w.text).trim();
    const next = words[i + 1];
    cur.end = next ? Math.min(next.t, w.end) : w.end;
    const gap = next ? next.t - w.t : 99;
    if (!next || /[.!?…]$/.test(w.text) || gap > 1.4 || cur.end - cur.start > 7 || cur.text.length > 90) {
      cur.text = clean(cur.text);
      if (cur.text) out.push(cur);
      cur = null;
    }
  }
  return out;
}

// ---------- Embedded player with a <video>-like interface ----------
let apiPromise;
function loadApi() {
  apiPromise ||= new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  });
  return apiPromise;
}

/** Turns an <iframe> into an object that behaves like a <video> element for the Watch view. */
export async function youTubePlayer(iframe) {
  const YT = await loadApi();
  const listeners = {};
  const emit = (type) => (listeners[type] || []).forEach((fn) => fn());
  let state = -1;
  let ready = false;
  const player = await new Promise((resolve) => {
    const p = new YT.Player(iframe, {
      events: {
        onReady: () => { ready = true; resolve(p); emit('loadedmetadata'); },
        onStateChange: (e) => {
          state = e.data;
          if (state === 1) {
            // Hide YouTube's own subtitles: the app shows its own, tappable ones
            try { p.unloadModule('captions'); p.unloadModule('cc'); } catch {}
            emit('play');
          }
          if (state === 2) emit('pause');
          if (state === 0) emit('ended');
        },
      },
    });
  });
  const timer = setInterval(() => { if (ready && state === 1) emit('timeupdate'); }, 200);
  return {
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    get currentTime() { return player.getCurrentTime?.() || 0; },
    set currentTime(t) { player.seekTo(t, true); emit('timeupdate'); },
    get paused() { return state !== 1 && state !== 3; },
    get playbackRate() { return player.getPlaybackRate?.() || 1; },
    set playbackRate(r) { player.setPlaybackRate(r); },
    play() { player.playVideo(); return Promise.resolve(); },
    pause() { player.pauseVideo(); },
    destroy() { clearInterval(timer); try { player.destroy(); } catch {} },
  };
}
