// Captioned videos library, synced between devices through data.videos.
// Captions (text) sync everywhere; video FILES stay on the device where they were opened,
// so each device remembers which files it has (local.files).
import { data, local, saveData, saveLocal, idb } from './store.js';

export const fileId = (f) => `file|${f.name}|${f.size}`;

let migrated = false;
async function migrate() {
  if (migrated) return;
  migrated = true;
  // Before v1.5 captions were kept only on this device (IndexedDB): move them into the synced library
  const old = await idb.all('transcripts').catch(() => []);
  for (const { key, value } of old) {
    let id = key;
    if (!key.startsWith('yt|')) {
      const parts = key.split('|'); // name|size|lastModified
      id = `file|${parts.slice(0, -2).join('|')}|${parts.at(-2)}`;
      local.files = { ...(local.files || {}), [id]: true };
    }
    if (!data.videos[id]) data.videos[id] = { ...value, updatedAt: Date.now() };
    await idb.del('transcripts', key).catch(() => {});
  }
  if (old.length) { saveLocal(); saveData(); }
}

export async function listVideos() {
  await migrate();
  return Object.entries(data.videos || {})
    .filter(([, v]) => !v.deleted && v.segments)
    .map(([id, v]) => ({ id, ...v, here: !!v.youtube || !!local.files?.[id] }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getVideo(id) {
  await migrate();
  const v = data.videos?.[id];
  return v && !v.deleted && v.segments ? v : null;
}

export function putVideo(id, v) {
  data.videos ||= {};
  data.videos[id] = { ...v, updatedAt: Date.now() };
  saveData();
}

export function deleteVideo(id) {
  data.videos[id] = { deleted: true, updatedAt: Date.now() };
  saveData();
  if (local.files?.[id]) { delete local.files[id]; saveLocal(); }
}

export function markFileHere(id) {
  if (local.files?.[id]) return;
  local.files = { ...(local.files || {}), [id]: true };
  saveLocal();
}
