// Reads Spanish text aloud with Google's voice (the Google Translate narrator, free),
// falling back to the device's own speech engine if that fails.
let queue = [];
let current = null;
let token = 0;

function chunks(text, max = 190) {
  const out = [];
  const parts = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?¿¡,;:])\s+/);
  let buf = '';
  for (const p of parts) {
    if ((buf + ' ' + p).trim().length <= max) { buf = (buf + ' ' + p).trim(); continue; }
    if (buf) out.push(buf);
    if (p.length <= max) { buf = p; continue; }
    const words = p.split(' '); buf = '';
    for (const w of words) { if ((buf + ' ' + w).trim().length > max) { out.push(buf); buf = w; } else buf = (buf + ' ' + w).trim(); }
  }
  if (buf) out.push(buf);
  return out;
}

export function stop() {
  token++;
  queue = [];
  if (current) { current.pause(); current = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function fallback(text, slow) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  u.voice = voices.find((v) => /es[-_]CL/i.test(v.lang)) || voices.find((v) => /es[-_](US|MX|419)/i.test(v.lang)) || voices.find((v) => /^es/i.test(v.lang)) || null;
  u.lang = u.voice?.lang || 'es-US';
  u.rate = slow ? 0.7 : 0.95;
  speechSynthesis.speak(u);
}

/** Speak Spanish text. `slow` reads it slower. */
export function speak(text, { slow = false } = {}) {
  stop();
  if (!text?.trim()) return;
  const my = ++token;
  queue = chunks(text);
  const next = () => {
    if (my !== token) return;
    const part = queue.shift();
    if (!part) { current = null; return; }
    const a = new Audio(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=es-US&ttsspeed=${slow ? 0.4 : 1}&q=${encodeURIComponent(part)}`);
    a.playbackRate = slow ? 0.85 : 1;
    current = a;
    a.onended = next;
    a.onerror = () => { if (my === token) { stop(); fallback(text, slow); } };
    a.play().catch(() => { if (my === token) { stop(); fallback(text, slow); } });
  };
  next();
}
