// Narrow native abilities for the page:
// - HTTP requests to YouTube (blocked by CORS in a page)
// - recording the audio of YouTube videos without captions
// - a backup of the API keys in a file, so they survive even if the browser storage is lost
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('chilenoNative', {
  request: (opts) => ipcRenderer.invoke('chileno:http', opts),
  getKeys: () => ipcRenderer.sendSync('chileno:keys:get'),
  setKeys: (keys) => ipcRenderer.send('chileno:keys:set', keys),
  // Plays a YouTube video hidden and silent, and returns its audio (WAV bytes)
  captureAudio: async (id, onProgress) => {
    const fn = (_e, p) => onProgress?.(p);
    ipcRenderer.on('chileno:capture:progress', fn);
    try { return await ipcRenderer.invoke('chileno:capture', { id }); }
    finally { ipcRenderer.removeListener('chileno:capture:progress', fn); }
  },
  cancelCapture: () => ipcRenderer.send('chileno:capture:cancel'),
});
