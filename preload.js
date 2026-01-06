const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getAssets: () => ipcRenderer.invoke('get-assets'),
  addAsset: (asset) => ipcRenderer.invoke('add-asset', asset),
  deleteAsset: (id) => ipcRenderer.invoke('delete-asset', id),
  selectFile: () => ipcRenderer.invoke('select-file'),
  importFile: (filePath) => ipcRenderer.invoke('import-file', filePath)
});