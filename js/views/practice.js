// Practice: basic grammar topics, each with a rule card and AI-made exercises
// (multiple choice, fill the gap, translate, put in order, listen and write).
import { makeExercises, gradeAnswer } from '../ai.js';
import { data, saveData, count, vocabList } from '../store.js';
import { $, esc, errorBox, openSheet } from '../ui.js';
import { speak } from '../tts.js';
import { icon, FLAG } from '../icons.js';
import { TOPICS, WORDS_TOPIC } from '../grammar.js';

const ROUND = 8;
let state = null; // { topic, view: 'rule' | 'run' | 'done', items, i, score, results, prefetch }

export function mount(root) {
  if (state?.view === 'run' || state?.view === 'done') return drawRun(root);
  if (state?.view === 'rule') return drawRule(root);
  drawHome(root);
}

const topicById = (id) => (id === WORDS_TOPIC.id ? WORDS_TOPIC : TOPICS.find((t) => t.id === id));
const myWords = () => vocabList().map((v) => v.word);

// ---------- Topic list ----------
function drawHome(root) {
  state = null;
  const words = myWords();
  const list = [...TOPICS, ...(words.length >= 4 ? [WORDS_TOPIC] : [])];
  root.innerHTML = `
    <div class="hero"><h1>Practice the <span class="g">basics</span></h1><p>Pick a topic, read the rule, then do ${ROUND} quick exercises. Every answer comes with the rule behind it.</p></div>
    <div class="topic-grid stagger">${list.map((t, n) => {
      const p = data.practice?.[t.id];
      return `
      <button class="topic ${n % 2 ? 'blue' : ''}" data-t="${t.id}">
        <div class="tn">${p?.best === ROUND ? icon('check') : String(n + 1).padStart(2, '0')}</div>
        <div class="grow"><div class="n">${esc(t.title)}</div><div class="d">${esc(t.short)}</div></div>
        ${p ? `<div class="score" title="Best score">${p.best}/${ROUND}</div>` : ''}
      </button>`; }).join('')}
    </div>`;
  root.onclick = (e) => {
    const t = e.target.closest('[data-t]');
    if (!t) return;
    state = { topic: topicById(t.dataset.t), view: t.dataset.t === WORDS_TOPIC.id ? 'run' : 'rule' };
    if (state.view === 'run') startRound(root); else drawRule(root);
  };
}

// ---------- Rule card ----------
function ruleHtml(t) {
  const r = t.rule;
  if (!r) return '';
  return `
    <p class="rule-intro">${r.intro}</p>
    ${(r.tables || []).map((tb) => `
      <div class="rule-table"><table>
        <tr>${tb.head.map((h) => `<th>${h}</th>`).join('')}</tr>
        ${tb.rows.map((row) => `<tr>${row.map((c, k) => k === 0 ? `<td class="who">${c}</td>` : `<td>${c}</td>`).join('')}</tr>`).join('')}
      </table></div>`).join('')}
    <ul class="rule-points">${(r.points || []).map((p) => `<li>${p}</li>`).join('')}</ul>
    ${r.chile ? `<div class="wc-note rule-chile"><span class="flag-mini">${FLAG}</span> ${r.chile}</div>` : ''}
    <div class="rule-ex">${(r.examples || []).map(([es, en]) => `
      <div class="ex"><div class="row" style="gap:6px"><b class="grow">${esc(es)}</b><button class="btn icon ghost say" data-say="${esc(es)}" title="Listen">${icon('volume')}</button></div><div class="muted small">${esc(en)}</div></div>`).join('')}
    </div>`;
}

function drawRule(root) {
  const t = state.topic;
  root.innerHTML = `
    <div class="row" style="margin-bottom:14px"><button class="btn sm" id="back">${icon('back')} Topics</button></div>
    <div class="hero" style="margin-bottom:18px"><h1>${esc(t.title)}</h1><p>${esc(t.short)}</p></div>
    <div class="card sel">${ruleHtml(t)}</div>
    <div class="row" style="margin-top:16px"><button class="btn primary" id="go">${icon('play')} Start ${ROUND} exercises</button></div>`;
  root.onclick = null;
  $('#back', root).onclick = () => drawHome(root);
  $('#go', root).onclick = () => startRound(root);
}

