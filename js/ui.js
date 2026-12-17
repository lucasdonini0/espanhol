export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let toastTimer;
export function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

let onSheetClose = null;
export function openSheet(html, onClose) {
  $('#sheetBody').innerHTML = html;
  $('#sheet').classList.remove('hidden');
  $('#sheet').setAttribute('aria-hidden', 'false');
  onSheetClose = onClose || null;
  return $('#sheetBody');
}
export function closeSheet() {
  $('#sheet').classList.add('hidden');
  $('#sheet').setAttribute('aria-hidden', 'true');
  const fn = onSheetClose; onSheetClose = null; fn?.();
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').classList.contains('hidden')) closeSheet(); });

export function fmtDur(sec) {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m`;
  return `${sec}s`;
}
export function fmtClock(sec) {
  sec = Math.floor(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

/** Wrap every word of a Spanish sentence in a clickable span. */
export function wordSpans(text, isSaved) {
  const re = /[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu;
  let out = '', last = 0, m;
  while ((m = re.exec(text))) {
    out += esc(text.slice(last, m.index));
    const w = esc(m[0]);
    out += `<span class="w${isSaved?.(m[0]) ? ' saved' : ''}" data-word="${w}">${w}</span>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

export function errorBox(msg) { return `<div class="err-box">${esc(msg)}</div>`; }
