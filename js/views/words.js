import { vocabList, removeWord } from '../store.js';
import { $, esc, openSheet, closeSheet, toast } from '../ui.js';
import { renderCard } from '../wordcard.js';

let filter = '';
let reg = 'all';

export function mount(root) {
  const draw = () => {
    const all = vocabList();
    const q = filter.toLowerCase();
    const list = all.filter((v) => (reg === 'all' || v.register === reg) &&
      (!q || [v.word, v.lemma, v.en].some((x) => x?.toLowerCase().includes(q))));
    root.innerHTML = `
      <h1>Your words <span class="muted" style="font-weight:400">(${all.length})</span></h1>
      <div class="card stack">
        <input type="text" id="q" placeholder="Search…" value="${esc(filter)}">
        <div class="seg" id="reg">${['all', 'neutral', 'informal', 'slang', 'vulgar', 'formal'].map((r) =>
          `<button data-r="${r}" class="${reg === r ? 'active' : ''}">${r}</button>`).join('')}</div>
      </div>
      <div class="card" style="margin-top:12px">
        ${list.length ? list.map((v) => `
          <div class="word-item" data-id="${v.id}">
            <div class="grow">
              <div><span class="ww">${esc(v.lemma || v.word)}</span> <span class="muted">— ${esc(v.en)}</span></div>
              ${v.sentence ? `<div class="muted small">“${esc(v.sentence)}”</div>` : ''}
            </div>
            <span class="pill ${esc(v.register)}">${esc(v.register)}</span>
          </div>`).join('') : `<div class="muted">${all.length ? 'No matches.' : 'Tap any word in a video, translation or chat and press “Save word”. It shows up here and syncs to your other devices.'}</div>`}
      </div>`;
    const q2 = $('#q', root);
    q2.oninput = () => { filter = q2.value; const pos = q2.selectionStart; draw(); const n = $('#q', root); n.focus(); n.setSelectionRange(pos, pos); };
    $('#reg', root).onclick = (e) => { const b = e.target.closest('button'); if (b) { reg = b.dataset.r; draw(); } };
    root.querySelectorAll('[data-id]').forEach((el) => el.onclick = () => {
      const v = list.find((x) => x.id === el.dataset.id);
      const body = openSheet(renderCard(v.card, { sentence: v.sentence, saved: true }));
      body.querySelector('[data-act=save]').onclick = () => { removeWord(v.id); toast('Removed'); closeSheet(); draw(); };
    });
  };
  draw();
}
