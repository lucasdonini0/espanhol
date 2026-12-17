import { translateText, translateScreenshot } from '../ai.js';
import { prepImage } from '../audio.js';
import { count, isSaved, setActiveFeature } from '../store.js';
import { $, esc, errorBox, wordSpans, toast } from '../ui.js';
import { showWordCard } from '../wordcard.js';
import { icon, FLAG } from '../icons.js';

const state = { mode: 'text', target: 'auto', shotTarget: 'en', text: '', result: null, shot: null, shotResult: null };

export function mount(root) {
  draw(root);
  const onPaste = (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); state.mode = 'shot'; draw(root); handleImage(root, item.getAsFile()); }
  };
  document.addEventListener('paste', onPaste);
  return () => document.removeEventListener('paste', onPaste);
}

function draw(root) {
  setActiveFeature(state.mode === 'text' ? 'translate' : 'screenshot');
  root.innerHTML = `
    <div class="hero"><h1><span class="g">Translate</span> like a local</h1><p>Words, sentences or whole screenshots — in casual Chilean Spanish.</p></div>
    <div class="seg" id="mode" style="margin-bottom:16px">
      <button data-m="text" class="${state.mode === 'text' ? 'active' : ''}">${icon('pen')} Text</button>
      <button data-m="shot" class="${state.mode === 'shot' ? 'active' : ''}">${icon('image')} Screenshot</button>
    </div>
    <div id="pane"></div>`;
  $('#mode', root).onclick = (e) => { const b = e.target.closest('button'); if (b) { state.mode = b.dataset.m; draw(root); } };
  state.mode === 'text' ? drawText($('#pane', root)) : drawShot($('#pane', root));
}

function drawText(pane) {
  pane.innerHTML = `
    <div class="card stack">
      <div class="row">
        <div class="seg" id="tg">
          <button data-t="auto">${icon('sparkles')} Auto</button><button data-t="en">→ English</button><button data-t="es">→ Chilean <span class="flag-mini">${FLAG}</span></button>
        </div>
      </div>
      <textarea id="txt" placeholder="Type or paste a word or sentence in Spanish or English…">${esc(state.text)}</textarea>
      <div class="row"><button class="btn primary" id="go">${icon('translate')} Translate</button><span class="muted small">Ctrl+Enter</span></div>
    </div>
    <div id="out"></div>`;
  const tg = $('#tg', pane);
  const drawTg = () => tg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.t === state.target));
  tg.onclick = (e) => { const b = e.target.closest('button'); if (b) { state.target = b.dataset.t; drawTg(); } };
  drawTg();
  const txt = $('#txt', pane), out = $('#out', pane);
  txt.oninput = () => { state.text = txt.value; };
  txt.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go(); };
  const go = async () => {
    const text = txt.value.trim();
    if (!text) return;
    out.innerHTML = '<div class="card" style="margin-top:14px"><div class="skeleton" style="width:70%;height:22px"></div><div class="skeleton" style="width:45%"></div><div class="skeleton" style="width:55%"></div></div>';
    try {
      state.result = await translateText(text, state.target);
      count('translations');
      drawResult(out);
    } catch (e) { out.innerHTML = '<div style="margin-top:12px">' + errorBox(e.message) + '</div>'; }
  };
  $('#go', pane).onclick = go;
  if (state.result) drawResult(out);
}

