import { transcribe, translateLines } from '../ai.js';
import { audioChunks } from '../audio.js';
import { idb, count, isSaved, setVideoPlaying } from '../store.js';
import { $, esc, wordSpans, fmtClock, errorBox, toast } from '../ui.js';
import { showWordCard } from '../wordcard.js';

let current = null; // { id, file, url, t }
const prefs = { en: false, caps: true, autoPause: false };

const fileId = (f) => `${f.name}|${f.size}|${f.lastModified}`;

export function mount(root) {
  if (current) { renderPlayer(root); }
  else renderPicker(root);
  return () => { setVideoPlaying(false); const v = $('video', root); if (v && current) current.resumeAt = v.currentTime; };
}

async function renderPicker(root, err = '') {
  root.innerHTML = `
    <h1>Watch with captions</h1>
    ${err ? errorBox(err) + '<div style="height:12px"></div>' : ''}
    <label class="dropzone" id="drop">
      <div class="big">🎬</div>
      <div><b>Choose a Spanish video</b></div>
      <div class="muted small">MP4, WebM, MOV… It gets captioned automatically. Tap any word to learn it.</div>
      <input type="file" accept="video/*,audio/*" id="file" hidden>
    </label>
    <div class="card" style="margin-top:16px">
      <h2>Captioned before</h2>
      <div class="muted small" style="margin-bottom:6px">Captions are saved on this device. Pick the same file again and they load instantly.</div>
      <div id="lib"><span class="spinner"></span></div>
    </div>`;
  const input = $('#file', root), drop = $('#drop', root);
  input.onchange = () => input.files[0] && openFile(root, input.files[0]);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); e.dataTransfer.files[0] && openFile(root, e.dataTransfer.files[0]); };

  const items = (await idb.all('transcripts').catch(() => [])).sort((a, b) => b.value.createdAt - a.value.createdAt);
  $('#lib', root).innerHTML = items.length ? items.map(({ key, value }) => `
    <div class="lib-item">
      <div class="grow"><div>${esc(value.name)}</div><div class="muted small">${value.segments.length} lines · ${fmtClock(value.segments.at(-1)?.end)} · ${new Date(value.createdAt).toLocaleDateString()}</div></div>
      <button class="btn sm ghost danger" data-del="${esc(key)}">Delete</button>
    </div>`).join('') : '<div class="muted small">Nothing yet.</div>';
  root.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
    await idb.del('transcripts', b.dataset.del); renderPicker(root);
  });
}

