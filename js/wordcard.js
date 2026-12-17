import { lookupWord } from './ai.js';
import { idb, count, saveWord, isSaved, removeWord, vocabId } from './store.js';
import { openSheet, esc, errorBox, toast } from './ui.js';
import { speak, stop } from './tts.js';

const POS_ICON = { noun: '📦', verb: '⚡', adjective: '🎨', adverb: '↗', expression: '💬', interjection: '❗' };

export function renderCard(c, { sentence = '', saved = false } = {}) {
  const syn = (c.synonyms || []).map((s) => `
    <div class="syn">
      <div><b>${esc(s.word)}</b> <span class="muted">— ${esc(s.english)}</span></div>
      <div class="row" style="justify-content:flex-end"><span class="pill ${esc(s.register)}">${esc(s.register)}</span><span class="small muted">${esc(s.where)}</span></div>
    </div>`).join('');
  const ex = (c.examples || []).map((e) => `<div class="ex"><div>${esc(e.es)} <button class="btn sm ghost" data-say="${esc(e.es)}">🔊</button></div><div class="muted small">${esc(e.en)}</div></div>`).join('');
  return `
    <div class="wc-head">
      <span class="wc-word">${esc(c.word)}</span>
      ${c.lemma && c.lemma.toLowerCase() !== c.word.toLowerCase() ? `<span class="wc-lemma">from <b>${esc(c.lemma)}</b></span>` : ''}
    </div>
    <div class="row" style="margin-top:8px">
      <button class="btn sm" data-say="${esc(c.word)}">🔊 Word</button>
      ${sentence ? `<button class="btn sm" data-say="${esc(sentence)}">🔊 Sentence</button><button class="btn sm" data-say="${esc(sentence)}" data-slow="1">🐢 Slow</button>` : ''}
    </div>
    <div class="row" style="margin-top:8px">
      <span class="pill">${POS_ICON[c.part_of_speech] || '•'} ${esc(c.part_of_speech)}${c.gender ? ' · ' + esc(c.gender) : ''}</span>
      <span class="pill ${esc(c.register)}">${esc(c.register)}</span>
    </div>
    <div class="wc-en">${esc(c.english)}</div>
    ${c.english_literal ? `<div class="muted small">Also: ${esc(c.english_literal)}</div>` : ''}
    ${c.register_note ? `<div class="wc-sec small">${esc(c.register_note)}</div>` : ''}
    ${c.chilean_note ? `<div class="wc-sec"><h3>🇨🇱 In Chile</h3><div class="wc-note">${esc(c.chilean_note)}</div></div>` : ''}
    ${c.grammar_note ? `<div class="wc-sec"><h3>Grammar</h3><div class="wc-note">${esc(c.grammar_note)}</div></div>` : ''}
    ${syn ? `<div class="wc-sec"><h3>Synonyms</h3>${syn}</div>` : ''}
    ${ex ? `<div class="wc-sec"><h3>Examples</h3>${ex}</div>` : ''}
    ${sentence ? `<div class="wc-sec"><h3>Seen in</h3><div class="muted">“${esc(sentence)}”</div></div>` : ''}
    <div class="row" style="margin-top:18px">
      <button class="btn ${saved ? '' : 'primary'} grow" data-act="save">${saved ? '★ Saved — remove' : '☆ Save word'}</button>
      <button class="btn" data-close>Close</button>
    </div>`;
}

export async function showWordCard(word, sentence, { onClose, onSavedChange } = {}) {
  speak(word);
  const body = openSheet(`<div class="row"><span class="spinner"></span> <span>Looking up <b>${esc(word)}</b>…</span></div>`, () => { stop(); onClose?.(); });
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
