// Turns a video/audio file into Whisper-sized chunks (16 kHz mono WAV, ~10 min each).
const DIRECT_LIMIT = 24 * 1024 * 1024; // Groq free tier accepts files up to 25 MB
const RATE = 16000;
const CHUNK_SEC = 10 * 60;

export async function audioChunks(file, onStatus) {
  if (file.size <= DIRECT_LIMIT) {
    return [{ blob: file, name: file.name || 'video.mp4', offset: 0 }];
  }
  onStatus?.('Extracting audio…');
  const buf = await file.arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, RATE);
  let audio;
  try {
    audio = await ctx.decodeAudioData(buf);
  } catch {
    throw new Error('This browser could not read the audio of this video. Try an MP4 or WebM file.');
  }
  // Mix down to mono
  const len = audio.length;
  const mono = new Float32Array(len);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const ch = audio.getChannelData(c);
    for (let i = 0; i < len; i++) mono[i] += ch[i] / audio.numberOfChannels;
  }
  const chunks = [];
  const step = CHUNK_SEC * RATE;
  for (let start = 0; start < len; start += step) {
    const part = mono.subarray(start, Math.min(start + step, len));
    chunks.push({ blob: wav(part), name: `part${chunks.length}.wav`, offset: start / RATE });
  }
  return chunks;
}

function wav(samples) {
  const b = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE');
  w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([b], { type: 'audio/wav' });
}

/** Resize an image file and return { base64, mediaType, url } */
export async function prepImage(file, max = 1568) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.88);
  return { base64: url.split(',')[1], mediaType: 'image/jpeg', url };
}