function drawResult(out) {
  const r = state.result;
  const isEs = r.source_language !== 'es'; // translation is Spanish → make its words tappable
  const fmt = (t) => (isEs ? wordSpans(t, isSaved) : esc(t));
  out.innerHTML = `
    <div class="card tr-out sel stagger" style="margin-top:14px">
      <div class="row"><div class="big grow">${fmt(r.translation)}</div><button class="btn icon say" title="Listen" data-say="${esc(isEs ? r.translation : state.text)}">${icon('volume')}</button><button class="btn icon" id="copy" title="Copy">${icon('copy')}</button></div>
      ${r.alternatives?.length ? `<div style="margin-top:14px"><h3>Other ways to say it</h3>${r.alternatives.map((a) => `
        <div class="alt"><div class="row"><span class="grow">${fmt(a.text)}</span>${isEs ? `<button class="btn icon ghost say" data-say="${esc(a.text)}">${icon('volume')}</button>` : ''}<span class="pill ${esc(a.register)}">${esc(a.register)}</span></div>
        ${a.note ? `<div class="muted small">${esc(a.note)}</div>` : ''}</div>`).join('')}</div>` : ''}
      ${r.notes ? `<div class="wc-sec"><h3>Notes</h3><div class="wc-note">${esc(r.notes)}</div></div>` : ''}
      ${isEs ? '<div class="muted small" style="margin-top:10px">Tap a Spanish word for details.</div>' : ''}
    </div>`;
  $('#copy', out).onclick = () => { navigator.clipboard.writeText(r.translation); toast('Copied'); };
  out.onclick = (e) => { const w = e.target.closest('.w'); if (w) showWordCard(w.dataset.word, w.closest('.alt, .big')?.textContent || ''); };
}

function drawShot(pane) {
  pane.innerHTML = `
    <div class="card stack">
      <div class="row">
        <div class="seg" id="tg"><button data-t="en">→ English</button><button data-t="es">→ Chilean <span class="flag-mini">${FLAG}</span></button></div>
      </div>
      <label class="dropzone" id="drop">
        <div class="bubble">${icon('image')}</div>
        <div class="t">Choose a screenshot</div>
        <div class="muted small">Or paste one (Ctrl+V). Great for apps and menus in Spanish.</div>
        <input type="file" accept="image/*" id="img" hidden>
      </label>
    </div>
    <div id="out"></div>`;
  const tg = $('#tg', pane);
  const drawTg = () => tg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.t === state.shotTarget));
  tg.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) { state.shotTarget = b.dataset.t; drawTg(); if (state.shot) runShot(pane); }
  };
  drawTg();
  const input = $('#img', pane), drop = $('#drop', pane);
  input.onchange = () => input.files[0] && handleImage(pane.closest('main'), input.files[0]);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); e.dataTransfer.files[0] && handleImage(pane.closest('main'), e.dataTransfer.files[0]); };
  if (state.shotResult) drawShotResult($('#out', pane));
}

async function handleImage(root, file) {
  try { state.shot = await prepImage(file); }
  catch { toast('Could not open that image'); return; }
  state.shotResult = null;
  runShot($('#pane', root) || root);
}

async function runShot(pane) {
  const out = $('#out', pane);
  out.innerHTML = `<div class="card" style="margin-top:12px"><img class="shot-preview" src="${state.shot.url}"><div class="row" style="margin-top:12px;justify-content:center"><span class="spinner"></span> Reading and translating…</div></div>`;
  try {
    state.shotResult = await translateScreenshot(state.shot.base64, state.shot.mediaType, state.shotTarget);
    count('screenshots');
    drawShotResult(out);
  } catch (e) { out.innerHTML = '<div style="margin-top:12px">' + errorBox(e.message) + '</div>'; }
}

function drawShotResult(out) {
  const r = state.shotResult;
  const origEs = state.shotTarget === 'en';
  out.innerHTML = `
    <div class="card sel" style="margin-top:14px">
      <img class="shot-preview" src="${state.shot.url}">
      <div class="wc-note" style="margin-top:12px">${esc(r.summary)}</div>
      <div style="margin-top:10px">${r.lines.map((l) => `
        <div class="shot-line">
          <div class="o">${origEs ? wordSpans(l.original, isSaved) : esc(l.original)} <button class="btn icon ghost say" data-say="${esc(origEs ? l.original : l.translation)}">${icon('volume')}</button></div>
          <div><b>${origEs ? esc(l.translation) : wordSpans(l.translation, isSaved)}</b></div>
          ${l.note ? `<div class="muted small">${esc(l.note)}</div>` : ''}
        </div>`).join('')}</div>
    </div>`;
  out.onclick = (e) => { const w = e.target.closest('.w'); if (w) showWordCard(w.dataset.word, w.parentElement.textContent); };
}
