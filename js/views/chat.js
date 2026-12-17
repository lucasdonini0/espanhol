import { chatTurn } from '../ai.js';
import { data, saveData, count, isSaved } from '../store.js';
import { $, esc, errorBox, wordSpans } from '../ui.js';
import { showWordCard } from '../wordcard.js';
import { icon } from '../icons.js';

export const SCENARIOS = [
  { id: 'completos', e: 'food', c: 'linear-gradient(135deg,#f97316,#ef4444)', d: 'Fuente de soda', name: 'Ordering a completo', prompt: 'You work at a fuente de soda in Santiago. The learner is a customer ordering completos (italiano, dinámico…), a schop, and paying.' },
  { id: 'micro', e: 'bus', c: 'linear-gradient(135deg,#3b82f6,#06b6d4)', d: 'Micro, metro, bip!', name: 'Taking the micro', prompt: 'You are a friendly local at a paradero in Santiago. The learner asks how to get somewhere by micro/metro and about the tarjeta bip!.' },
  { id: 'carrete', e: 'party', c: 'linear-gradient(135deg,#a855f7,#ec4899)', d: 'Weekend plans', name: 'Plans for a carrete', prompt: 'You are a Chilean friend (around 25) texting the learner to plan a carrete this weekend: where, who brings what, how to get there.' },
  { id: 'feria', e: 'basket', c: 'linear-gradient(135deg,#22c55e,#84cc16)', d: 'Buying palta & co.', name: 'At the feria', prompt: 'You are a casero/casera at a feria libre selling fruit and veggies. The learner buys palta, tomates, etc. Use prices in lucas and typical feria talk ("¿qué va a llevar, casero?").' },
  { id: 'meet', e: 'smile', c: 'linear-gradient(135deg,#f59e0b,#f97316)', d: 'Small talk at an asado', name: 'Meeting someone new', prompt: 'You just met the learner at a friend\'s asado. Chat to get to know them: where they are from, why they are in Chile, what they like.' },
  { id: 'arriendo', e: 'home', c: 'linear-gradient(135deg,#14b8a6,#3b82f6)', d: 'Depa in Ñuñoa', name: 'Renting a room', prompt: 'You are renting out a room in a depa in Ñuñoa. The learner texts asking about price, gastos comunes, location and roommates.' },
  { id: 'doctor', e: 'health', c: 'linear-gradient(135deg,#ef4444,#f43f5e)', d: 'CESFAM, Fonasa', name: 'At the doctor', prompt: 'You are a receptionist and then doctor at a CESFAM/clinic in Chile. The learner explains symptoms and asks about appointments and Fonasa/Isapre.' },
  { id: 'work', e: 'briefcase', c: 'linear-gradient(135deg,#6366f1,#8b5cf6)', d: 'Work chat & lunch', name: 'Coworkers', prompt: 'You are a Chilean coworker chatting on Slack/WhatsApp about work, the weekend and lunch plans. Keep it friendly and casual.' },
  { id: 'free', e: 'sparkles', c: 'linear-gradient(135deg,#4f7cff,#ff6fae)', d: 'Talk about anything', name: 'Free conversation', prompt: 'You are a friendly Chilean texting with the learner about anything they want. Follow their lead.' },
];

let openId = null;

const chats = () => Object.entries(data.chats).filter(([, c]) => !c.deleted).sort((a, b) => b[1].updatedAt - a[1].updatedAt);

export function mount(root) {
  openId && data.chats[openId] && !data.chats[openId].deleted ? drawChat(root) : drawHome(root);
}

function drawHome(root) {
  openId = null;
  const list = chats();
  root.innerHTML = `
    <div class="hero"><h1>Talk like a <span class="g">Chilean</span></h1><p>Chat in everyday situations. You get corrections as you go.</p></div>
    <div class="scen-grid stagger">${SCENARIOS.map((s) => `
      <button class="scen" data-s="${s.id}"><div class="e" style="--c:${s.c}">${icon(s.e)}</div><div class="n">${esc(s.name)}</div><div class="d">${esc(s.d)}</div></button>`).join('')}
    </div>
    ${list.length ? `<div class="card" style="margin-top:18px"><h2>${icon('clock')} Recent chats</h2>${list.slice(0, 15).map(([id, c]) => {
      const sc = SCENARIOS.find((s) => s.id === c.scenario) || SCENARIOS.at(-1);
      return `
      <div class="lib-item" data-open="${id}" style="cursor:pointer">
        <div class="lib-ic" style="background:${sc.c};color:#fff">${icon(sc.e)}</div>
        <div class="grow"><div style="font-weight:600">${esc(c.title)}</div><div class="muted small">${c.messages.length} messages · ${new Date(c.updatedAt).toLocaleDateString()}</div></div>
        <button class="btn icon ghost danger" data-del="${id}" title="Delete">${icon('trash')}</button>
      </div>`; }).join('')}</div>` : ''}`;
  root.onclick = (e) => {
    const d = e.target.closest('[data-del]');
    if (d) { e.stopPropagation(); data.chats[d.dataset.del] = { deleted: true, updatedAt: Date.now() }; saveData(); drawHome(root); return; }
    const s = e.target.closest('[data-s]');
    if (s) {
      const sc = SCENARIOS.find((x) => x.id === s.dataset.s);
      openId = 'c_' + Date.now().toString(36);
      data.chats[openId] = { scenario: sc.id, title: sc.name, messages: [], updatedAt: Date.now() };
      saveData();
      drawChat(root, true);
      return;
    }
    const o = e.target.closest('[data-open]');
    if (o) { openId = o.dataset.open; drawChat(root); }
  };
}

