// AI services: Claude (word cards, translation, screenshots, chat) and Groq Whisper (video transcription).
import { data } from './store.js';

const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk@1.22.0';
let clientPromise = null;
let clientKey = '';

export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 — best quality ($4 / $20 per M tokens)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 — balanced ($2 / $10 per M tokens)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 — cheapest & fastest ($0.10 / $0.50 per M tokens)' },
];

async function claude() {
  const key = data.keys.anthropic;
  if (!key) throw new Error('Add your Anthropic API key in Settings first.');
  if (!clientPromise || clientKey !== key) {
    clientKey = key;
    clientPromise = import(SDK_URL).then(({ default: Anthropic }) =>
      // This is a personal app: the key lives only on your own devices (and your private data repo).
      new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true }));
  }
  return clientPromise;
}

const STYLE = `You are an expert tutor of CHILEAN Spanish (Spanish as spoken in Chile, especially Santiago) for an English-speaking learner.
Always prefer what Chileans actually say day to day: chilenismos and informal register when natural (po, cachai, al tiro, bacán, fome, pololo/polola, carrete, luca, guagua, harto, la micro, el metro, ¿cómo estai?, voseo chileno "¿qué querís?").
When other countries say it differently, point that out (e.g. Argentina "che/re/boludo", Spain "vale/tío", Mexico "güey/padre").
Be accurate and honest: if a word is vulgar or offensive (e.g. "weón", "culiao"), say so and explain when it is friendly vs insulting.
All explanations are written in English.`;

/** Calls Claude and returns parsed JSON matching `schema`. */
export async function askJSON({ system, content, schema, maxTokens = 4000 }) {
  const client = await claude();
  const model = data.settings.model || 'claude-opus-5-5';
  const params = {
    model,
    max_tokens: maxTokens,
    system: STYLE + '\n\n' + system,
    messages: [{ role: 'user', content }],
    output_config: {
      effort: data.settings.effort || 'low',
      format: { type: 'json_schema', schema },
    },
  };
  // Server-side fallback: if a safety classifier declines, the API retries on a fallback model.
  if (model === 'claude-opus-5-5' || model === 'claude-sonnet-5-5') {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default';
  }
  let res;
  try {
    res = await client.beta.messages.create(params);
  } catch (e) {
    throw new Error(friendlyError(e));
  }
  if (res.stop_reason === 'refusal') throw new Error('Claude declined this request.');
  if (res.stop_reason === 'max_tokens') throw new Error('The answer was too long and got cut off. Try a shorter input.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  try { return JSON.parse(text); }
  catch { throw new Error('Could not read the AI response. Try again.'); }
}

function friendlyError(e) {
  const s = e?.status;
  if (s === 401) return 'Your Anthropic API key is invalid. Check it in Settings.';
  if (s === 429) return 'Too many requests right now — wait a few seconds and try again.';
  if (s === 529 || s === 503) return 'Claude is busy right now. Try again in a moment.';
  const msg = e?.error?.error?.message || e?.message || String(e);
  if (/credit balance/i.test(msg)) return 'Your Anthropic account has no credits left (Console → Billing).';
  return msg;
}

// ---------------- Word card ----------------
const S = { type: 'string' };
const WORD_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['word', 'lemma', 'part_of_speech', 'gender', 'english', 'english_literal', 'register', 'register_note',
    'chilean_note', 'grammar_note', 'synonyms', 'examples'],
  properties: {
    word: S,
    lemma: { ...S, description: 'Dictionary form (infinitive for verbs, singular masculine for adjectives).' },
    part_of_speech: { ...S, description: 'e.g. noun, verb, adjective, adverb, interjection, expression, pronoun' },
    gender: { ...S, description: '"masculine", "feminine", or "" if not a noun' },
    english: { ...S, description: 'Meaning in English IN THIS CONTEXT.' },
    english_literal: { ...S, description: 'Literal/other meanings if different, else "".' },
    register: { type: 'string', enum: ['neutral', 'informal', 'slang', 'vulgar', 'formal'] },
    register_note: { ...S, description: 'One short sentence on tone/when to use it.' },
    chilean_note: { ...S, description: 'How Chileans use it, and what other countries say instead. "" if nothing notable.' },
    grammar_note: { ...S, description: 'For verbs: infinitive, tense, person (e.g. "estai = estar, 2nd person, Chilean voseo"). Else short note or "".' },
    synonyms: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['word', 'english', 'register', 'where'],
        properties: {
          word: S, english: S,
          register: { type: 'string', enum: ['neutral', 'informal', 'slang', 'vulgar', 'formal'] },
          where: { ...S, description: 'Where it is used, e.g. "Chile", "Chile, Peru", "Argentina", "Spain", "everywhere".' },
        },
      },
    },
    examples: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['es', 'en'], properties: { es: S, en: S } },
    },
  },
};

export function lookupWord(word, sentence) {
  return askJSON({
    system: 'Explain one word the learner tapped. Give 2-5 synonyms (Chilean ones first) and 2 short example sentences the way a Chilean would say them.',
    content: `Word: "${word}"\nSentence it appeared in: "${sentence || '(no context)'}"`,
    schema: WORD_SCHEMA,
    maxTokens: 4000,
  });
}

