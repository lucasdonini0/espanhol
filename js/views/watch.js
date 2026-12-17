import { transcribe, translateLines } from '../ai.js';
import { audioChunks } from '../audio.js';
import { idb, count, isSaved, setVideoPlaying } from '../store.js';
import { $, esc, wordSpans, fmtClock, errorBox, toast } from '../ui.js';
import { showWordCard } from '../wordcard.js';
import { icon } from '../icons.js';
import { parseYouTubeId, canReadYouTube, youTubeTranscript, youTubePlayer } from '../youtube.js';

let current = null; // { id, file?, url?, yt?, tr, resumeAt }
let active = null;  // the playing video: <video> or the YouTube player wrapper
const prefs = { en: false, caps: true, autoPause: false };

const fileId = (f) => `${f.name}|${f.size}|${f.lastModified}`;

export function mount(root) {
  if (current) { renderPlayer(root); }
  else renderPicker(root);
  return () => {
    setVideoPlaying(false);
    if (active && current) current.resumeAt = active.currentTime;
    active?.destroy?.();
    active = null;
  };
}

async function renderPicker(root, err = '') {
  root.innerHTML = `
    <div class="stagger">
    <div class="hero"><h1>Watch with <span class="g">captions</span></h1><p>Any Spanish video gets subtitles. Tap a word to learn it and hear it.</p></div>
    ${err ? errorBox(err) + '<div style="height:14px"></div>' : ''}
    <label class="dropzone" id="drop">
      <div class="bubble">${icon('film')}</div>
      <div class="t">Choose a Spanish video</div>
      <div class="muted small">MP4, WebM, MOV… or drag it here</div>
      <input type="file" accept="video/*,audio/*" id="file" hidden>
    </label>
    <div>
      <div class="or">OR</div>
      <div class="url-row">
        <div class="in">${icon('youtube', 'yt')}<input type="url" id="ytUrl" placeholder="Paste a YouTube link…" ${canReadYouTube() ? '' : 'disabled'}></div>
        <button class="btn primary" id="ytGo" ${canReadYouTube() ? '' : 'disabled'}>${icon('play')} Open</button>
      </div>
      ${canReadYouTube() ? '<div class="muted small" style="margin:8px 4px 0">Uses the video\'s Spanish captions from YouTube (automatic ones too).</div>'
        : '<div class="muted small" style="margin:8px 4px 0">YouTube links work in the PC and Android apps (Settings → Apps).</div>'}
    </div>
    <div class="card" style="margin-top:16px">
      <h2>${icon('clock')} Captioned before</h2>
      <div class="muted small" style="margin-bottom:6px">Saved on this device. Pick the same file again and the captions load instantly.</div>
      <div id="lib"><span class="spinner"></span></div>
    </div>
    </div>`;
  const input = $('#file', root), drop = $('#drop', root);
  input.onchange = () => input.files[0] && openFile(root, input.files[0]);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); e.dataTransfer.files[0] && openFile(root, e.dataTransfer.files[0]); };
  const ytUrl = $('#ytUrl', root);
  const goYt = () => {
    const id = parseYouTubeId(ytUrl.value);
    if (!id) { toast('That doesn’t look like a YouTube link'); return; }
    openYouTube(root, id);
  };
  $('#ytGo', root).onclick = goYt;
  ytUrl.onkeydown = (e) => { if (e.key === 'Enter') goYt(); };

  const items = (await idb.all('transcripts').catch(() => [])).sort((a, b) => b.value.createdAt - a.value.createdAt);
  $('#lib', root).innerHTML = items.length ? items.map(({ key, value }) => `
    <div class="lib-item" ${value.youtube ? `data-yt="${esc(value.youtube)}" style="cursor:pointer"` : `data-file="1" style="cursor:pointer"`}>
      <div class="lib-ic ${value.youtube ? 'red' : ''}">${icon(value.youtube ? 'youtube' : 'film')}</div>
      <div class="grow"><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(value.name)}</div><div class="muted small">${value.segments.length} lines · ${fmtClock(value.segments.at(-1)?.end)} · ${new Date(value.createdAt).toLocaleDateString()}</div></div>
      <button class="btn icon ghost danger" data-del="${esc(key)}" title="Delete">${icon('trash')}</button>
    </div>`).join('') : '<div class="muted small" style="padding:6px 0">Nothing yet.</div>';
  root.querySelectorAll('[data-del]').forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    await idb.del('transcripts', b.dataset.del); renderPicker(root);
  });
  root.querySelectorAll('[data-yt]').forEach((el) => el.onclick = () => openYouTube(root, el.dataset.yt));
  root.querySelectorAll('[data-file]').forEach((el) => el.onclick = () => input.click());
}

