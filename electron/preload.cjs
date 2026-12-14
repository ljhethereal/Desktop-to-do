const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desk', {
  load: () => ipcRenderer.invoke('load'),
  save: (data) => ipcRenderer.invoke('save', data),
  saveNow: (data) => ipcRenderer.sendSync('save-now', data),
  theme: () => ipcRenderer.invoke('theme'),
  onTheme: (callback) => {
    ipcRenderer.on('theme', (_event, theme) => callback(theme))
  },
  setTop: (value) => ipcRenderer.invoke('set-top', value),
  close: () => ipcRenderer.invoke('close'),
  bounds: () => ipcRenderer.invoke('bounds'),
  setBounds: (bounds) => ipcRenderer.invoke('set-bounds', bounds),
  desktopTodo: () => ipcRenderer.invoke('desktop-todo'),
  copyText: (text) => ipcRenderer.invoke('copy-text', text),
  searchCity: (query) => ipcRenderer.invoke('search-city', query),
  weather: (place) => ipcRenderer.invoke('weather', place),
})
