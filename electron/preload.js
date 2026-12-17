// Gives the page one narrow native ability: HTTP requests to YouTube (blocked by CORS in a page).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('chilenoNative', {
  request: (opts) => ipcRenderer.invoke('chileno:http', opts),
});