async function openFile(root, file) {
  const id = fileId(file);
  let tr = await idb.get('transcripts', id).catch(() => null);
  if (!tr) {
    root.innerHTML = `
      <h1>Captioning…</h1>
      <div class="card stack">
        <div><b>${esc(file.name)}</b></div>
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

function renderPlayer(root) {
  const { tr } = current;
  root.innerHTML = `
    <div class="row" style="margin-bottom:10px">
      <button class="btn sm" id="back">← Videos</button>
      <div class="grow muted small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(tr.name)}</div>
    </div>
    <div class="player-wrap" id="pw">
      <video id="vid" src="${current.url}" controls playsinline controlslist="nofullscreen"></video>
      <div class="cap" id="cap"></div>
    </div>
    <div class="player-tools">
      <button class="btn sm" id="prev" title="Previous line">⏮ Line</button>
      <button class="btn sm" id="again" title="Replay line">↻ Replay</button>
      <button class="btn sm" id="next" title="Next line">Line ⏭</button>
      <div class="seg" id="speed"><button data-r="0.75">0.75×</button><button data-r="1">1×</button></div>
      <button class="btn sm" id="tgEn">${prefs.en ? '✓ ' : ''}English line</button>
      <button class="btn sm" id="tgCaps">${prefs.caps ? '✓ ' : ''}Captions</button>
      <button class="btn sm" id="tgPause">${prefs.autoPause ? '✓ ' : ''}Pause after each line</button>
      <button class="btn sm" id="fs">⛶ Fullscreen</button>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="row"><h2 class="grow" style="margin:0">Transcript</h2><span class="muted small">Tap a word to learn it · tap a time to jump</span></div>
      <div class="transcript" id="tl"></div>
    </div>`;

  const v = $('#vid', root), cap = $('#cap', root), tl = $('#tl', root);
  const segs = tr.segments;
  let idx = -1, pausedForLine = -1;

  const drawTranscript = () => {
    tl.innerHTML = segs.map((s, i) => `
      <div class="seg-line" data-i="${i}">
        <div class="t" data-seek="${i}">${fmtClock(s.start)}</div>
        <div class="grow"><div>${wordSpans(s.text, isSaved)} <button class="btn sm ghost" data-say="${esc(s.text)}" title="Read aloud">🔊</button></div>${prefs.en && tr.en?.[i] ? `<div class="en">${esc(tr.en[i])}</div>` : ''}</div>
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

  $('#back', root).onclick = () => { v.pause(); current.resumeAt = 0; URL.revokeObjectURL(current.url); current = null; renderPicker(root); };
  $('#prev', root).onclick = () => seekLine(lineAt(v.currentTime) - 1);
  $('#next', root).onclick = () => seekLine(lineAt(v.currentTime) + 1);
  $('#again', root).onclick = () => seekLine(lineAt(v.currentTime));
  const speed = $('#speed', root);
  const drawSpeed = () => speed.querySelectorAll('button').forEach((b) => b.classList.toggle('active', +b.dataset.r === v.playbackRate));
  speed.onclick = (e) => { const b = e.target.closest('button'); if (b) { v.playbackRate = +b.dataset.r; drawSpeed(); } };
  drawSpeed();
  $('#tgCaps', root).onclick = (e) => { prefs.caps = !prefs.caps; e.target.textContent = (prefs.caps ? '✓ ' : '') + 'Captions'; drawCap(); };
  $('#tgPause', root).onclick = (e) => { prefs.autoPause = !prefs.autoPause; e.target.textContent = (prefs.autoPause ? '✓ ' : '') + 'Pause after each line'; };
  $('#fs', root).onclick = () => { const pw = $('#pw', root); document.fullscreenElement ? document.exitFullscreen() : pw.requestFullscreen?.(); };
  $('#tgEn', root).onclick = async (e) => {
    const btn = e.target;
    if (!prefs.en && !tr.en) {
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Translating…';
      try {
        const out = [];
        for (let i = 0; i < segs.length; i += 30) {
          const part = segs.slice(i, i + 30).map((s) => s.text);
          const en = await translateLines(part);
          for (let k = 0; k < part.length; k++) out.push(en[k] || '');
        }
        tr.en = out;
        await idb.set('transcripts', current.id, tr);
      } catch (err) { toast(err.message, 5000); btn.disabled = false; btn.textContent = 'English line'; return; }
      btn.disabled = false;
    }
    prefs.en = !prefs.en;
    btn.textContent = (prefs.en ? '✓ ' : '') + 'English line';
    drawCap(); drawTranscript();
  };

  root.onkeydown = null;
  drawTranscript();
}

// Keyboard shortcuts on desktop
document.addEventListener('keydown', (e) => {
  const v = document.getElementById('vid');
  if (!v || /input|textarea/i.test(document.activeElement?.tagName) || !document.getElementById('sheet').classList.contains('hidden')) return;
  if (e.code === 'Space') { e.preventDefault(); v.paused ? v.play() : v.pause(); }
  if (e.key === 'ArrowLeft' && e.shiftKey) { e.preventDefault(); document.getElementById('prev')?.click(); }
  if (e.key === 'ArrowRight' && e.shiftKey) { e.preventDefault(); document.getElementById('next')?.click(); }
  if (e.key.toLowerCase() === 'r') document.getElementById('again')?.click();
});