async function openFile(root, file) {
  const id = fileId(file);
  let tr = await idb.get('transcripts', id).catch(() => null);
  if (!tr) {
    root.innerHTML = `
      <div class="hero"><h1>Captioning<span class="g">…</span></h1></div>
      <div class="card stack">
        <div class="row"><div class="lib-ic">${icon('film')}</div><b class="grow">${esc(file.name)}</b><span class="spinner"></span></div>
        <div id="st" class="muted">Preparing…</div>
        <div class="progress"><div id="bar"></div></div>
        <div class="muted small">Keep this screen open. A 10-minute video usually takes under a minute.</div>
      </div>`;
    const st = $('#st', root), bar = $('#bar', root);
    try {
      const chunks = await audioChunks(file, (m) => { st.textContent = m; });
      const segments = [];
      for (let i = 0; i < chunks.length; i++) {
        st.textContent = chunks.length > 1 ? `Transcribing part ${i + 1} of ${chunks.length}…` : 'Transcribing…';
        bar.style.width = `${(i / chunks.length) * 100 + 5}%`;
        const segs = await transcribe(chunks[i].blob, chunks[i].name);
        segs.forEach((s) => segments.push({ start: s.start + chunks[i].offset, end: s.end + chunks[i].offset, text: s.text }));
      }
      bar.style.width = '100%';
      if (!segments.length) throw new Error('No speech was found in this video.');
      tr = { name: file.name, segments, en: null, createdAt: Date.now() };
      await idb.set('transcripts', id, tr);
      count('videos');
    } catch (e) {
      return renderPicker(root, e.message);
    }
  }
  if (current?.url) URL.revokeObjectURL(current.url);
  current = { id, file, url: URL.createObjectURL(file), tr, resumeAt: 0 };
  renderPlayer(root);
}

async function openYouTube(root, ytId) {
  const id = 'yt|' + ytId;
  let tr = await idb.get('transcripts', id).catch(() => null);
  if (!tr) {
    root.innerHTML = `
      <div class="hero"><h1>Loading<span class="g">…</span></h1></div>
      <div class="card stack">
        <div class="row"><div class="lib-ic red">${icon('youtube')}</div><b class="grow">Getting the Spanish captions from YouTube</b><span class="spinner"></span></div>
      </div>`;
    try {
      const r = await youTubeTranscript(ytId);
      tr = { name: r.title, youtube: ytId, auto: r.auto, segments: r.segments, en: null, createdAt: Date.now() };
      await idb.set('transcripts', id, tr);
      count('videos');
    } catch (e) {
      return renderPicker(root, e.message);
    }
  }
  if (current?.url) URL.revokeObjectURL(current.url);
  current = { id, yt: ytId, tr, resumeAt: 0 };
  renderPlayer(root);
}

