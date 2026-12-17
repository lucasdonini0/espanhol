// AI services — all free through one Groq API key:
// text (word cards, translator, chat) on gpt-oss, screenshots on a vision model, captions on Whisper.
import { data } from './store.js';

const GROQ = 'https://api.groq.com/openai/v1';
// Tried in order; when one hits its free daily limit, the next one takes over.
const TEXT_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
const VISION_MODELS = ['qwen/qwen3.8-27b', 'meta-models/muse-spark-open'];

const STYLE = `You are an expert tutor of CHILEAN Spanish (Spanish as spoken in Chile, especially Santiago) for an English-speaking learner.
Always prefer what Chileans actually say day to day: chilenismos and informal register when natural (po, cachai, al tiro, bacán, fome, pololo/polola, carrete, luca, guagua, harto, la micro, el metro, ¿cómo estai?, voseo chileno "¿qué querís?").
When other countries say it differently, point that out (e.g. Argentina "che/re/boludo", Spain "vale/tío", Mexico "güey/padre").
Be accurate and honest: if a word is vulgar or offensive (e.g. "weón", "culiao"), say so and explain when it is friendly vs insulting.
All explanations are written in English. Answer only with JSON matching the schema.`;

function groqKey() {
  const key = data.keys.groq;
  if (!key) throw new Error('Add your free Groq API key in Settings first.');
  return key;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Calls Groq chat completions and returns parsed JSON matching `schema`. */
export async function askJSON({ system, content, schema, maxTokens = 4000, vision = false }) {
  const key = groqKey();
  const models = vision ? VISION_MODELS : TEXT_MODELS;
  let lastErr = 'The AI is unavailable right now. Try again in a minute.';
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const body = {
        model,
        max_completion_tokens: maxTokens,
        temperature: 0.4,
        messages: [{ role: 'system', content: STYLE + '\n\n' + system }, { role: 'user', content }],
        response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
      };
      if (model.startsWith('openai/gpt-oss')) { body.reasoning_effort = 'low'; body.include_reasoning = false; }
      let r;
      try {
        r = await fetch(`${GROQ}/chat/completions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      } catch { lastErr = 'No internet connection?'; break; }
      if (r.ok) {
        const j = await r.json();
        const text = j.choices?.[0]?.message?.content || '';
        try { return JSON.parse(text); } catch { lastErr = 'Could not read the AI response. Try again.'; continue; }
      }
      let msg = '';
      try { msg = (await r.json()).error?.message || ''; } catch {}
      if (r.status === 401) throw new Error('Your Groq API key is invalid. Check it in Settings.');
      if (r.status === 429) {
        // Per-minute limit: wait a bit and retry. Per-day limit: move to the next model.
        const wait = parseFloat(r.headers.get('retry-after') || '0');
        if (wait && wait <= 20 && attempt === 0) { await sleep(wait * 1000 + 300); continue; }
        lastErr = 'Free daily limit reached for today. It resets tomorrow.';
        break;
      }
      if (r.status === 404 || /model/i.test(msg)) { lastErr = msg || 'Model unavailable'; break; } // model gone: try the next one
      lastErr = msg || `AI error (${r.status})`;
      if (r.status >= 500 && attempt === 0) { await sleep(1500); continue; }
      break;
    }
  }
  throw new Error(lastErr);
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
    maxTokens: 6000,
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
      { type: 'text', text: 'Translate this screenshot.' },
      { type: 'image_url', image_url: { url: `data:${mediaType};base64,${base64}` } },
    ],
    schema: SHOT_SCHEMA,
    maxTokens: 4000,
    vision: true,
  });
}

// ---------------- Chat simulator ----------------
const CHAT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['reply', 'reply_en', 'correction'],
  properties: {
    reply: { ...S, description: 'Your next message in character, in Chilean Spanish. 1-3 short sentences, like a real chat.' },
    reply_en: { ...S, description: 'English translation of reply.' },
    correction: {
      type: 'object', additionalProperties: false, required: ['needed', 'corrected', 'explanation', 'rule'],
      properties: {
        needed: { type: 'boolean', description: 'true if the learner\'s last message had a mistake or sounded unnatural for Chile.' },
        corrected: { ...S, description: 'How a Chilean would say the learner\'s last message. "" if not needed.' },
        explanation: { ...S, description: 'Short English explanation of what was wrong. "" if not needed.' },
        rule: { ...S, description: 'If the mistake was grammar: the grammar rule behind it, in simple English for a beginner, with a mini example (e.g. "Gustar: use gustan for plural things — me gustan los perros."). "" if not grammar or not needed.' },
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

// ---------------- Exercises ----------------
const EX_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['exercises'],
  properties: {
    exercises: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['type', 'question', 'options', 'answer', 'hint', 'english', 'explanation'],
        properties: {
          type: { type: 'string', enum: ['choice', 'fill', 'translate', 'order', 'listen'] },
          question: { ...S, description: 'choice/fill: Spanish sentence with ___ for the gap. translate: the ENGLISH sentence to translate. order/listen: "".' },
          options: { type: 'array', items: S, description: 'choice: 3 options (one correct). Others: [].' },
          answer: { ...S, description: 'choice/fill: the word(s) that go in the gap. translate/order/listen: the full correct Spanish sentence.' },
          hint: { ...S, description: 'fill: the base form in brackets-free text, e.g. "estar" or "hablar (yo)". Others: short hint or "".' },
          english: { ...S, description: 'English meaning of the complete Spanish sentence.' },
          explanation: { ...S, description: 'One or two short sentences in English explaining WHY the answer is right, naming the grammar rule.' },
        },
      },
    },
  },
};

export async function makeExercises(topic, words = []) {
  const r = await askJSON({
    system: `Write ${8} short exercises for a BEGINNER (A1-A2) learning Spanish to live in Chile.
Topic: ${topic.ai}
Mix of types, in this order: choice, fill, choice, translate, fill, order, listen, translate.
Rules:
- Sentences are short (4-9 words), everyday life in Chile (micro, metro, feria, completos, carrete, trabajo, depa).
- Use standard grammar that is correct everywhere. Chilean words (po, al tiro, luca, micro, polola) are welcome as vocabulary; only use voseo chileno when the topic is Chilean Spanish.
- choice: exactly 3 options, plausible mistakes a beginner makes; only one correct.
- fill: exactly one gap ___, the answer is 1-3 words, and ONLY ONE answer can fit (add the subject, e.g. "Tú ___ en el carrete", when the person would be ambiguous). "hint" = the base form, e.g. "estar" or "gustar".
- Every gap / question must have exactly one correct answer.
- order and listen: "answer" is one plain natural sentence of 4-8 words (no slashes); "question" is "" and "options" is [].
- translate: "question" is ONLY the English sentence (no "Translate:" prefix); a simple English sentence with exactly one natural Spanish answer; put the most natural one in "answer".
- Vary the sentences; do not repeat vocabulary.`,
    content: words.length ? `Use some of these saved words: ${words.slice(0, 30).join(', ')}` : 'Write the exercises.',
    schema: EX_SCHEMA,
    maxTokens: 5000,
  });
  return r.exercises;
}

const GRADE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['verdict', 'corrected', 'explanation', 'rule'],
  properties: {
    verdict: { type: 'string', enum: ['correct', 'almost', 'wrong'], description: 'almost = right idea with a small slip (accent, one letter, article).' },
    corrected: { ...S, description: 'The learner\'s sentence corrected with as few changes as possible (or the model answer if it was far off).' },
    explanation: { ...S, description: 'Short, friendly English explanation of each mistake. If correct, say what was good in one sentence.' },
    rule: { ...S, description: 'The grammar rule involved, in simple English with a mini example. "" if none.' },
  },
};

/** Grades a free-text Spanish answer. Accepts any correct, natural translation. */
export function gradeAnswer({ prompt, model, answer, topic }) {
  return askJSON({
    system: `Grade a beginner's Spanish answer. Topic being practised: ${topic}.
Accept ANY correct, natural Spanish answer, not only the model answer (different word order, synonyms, dropped subject pronouns, Chilean words are all fine).
Ignore capitalization and missing ¿ ¡ marks. A missing accent alone is "almost".`,
    content: `Task: translate into Spanish: "${prompt}"\nModel answer: "${model}"\nLearner wrote: "${answer}"`,
    schema: GRADE_SCHEMA,
    maxTokens: 1500,
  });
}