// ---------- Exercises ----------
async function startRound(root) {
  const t = state.topic;
  state.view = 'run';
  root.onclick = null;
  root.innerHTML = `
    <div class="row" style="margin-bottom:14px"><button class="btn sm" id="back">${icon('back')} Topics</button></div>
    <div class="card"><div class="row"><span class="spinner"></span><b>Writing your exercises…</b></div>
      <div class="skeleton" style="width:80%"></div><div class="skeleton" style="width:55%"></div></div>`;
  $('#back', root).onclick = () => drawHome(root);
  const mine = state;
  try {
    const items = await (mine.prefetch || makeExercises(t, t.id === WORDS_TOPIC.id ? myWords() : []));
    if (state !== mine) return;
    items.forEach((x) => {
      x.question = String(x.question || '').replace(/^\s*(translate|listen|put in order)[^:]*:\s*/i, '');
      if (x.type === 'order' || x.type === 'listen') x.answer = x.answer.replace(/\s*\/\s*/g, ' ');
      // The model sometimes repeats the words around the gap in the answer ("Nos ___" → "nos gustan"): trim them
      if (x.type === 'fill' && /_{2,}/.test(x.question)) {
        const [before, after] = x.question.split(/_{2,}/);
        let ans = x.answer.trim().split(/\s+/);
        const bw = norm(before).split(' ').filter(Boolean), aw = norm(after).split(' ').filter(Boolean);
        while (ans.length > 1 && bw.length && norm(ans[0]) === bw.at(-1)) { ans.shift(); bw.pop(); }
        while (ans.length > 1 && aw.length && norm(ans.at(-1)) === aw[0]) { ans.pop(); aw.shift(); }
        x.answer = ans.join(' ');
      }
      if (x.type === 'choice' && !x.options.includes(x.answer)) x.options = [...x.options.slice(0, 2), x.answer];
    });
    Object.assign(state, { items: items.slice(0, ROUND), i: 0, score: 0, results: [], prefetch: null });
    drawRun(root);
  } catch (e) {
    if (state !== mine) return;
    state.prefetch = null;
    root.querySelector('.card').innerHTML = errorBox(e.message) + `<button class="btn sm" id="retry" style="margin-top:10px">Try again</button>`;
    $('#retry', root).onclick = () => startRound(root);
  }
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[¿?¡!.,;:"'«»()]/g, ' ').replace(/\s+/g, ' ').trim();
const normAccents = (s) => String(s || '').toLowerCase().normalize('NFC')
  .replace(/[¿?¡!.,;:"'«»()]/g, ' ').replace(/\s+/g, ' ').trim();

function shuffle(a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

const TYPE_LABEL = {
  choice: 'Choose the right word', fill: 'Fill in the gap', translate: 'Translate into Spanish',
  order: 'Put the words in order', listen: 'Listen and write what you hear',
};

function drawRun(root) {
  if (state.view === 'done') return drawDone(root);
  const t = state.topic;
  const ex = state.items[state.i];
  const n = state.i + 1;
  const gap = (q) => esc(q).replace(/_{2,}/, '<span class="gap">&nbsp;</span>');
  let body = '';
  if (ex.type === 'choice') {
    ex._opts ||= shuffle(ex.options);
    body = `<div class="ex-q">${gap(ex.question)}</div>
      <div class="opts">${ex._opts.map((o) => `<button class="opt" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
  } else if (ex.type === 'fill') {
    body = `<div class="ex-q">${gap(ex.question)}</div>
      ${ex.hint ? `<div class="muted small" style="margin-bottom:10px">Hint: <b>${esc(ex.hint)}</b></div>` : ''}
      <input type="text" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type the missing word(s)">`;
  } else if (ex.type === 'translate') {
    body = `<div class="ex-q en-q">"${esc(ex.question)}"</div>
      <textarea id="ans" rows="2" style="min-height:70px" autocapitalize="off" spellcheck="false" placeholder="Escribe en español…"></textarea>`;
  } else if (ex.type === 'order') {
    ex._tokens ||= (() => { const w = ex.answer.replace(/[¿?¡!.,]/g, '').split(/\s+/).filter(Boolean); let s = shuffle(w); for (let k = 0; k < 5 && s.join(' ') === w.join(' '); k++) s = shuffle(w); return s; })();
    body = `<div class="order-line" id="line"><span class="muted small">Tap the words below</span></div>
      <div class="tokens" id="tokens">${ex._tokens.map((w, k) => `<button class="tok" data-k="${k}">${esc(w)}</button>`).join('')}</div>`;
  } else if (ex.type === 'listen') {
    body = `<div class="row" style="margin-bottom:12px"><button class="btn" id="play">${icon('volume')} Play</button><button class="btn" id="slow">${icon('slow')} Slow</button></div>
      <input type="text" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Write what you hear">`;
  }

  root.innerHTML = `
    <div class="row" style="margin-bottom:12px">
      <button class="btn sm" id="back">${icon('back')} Topics</button>
      <div class="grow muted small" style="font-weight:600">${esc(t.title)}</div>
      ${t.rule ? `<button class="btn sm" id="rule">${icon('book')} Rule</button>` : ''}
    </div>
    <div class="progress" style="margin-bottom:16px"><div style="width:${((n - 1) / state.items.length) * 100}%"></div></div>
    <div class="card ex-card" id="card">
      <div class="ex-head"><span class="pill">${n} / ${state.items.length}</span><span class="muted small">${TYPE_LABEL[ex.type] || ''}</span></div>
      ${body}
      <div id="fb"></div>
      <div class="row" style="margin-top:16px" id="actions">
        ${ex.type === 'choice' ? '' : `<button class="btn primary" id="check">${icon('check')} Check</button>`}
        <button class="btn ghost" id="skip">I don't know</button>
      </div>
    </div>`;
  root.onclick = null;
  $('#back', root).onclick = () => drawHome(root);
  if (t.rule) $('#rule', root).onclick = () => openSheet(`<h2>${icon('book')} ${esc(t.title)}</h2>${ruleHtml(t)}`);

  const ans = $('#ans', root);
  const checkBtn = $('#check', root);
  let picked = [];
  let answered = false;

  if (ex.type === 'listen') {
    const play = (slow) => speak(ex.answer, { slow });
    $('#play', root).onclick = () => play(false);
    $('#slow', root).onclick = () => play(true);
    setTimeout(() => play(false), 350);
  }
  if (ex.type === 'order') {
    const line = $('#line', root), toks = $('#tokens', root);
    const drawLine = () => {
      line.innerHTML = picked.length ? picked.map((k, j) => `<button class="tok on" data-j="${j}">${esc(ex._tokens[k])}</button>`).join('') : '<span class="muted small">Tap the words below</span>';
      toks.querySelectorAll('.tok').forEach((b) => b.classList.toggle('used', picked.includes(+b.dataset.k)));
    };
    toks.onclick = (e) => { const b = e.target.closest('.tok'); if (!b || answered || picked.includes(+b.dataset.k)) return; picked.push(+b.dataset.k); drawLine(); };
    line.onclick = (e) => { const b = e.target.closest('.tok'); if (!b || answered) return; picked.splice(+b.dataset.j, 1); drawLine(); };
  }
  if (ans) {
    ans.focus();
    ans.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (answered ? $('#next', root) : checkBtn)?.click(); } };
  }

  const finish = (verdict, { yours = '', corrected = '', explanation = '', rule = '' } = {}) => {
    answered = true;
    state.score += verdict === 'correct' ? 1 : verdict === 'almost' ? 0.5 : 0;
    state.results.push({ verdict });
    count('exercises');
    if (ans) ans.disabled = true;
    const good = verdict === 'correct';
    const title = good ? 'Correct!' : verdict === 'almost' ? 'Almost!' : verdict === 'skip' ? 'Here\'s the answer' : 'Not quite';
    const full = ex.type === 'choice' || ex.type === 'fill' ? ex.question.replace(/_{2,}/, ex.answer) : ex.answer;
    $('#fb', root).innerHTML = `
      <div class="fb ${good ? 'ok' : verdict === 'almost' ? 'mid' : 'bad'}">
        <div class="fb-title">${icon(good ? 'check' : verdict === 'almost' ? 'pen' : 'x')} ${title}</div>
        ${corrected && !good ? `<div class="fb-line"><span class="muted small">Better:</span> <b>${esc(corrected)}</b></div>` : ''}
        <div class="fb-line"><b>${esc(full)}</b> <button class="btn icon ghost say" data-say="${esc(full)}" title="Listen">${icon('volume')}</button></div>
        <div class="muted small">${esc(ex.english)}</div>
        ${explanation ? `<div class="fb-exp">${esc(explanation)}</div>` : ''}
        ${rule || ex.explanation ? `<div class="rule-note">${icon('book')} ${esc(rule || ex.explanation)}</div>` : ''}
      </div>`;
    $('#actions', root).innerHTML = `<button class="btn primary" id="next">${state.i + 1 < state.items.length ? `Next ${icon('next')}` : `See results ${icon('next')}`}</button>`;
    $('#next', root).onclick = () => {
      state.i++;
      if (state.i >= state.items.length) state.view = 'done';
      drawRun(root);
    };
    $('#next', root).focus();
    // Get the next round ready in the background while the learner finishes this one
    if (state.i === state.items.length - 3 && !state.prefetch) {
      state.prefetch = makeExercises(t, t.id === WORDS_TOPIC.id ? myWords() : []);
      state.prefetch.catch(() => {});
    }
  };

  const local = (given) => {
    const right = [ex.answer];
    if (right.some((r) => normAccents(r) === normAccents(given))) return finish('correct');
    if (right.some((r) => norm(r) === norm(given))) return finish('almost', { yours: given, explanation: 'Right words, but check the accents (á é í ó ú ñ).' });
    return finish('wrong', { yours: given, explanation: `You wrote: "${given}".` });
  };

  if (ex.type === 'choice') {
    root.querySelectorAll('.opt').forEach((b) => b.onclick = () => {
      if (answered) return;
      const ok = b.dataset.o === ex.answer;
      b.classList.add(ok ? 'right' : 'wrong');
      root.querySelectorAll('.opt').forEach((o) => { o.disabled = true; if (o.dataset.o === ex.answer) o.classList.add('right'); });
      finish(ok ? 'correct' : 'wrong');
    });
  }
  if (checkBtn) checkBtn.onclick = async () => {
    if (answered) return;
    if (ex.type === 'order') {
      if (!picked.length) return;
      const given = picked.map((k) => ex._tokens[k]).join(' ');
      return norm(given) === norm(ex.answer) ? finish('correct') : finish('wrong', { explanation: `You wrote: "${given}".` });
    }
    const given = ans.value.trim();
    if (!given) { ans.focus(); return; }
    if (ex.type !== 'translate') return local(given);
    if (normAccents(given) === normAccents(ex.answer)) return finish('correct');
    checkBtn.disabled = true;
    checkBtn.innerHTML = '<span class="spinner"></span> Checking…';
    try {
      const g = await gradeAnswer({ prompt: ex.question, model: ex.answer, answer: given, topic: t.ai });
      if (!root.contains(checkBtn)) return;
      finish(g.verdict, { yours: given, corrected: g.corrected, explanation: g.explanation, rule: g.rule });
    } catch (e) {
      checkBtn.disabled = false;
      checkBtn.innerHTML = `${icon('check')} Check`;
      $('#fb', root).innerHTML = errorBox(e.message);
    }
  };
  $('#skip', root).onclick = () => { if (!answered) { root.querySelectorAll('.opt').forEach((o) => { o.disabled = true; if (o.dataset.o === ex.answer) o.classList.add('right'); }); finish('skip'); } };
}

function drawDone(root) {
  const t = state.topic;
  const score = Math.round(state.score);
  const total = state.items.length;
  const prev = data.practice[t.id] || { best: 0, rounds: 0 };
  if (!state.saved) {
    data.practice[t.id] = { best: Math.max(prev.best || 0, score), rounds: (prev.rounds || 0) + 1, last: score, updatedAt: Date.now() };
    saveData();
    state.saved = true;
  }
  const msg = score === total ? '¡Perfecto! Bacán.' : score >= total * 0.75 ? '¡Muy bien!' : score >= total / 2 ? 'Good, keep going.' : 'Read the rule again and try another round.';
  root.innerHTML = `
    <div class="row" style="margin-bottom:12px"><button class="btn sm" id="back">${icon('back')} Topics</button></div>
    <div class="card done-card">
      <div class="big-score"><span>${score}</span>/${total}</div>
      <div class="n" style="font-size:20px;font-weight:600">${msg}</div>
      <div class="dots">${state.results.map((r) => `<i class="${r.verdict}"></i>`).join('')}</div>
      <div class="row" style="justify-content:center;margin-top:18px">
        <button class="btn primary" id="again">${icon('replay')} New round</button>
        ${t.rule ? `<button class="btn" id="rule">${icon('book')} Read the rule</button>` : ''}
      </div>
    </div>`;
  root.onclick = null;
  $('#back', root).onclick = () => drawHome(root);
  $('#again', root).onclick = () => { state.saved = false; startRound(root); };
  if (t.rule) $('#rule', root).onclick = () => { state.view = 'rule'; drawRule(root); };
}