async function renderPlayer(root) {
  const { tr } = current;
  root.innerHTML = `
    <div class="row" style="margin-bottom:10px">
      <button class="btn sm" id="back">${icon('back')} Videos</button>
      <div class="grow muted small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600">${esc(tr.name)}</div>
    </div>
    <div class="player-wrap" id="pw">
      ${current.yt
        ? `<iframe class="yt" id="ytf" src="https://www.youtube.com/embed/${esc(current.yt)}?enablejsapi=1&playsinline=1&rel=0&cc_load_policy=0&iv_load_policy=3&fs=0" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture"></iframe>`
        : `<video id="vid" src="${current.url}" controls playsinline controlslist="nofullscreen"></video>`}
      <div class="cap" id="cap"></div>
    </div>
    <div class="player-tools">
      <button class="btn sm" id="prev" title="Previous line (Shift+←)">${icon('prev')}</button>
      <button class="btn sm" id="again" title="Replay line (R)">${icon('replay')} Replay</button>
      <button class="btn sm" id="next" title="Next line (Shift+→)">${icon('next')}</button>
      <div class="seg" id="speed"><button data-r="0.75">0.75×</button><button data-r="1">1×</button></div>
      <button class="btn sm ${prefs.en ? 'on' : ''}" id="tgEn">${icon('translate')} <span>English</span></button>
      <button class="btn sm ${prefs.caps ? 'on' : ''}" id="tgCaps">${icon('captions')} Captions</button>
      <button class="btn sm ${prefs.autoPause ? 'on' : ''}" id="tgPause">${icon('pause')} Pause each line</button>
      <button class="btn sm" id="fs" title="Fullscreen">${icon('expand')}</button>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="row"><h2 class="grow" style="margin:0">${icon('book')} Transcript</h2><span class="muted small">Tap a word to learn it · tap a time to jump</span></div>
      <div class="transcript" id="tl"></div>
    </div>`;

  const cap = $('#cap', root), tl = $('#tl', root);
  const mine = current;
  const v = current.yt ? await youTubePlayer($('#ytf', root)) : $('#vid', root);
  if (current !== mine || !root.contains(cap)) { v.destroy?.(); return; } // user left while loading
  active = v;
  if (current.yt && current.resumeAt) v.currentTime = current.resumeAt;
  const segs = tr.segments;
  let idx = -1, pausedForLine = -1;

  const drawTranscript = () => {
    tl.innerHTML = segs.map((s, i) => `
      <div class="seg-line" data-i="${i}">
        <div class="t" data-seek="${i}">${fmtClock(s.start)}</div>
        <div class="grow"><div>${wordSpans(s.text, isSaved)} <button class="btn icon ghost say" data-say="${esc(s.text)}" title="Read aloud">${icon('volume')}</button></div>${prefs.en && tr.en?.[i] ? `<div class="en">${esc(tr.en[i])}</div>` : ''}</div>
      </div>`).join('');
  };
  const drawCap = () => {
    const s = segs[idx];
    if (!s || !prefs.caps) { cap.innerHTML = ''; return; }
    cap.innerHTML = `<div><span class="cap-line">${wordSpans(s.text, isSaved)}</span></div>` +
      (prefs.en && tr.en?.[idx] ? `<div class="cap-en"><span>${esc(tr.en[idx])}</span></div>` : '');
  };
  const findIdx = (t) => {
    for (let i = 0; i < segs.length; i++) if (t >= segs[i].start - 0.05 && t < (segs[i + 1]?.start ?? Infinity)) return t <= segs[i].end + 0.6 ? i : -1;
    return -1;
  };
  const lineAt = (t) => { let k = 0; for (let i = 0; i < segs.length; i++) if (segs[i].start <= t + 0.05) k = i; return k; };
  const seekLine = (i) => { i = Math.max(0, Math.min(segs.length - 1, i)); v.currentTime = segs[i].start + 0.01; pausedForLine = -1; v.play(); };

  v.addEventListener('timeupdate', () => {
    const ni = findIdx(v.currentTime);
    if (prefs.autoPause && idx >= 0 && ni !== idx && pausedForLine !== idx && !v.paused) {
      pausedForLine = idx; v.pause(); return;
    }
    if (ni !== idx) {
      idx = ni; drawCap();
      tl.querySelector('.now')?.classList.remove('now');
      const el = tl.querySelector(`[data-i="${idx}"]`);
      if (el) { el.classList.add('now'); if (!v.paused) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }
  });
  v.addEventListener('play', () => setVideoPlaying(true));
  v.addEventListener('pause', () => setVideoPlaying(false));
  v.addEventListener('ended', () => setVideoPlaying(false));
  v.addEventListener('loadedmetadata', () => { if (current.resumeAt) v.currentTime = current.resumeAt; });

  const onWord = (e) => {
    const w = e.target.closest('.w');
    if (w) {
      const wasPlaying = !v.paused;
      v.pause();
      const line = w.closest('[data-i]') ? segs[+w.closest('[data-i]').dataset.i].text : segs[idx]?.text;
      if (document.fullscreenElement) document.exitFullscreen();
      showWordCard(w.dataset.word, line, {
        onClose: () => { if (wasPlaying) v.play(); },
        onSavedChange: () => { drawCap(); drawTranscript(); },
      });
      return;
    }
    const t = e.target.closest('[data-seek]');
    if (t) seekLine(+t.dataset.seek);
  };
  cap.onclick = onWord; tl.onclick = onWord;

  $('#back', root).onclick = () => {
    v.pause(); v.destroy?.(); active = null;
    if (current.url) URL.revokeObjectURL(current.url);
    current = null; renderPicker(root);
  };
  $('#prev', root).onclick = () => seekLine(lineAt(v.currentTime) - 1);
  $('#next', root).onclick = () => seekLine(lineAt(v.currentTime) + 1);
  $('#again', root).onclick = () => seekLine(lineAt(v.currentTime));
  const speed = $('#speed', root);
  const drawSpeed = () => speed.querySelectorAll('button').forEach((b) => b.classList.toggle('active', +b.dataset.r === v.playbackRate));
  speed.onclick = (e) => { const b = e.target.closest('button'); if (b) { v.playbackRate = +b.dataset.r; drawSpeed(); } };
  drawSpeed();
  $('#tgCaps', root).onclick = (e) => { prefs.caps = !prefs.caps; e.currentTarget.classList.toggle('on', prefs.caps); drawCap(); };
  $('#tgPause', root).onclick = (e) => { prefs.autoPause = !prefs.autoPause; e.currentTarget.classList.toggle('on', prefs.autoPause); };
  $('#fs', root).onclick = () => { const pw = $('#pw', root); document.fullscreenElement ? document.exitFullscreen() : pw.requestFullscreen?.(); };
  $('#tgEn', root).onclick = async (e) => {
    const btn = e.currentTarget, label = btn.querySelector('span');
    if (!prefs.en && !tr.en) {
      btn.disabled = true; label.textContent = 'Translating…';
      try {
        const out = [];
        for (let i = 0; i < segs.length; i += 30) {
          const part = segs.slice(i, i + 30).map((s) => s.text);
          const en = await translateLines(part);
          for (let k = 0; k < part.length; k++) out.push(en[k] || '');
        }
        tr.en = out;
        await idb.set('transcripts', current.id, tr);
      } catch (err) { toast(err.message, 5000); btn.disabled = false; label.textContent = 'English'; return; }
      btn.disabled = false; label.textContent = 'English';
    }
    prefs.en = !prefs.en;
    btn.classList.toggle('on', prefs.en);
    drawCap(); drawTranscript();
  };

  root.onkeydown = null;
  drawTranscript();
}

// Keyboard shortcuts on desktop
document.addEventListener('keydown', (e) => {
  const v = active;
  if (!v || /input|textarea/i.test(document.activeElement?.tagName) || !document.getElementById('sheet').classList.contains('hidden')) return;
  if (e.code === 'Space') { e.preventDefault(); v.paused ? v.play() : v.pause(); }
  if (e.key === 'ArrowLeft' && e.shiftKey) { e.preventDefault(); document.getElementById('prev')?.click(); }
  if (e.key === 'ArrowRight' && e.shiftKey) { e.preventDefault(); document.getElementById('next')?.click(); }
  if (e.key.toLowerCase() === 'r') document.getElementById('again')?.click();
});
