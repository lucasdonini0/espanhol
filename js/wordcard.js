import { lookupWord } from './ai.js';
import { idb, count, saveWord, isSaved, removeWord, vocabId } from './store.js';
import { openSheet, esc, errorBox, toast } from './ui.js';
import { speak, stop } from './tts.js';
import { icon, FLAG } from './icons.js';


export function renderCard(c, { sentence = '', saved = false } = {}) {
  const syn = (c.synonyms || []).map((s) => `
    <div class="syn">
      <div><b>${esc(s.word)}</b> <span class="muted">— ${esc(s.english)}</span></div>
      <div class="row" style="justify-content:flex-end"><span class="pill ${esc(s.register)}">${esc(s.register)}</span><span class="small muted">${esc(s.where)}</span></div>
    </div>`).join('');
  const ex = (c.examples || []).map((e) => `<div class="ex"><div>${esc(e.es)} <button class="btn icon ghost say" data-say="${esc(e.es)}">${icon('volume')}</button></div><div class="muted small">${esc(e.en)}</div></div>`).join('');
  return `
    <div class="wc-head">
      <span class="wc-word">${esc(c.word)}</span>
      ${c.lemma && c.lemma.toLowerCase() !== c.word.toLowerCase() ? `<span class="wc-lemma">from <b>${esc(c.lemma)}</b></span>` : ''}
    </div>
    <div class="row" style="margin-top:8px">
      <button class="btn sm say" data-say="${esc(c.word)}">${icon('volume')} Word</button>
      ${sentence ? `<button class="btn sm say" data-say="${esc(sentence)}">${icon('volume')} Sentence</button><button class="btn sm say" data-say="${esc(sentence)}" data-slow="1">${icon('slow')} Slow</button>` : ''}
    </div>
    <div class="row" style="margin-top:8px">
      <span class="pill">${esc(c.part_of_speech)}${c.gender ? ' · ' + esc(c.gender) : ''}</span>
      <span class="pill ${esc(c.register)}">${esc(c.register)}</span>
    </div>
    <div class="wc-en">${esc(c.english)}</div>
    ${c.english_literal ? `<div class="muted small">Also: ${esc(c.english_literal)}</div>` : ''}
    ${c.register_note ? `<div class="wc-sec small">${esc(c.register_note)}</div>` : ''}
    ${c.chilean_note ? `<div class="wc-sec"><h3 class="row" style="gap:6px"><span class="flag-mini">${FLAG}</span> In Chile</h3><div class="wc-note">${esc(c.chilean_note)}</div></div>` : ''}
    ${c.grammar_note ? `<div class="wc-sec"><h3>Grammar</h3><div class="wc-note">${esc(c.grammar_note)}</div></div>` : ''}
    ${syn ? `<div class="wc-sec"><h3>Synonyms</h3>${syn}</div>` : ''}
    ${ex ? `<div class="wc-sec"><h3>Examples</h3>${ex}</div>` : ''}
    ${sentence ? `<div class="wc-sec"><h3>Seen in</h3><div class="muted">“${esc(sentence)}”</div></div>` : ''}
    <div class="row" style="margin-top:18px">
      <button class="btn ${saved ? '' : 'primary'} grow" data-act="save">${icon('star')} ${saved ? 'Saved — remove' : 'Save word'}</button>
      <button class="btn" data-close>${icon('x')} Close</button>
    </div>`;
}

export async function showWordCard(word, sentence, { onClose, onSavedChange } = {}) {
  speak(word);
  const body = openSheet(`<div class="wc-word">${esc(word)}</div><div class="skeleton" style="width:60%;height:20px;margin-top:16px"></div><div class="skeleton" style="width:85%"></div><div class="skeleton" style="width:70%"></div><div class="skeleton" style="width:40%"></div>`, () => { stop(); onClose?.(); });
  const key = `${word.toLowerCase()}|${(sentence || '').toLowerCase()}`;
  let card = await idb.get('cache', key).catch(() => null);
  if (!card) {
    try {
      card = await lookupWord(word, sentence);
      idb.set('cache', key, card).catch(() => {});
    } catch (e) {
      body.innerHTML = errorBox(e.message) + '<div class="row" style="margin-top:12px"><button class="btn" data-close>Close</button></div>';
      return;
    }
  }
  count('lookups');
  const draw = () => {
    const saved = isSaved(card.lemma || card.word);
    body.innerHTML = renderCard(card, { sentence, saved });
    body.querySelector('[data-act=save]').onclick = () => {
      if (saved) { removeWord(vocabId(card.lemma || card.word)); toast('Removed from your words'); }
      else { saveWord(card, sentence); toast('Saved to your words ★'); }
      onSavedChange?.();
      draw();
    };
  };
  draw();
}