function drawChat(root, start = false) {
  const chat = data.chats[openId];
  const sc = SCENARIOS.find((s) => s.id === chat.scenario) || SCENARIOS.at(-1);
  root.innerHTML = `
    <div class="row" style="margin-bottom:8px">
      <button class="btn sm" id="back">${icon('back')} Chats</button>
      <div class="lib-ic" style="background:${sc.c};color:#fff;width:34px;height:34px;border-radius:10px">${icon(sc.e)}</div>
      <div class="grow"><b>${esc(chat.title)}</b><div class="muted small">${esc(sc.d)}</div></div>
    </div>
    <div class="chat-wrap">
      <div class="chat-log" id="log"></div>
      <div id="err"></div>
      <div class="chat-input">
        <textarea id="in" placeholder="Escribe en español… (Enter to send)"></textarea>
        <button class="btn primary icon" id="send" title="Send" style="padding:11px 14px">${icon('send')}</button>
      </div>
    </div>`;
  const log = $('#log', root), input = $('#in', root), err = $('#err', root);
  root.onclick = null;

  let shown = start ? 0 : chat.messages.length; // only new messages animate in
  const draw = (typing = false) => {
    log.innerHTML = chat.messages.map((m, i) => {
      const nw = i >= shown ? ' new' : '';
      if (m.role === 'me') {
        return `<div class="msg me${nw}">${esc(m.text)}</div>` + (m.correction?.needed
          ? `<div class="corr${nw}">${icon('pen')} <b>${esc(m.correction.corrected)}</b><div class="muted">${esc(m.correction.explanation)}</div></div>` : '');
      }
      return `<div class="msg bot${nw}"><div>${wordSpans(m.text, isSaved)}</div>
        ${m.showEn ? `<div class="en">${esc(m.en)}</div>` : ''}
        <div class="tools"><button class="say" data-say="${esc(m.text)}">${icon('volume')} Listen</button><button data-en="${i}">${icon('translate')} ${m.showEn ? 'Hide' : 'English'}</button></div></div>`;
    }).join('') + (typing ? '<div class="msg bot new"><span class="typing"><i></i><i></i><i></i></span></div>' : '');
    shown = chat.messages.length;
    log.scrollTop = log.scrollHeight;
  };

  const ask = async () => {
    err.innerHTML = '';
    draw(true);
    try {
      const r = await chatTurn(sc, chat.messages);
      const last = [...chat.messages].reverse().find((m) => m.role === 'me');
      if (last && r.correction?.needed) last.correction = r.correction;
      chat.messages.push({ role: 'bot', text: r.reply, en: r.reply_en });
      chat.updatedAt = Date.now();
      saveData();
      draw();
    } catch (e) {
      draw();
      err.innerHTML = errorBox(e.message) + '<button class="btn sm" id="retry" style="margin-top:6px">Retry</button>';
      $('#retry', err).onclick = ask;
    }
  };

  const send = () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    chat.messages.push({ role: 'me', text });
    chat.updatedAt = Date.now();
    count('messages');
    saveData();
    ask();
  };

  $('#send', root).onclick = send;
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  $('#back', root).onclick = () => drawHome(root);
  log.onclick = (e) => {
    const en = e.target.closest('[data-en]');
    if (en) { const m = chat.messages[+en.dataset.en]; m.showEn = !m.showEn; draw(); return; }
    const w = e.target.closest('.w');
    if (w) showWordCard(w.dataset.word, w.closest('.msg').firstElementChild.textContent);
  };

  draw();
  if (start || !chat.messages.length) ask();
  else if (chat.messages.at(-1).role === 'me') ask();
}
