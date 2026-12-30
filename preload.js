const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('larke', {
  call: (name, data) => ipcRenderer.invoke('larke:call', name, data),
  onEvent: fn => { const f = (_, value) => fn(value); ipcRenderer.on('larke:event', f); return () => ipcRenderer.removeListener('larke:event', f); }
});