// ---------------- Line translation ----------------
export async function translateLines(lines) {
  const r = await askJSON({
    system: 'Translate each Spanish subtitle line into natural English. Keep the same order and count. Render Chilean slang with an equivalent English tone.',
    content: JSON.stringify(lines),
    schema: {
      type: 'object', additionalProperties: false, required: ['en'],
      properties: { en: { type: 'array', items: S } },
    },
    maxTokens: 16000,
  });
  return r.en;
}

// ---------------- Text translator ----------------
const TR_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['source_language', 'translation', 'alternatives', 'notes'],
  properties: {
    source_language: { type: 'string', enum: ['es', 'en', 'other'] },
    translation: { ...S, description: 'The most natural translation (Chilean informal when the target is Spanish).' },
    alternatives: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['text', 'register', 'note'],
        properties: { text: S, register: { type: 'string', enum: ['neutral', 'informal', 'slang', 'vulgar', 'formal'] }, note: S },
      },
    },
    notes: { ...S, description: 'Short notes on slang, idioms or false friends in the input. "" if none.' },
  },
};

export function translateText(text, target) {
  const dir = target === 'en'
    ? 'Translate into natural, casual English.'
    : target === 'es'
      ? 'Translate into Chilean Spanish the way a young Chilean would say it casually. Alternatives: a neutral/standard version and a more slangy Chilean version.'
      : 'If the text is Spanish, translate into natural English. If it is English (or anything else), translate into casual Chilean Spanish, with a neutral version and a slangier Chilean version as alternatives.';
  return askJSON({
    system: dir + ' Give 1-3 alternatives with different registers.',
    content: text,
    schema: TR_SCHEMA,
    maxTokens: 4000,
  });
}

// ---------------- Screenshot translator ----------------
const SHOT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['summary', 'lines'],
  properties: {
    summary: { ...S, description: 'One or two sentences in English: what this screen is / what it is asking.' },
    lines: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['original', 'translation', 'note'],
        properties: { original: S, translation: S, note: { ...S, description: 'Short note for tricky words, else "".' } },
      },
    },
  },
};

export function translateScreenshot(base64, mediaType, target) {
  const dir = target === 'es'
    ? 'Read all text in this screenshot and translate it into Chilean Spanish (casual).'
    : 'Read all text in this screenshot (it is probably a phone/app UI in Spanish) and translate every piece of text into English. For UI labels, use the usual English UI wording (e.g. "Ajustes" → "Settings").';
  return askJSON({
    system: dir + ' Keep the reading order, top to bottom. Group text that belongs together.',
    content: [
      { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
      { type: 'text', text: 'Translate this screenshot.' },
    ],
    schema: SHOT_SCHEMA,
    maxTokens: 16000,
  });
}

// ---------------- Chat simulator ----------------
const CHAT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['reply', 'reply_en', 'correction'],
  properties: {
    reply: { ...S, description: 'Your next message in character, in Chilean Spanish. 1-3 short sentences, like a real chat.' },
    reply_en: { ...S, description: 'English translation of reply.' },
    correction: {
      type: 'object', additionalProperties: false, required: ['needed', 'corrected', 'explanation'],
      properties: {
        needed: { type: 'boolean', description: 'true if the learner\'s last message had a mistake or sounded unnatural for Chile.' },
        corrected: { ...S, description: 'How a Chilean would say the learner\'s last message. "" if not needed.' },
        explanation: { ...S, description: 'Short English explanation. "" if not needed.' },
      },
    },
  },
};

export function chatTurn(scenario, messages) {
  const transcript = messages.map((m) => `${m.role === 'me' ? 'LEARNER' : 'YOU'}: ${m.text}`).join('\n');
  return askJSON({
    system: `Role-play a realistic everyday chat with the learner. Scenario: ${scenario.prompt}
Stay in character as a Chilean person. Write like Chileans text (natural chilenismos, "po", "cachai", "al tiro", voseo chileno), but keep it understandable for an intermediate learner.
Keep the conversation going with a question or a natural follow-up. Never switch to English in "reply".
Also check the learner's LAST message and correct it if it has mistakes or sounds unnatural in Chile.`,
    content: transcript ? `Conversation so far:\n${transcript}\n\nWrite your next message.` : 'Start the conversation with your first message.',
    schema: CHAT_SCHEMA,
    maxTokens: 4000,
  });
}

// ---------------- Groq Whisper transcription ----------------
export async function transcribe(blob, filename, onProgress) {
  const key = data.keys.groq;
  if (!key) throw new Error('Add your free Groq API key in Settings to caption videos.');
  const fd = new FormData();
  fd.append('file', blob, filename);
  fd.append('model', 'whisper-large-v3');
  fd.append('language', 'es');
  fd.append('response_format', 'verbose_json');
  fd.append('timestamp_granularities[]', 'segment');
  fd.append('temperature', '0');
  onProgress?.();
  const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: fd,
  });
  if (!r.ok) {
    let msg = `Transcription failed (${r.status})`;
    try { const j = await r.json(); msg += ': ' + (j.error?.message || ''); } catch {}
    if (r.status === 401) msg = 'Your Groq API key is invalid. Check it in Settings.';
    if (r.status === 429) msg = 'Groq free-tier limit reached for now. Wait a bit and try again.';
    throw new Error(msg);
  }
  const j = await r.json();
  return (j.segments || []).map((s) => ({ start: s.start, end: s.end, text: s.text.trim() }));
}
