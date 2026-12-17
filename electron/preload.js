// Narrow native abilities for the page:
// - HTTP requests to YouTube (blocked by CORS in a page)
// - a backup of the API keys in a file, so they survive even if the browser storage is lost
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('chilenoNative', {
  request: (opts) => ipcRenderer.invoke('chileno:http', opts),
  requestBytes: (opts) => ipcRenderer.invoke('chileno:bytes', opts),
  getKeys: () => ipcRenderer.sendSync('chileno:keys:get'),
  setKeys: (keys) => ipcRenderer.send('chileno:keys:set', keys),
});
