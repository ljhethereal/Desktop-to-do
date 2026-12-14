const { app, BrowserWindow, clipboard, ipcMain, nativeTheme, screen } = require('electron')
const { execFile } = require('child_process')
const path = require('path')
const fs = require('fs')

app.setAppUserModelId('com.local.daiban')
app.setPath('userData', path.join(app.getPath('appData'), 'daiban'))

const dataFile = () => path.join(app.getPath('userData'), 'data.json')
const boundsFile = () => path.join(app.getPath('userData'), 'bounds.json')

function readJSON(file, fallback) {
  const parsed = readStore(file)
  return parsed.corrupt ? fallback : parsed.data
}

function readStore(file) {
  const read = (target) => JSON.parse(fs.readFileSync(target, 'utf8'))
  try {
    return { data: read(file), corrupt: false }
  } catch (err) {
    if (err && err.code === 'ENOENT') return { data: null, corrupt: false }
    try {
      return { data: read(file + '.bak'), corrupt: false }
    } catch {
      return { data: null, corrupt: true }
    }
  }
}

function writeJSON(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = file + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(value))
  if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak')
  fs.renameSync(tmp, file)
}

function clampBounds(bounds) {
  const area = screen.getDisplayMatching(bounds).workArea
  const width = Math.min(Math.max(bounds.width || 300, 280), area.width - 16)
  const height = Math.min(Math.max(bounds.height || 440, 400), area.height - 16)
  const x = Math.min(Math.max(bounds.x, area.x + 8), area.x + area.width - width - 8)
  const y = Math.min(Math.max(bounds.y, area.y + 8), area.y + area.height - height - 8)
  return { x, y, width, height }
}

function defaultBounds() {
  const area = screen.getPrimaryDisplay().workArea
  const width = 300
  const height = 440
  return {
    x: Math.round(area.x + area.width - width - 28),
    y: Math.round(area.y + area.height - height - 28),
    width,
    height,
  }
}

let win = null

function polishWindow(window) {
  if (process.platform !== 'win32' || !window || window.isDestroyed()) return
  const hwnd = window.getNativeWindowHandle().readBigUInt64LE().toString()
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DwmGlass {
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);
  [DllImport("user32.dll")] public static extern int SetClassLongPtr(IntPtr hwnd, int index, IntPtr value);
  [DllImport("user32.dll")] public static extern IntPtr GetClassLongPtr(IntPtr hwnd, int index);
}
"@
$hwnd = [IntPtr]::new([Int64]${hwnd})
function Set-Attr([int]$attr, [int]$value) {
  [void][DwmGlass]::DwmSetWindowAttribute($hwnd, $attr, [ref]$value, 4)
}
Set-Attr 33 2
Set-Attr 34 (-2)
Set-Attr 38 3
$style = [DwmGlass]::GetClassLongPtr($hwnd, -26)
$cleared = [IntPtr]::new($style.ToInt64() -band (-bnot 0x20000))
[void][DwmGlass]::SetClassLongPtr($hwnd, -26, $cleared)
`
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], () => {
    if (!window.isDestroyed()) window.setHasShadow(false)
  })
}

function createWindow() {
  const saved = readJSON(boundsFile(), null)
  const bounds = clampBounds(saved && Number.isFinite(saved.x) ? saved : defaultBounds())
  const data = readJSON(dataFile(), {})

  win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 280,
    minHeight: 400,
    frame: false,
    transparent: false,
    backgroundColor: '#00000000',
    thickFrame: false,
    roundedCorners: true,
    hasShadow: false,
    backgroundMaterial: 'acrylic',
    show: false,
    autoHideMenuBar: true,
    alwaysOnTop: data.alwaysOnTop === true,
    title: '待办',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'))
  win.once('ready-to-show', () => {
    win.setBackgroundMaterial('acrylic')
    win.setHasShadow(false)
    polishWindow(win)
    win.show()
  })

  const saveBounds = () => {
    if (!win || win.isDestroyed()) return
    writeJSON(boundsFile(), win.getBounds())
  }
  win.on('move', saveBounds)
  win.on('resize', saveBounds)
  win.on('closed', () => {
    win = null
  })
}

function broadcastTheme() {
  if (!win || win.isDestroyed()) return
  win.setBackgroundColor('#00000000')
  win.webContents.send('theme', nativeTheme.shouldUseDarkColors ? 'dark' : 'light')
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })

  app.whenReady().then(() => {
    createWindow()
    nativeTheme.on('updated', broadcastTheme)
  })
}

app.on('window-all-closed', () => app.quit())

function applyLogin(openAtLogin) {
  app.setLoginItemSettings({
    openAtLogin: !!openAtLogin,
    path: process.execPath,
    args: app.isPackaged ? [] : [path.resolve(app.getAppPath())],
  })
}

function storeData(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.items)) return false
  writeJSON(dataFile(), data)
  if (win && !win.isDestroyed() && typeof data.alwaysOnTop === 'boolean') {
    win.setAlwaysOnTop(data.alwaysOnTop)
  }
  if (typeof data.openAtLogin === 'boolean') {
    try { applyLogin(data.openAtLogin) } catch { /* keep the save if login settings fail */ }
  }
  return true
}

ipcMain.handle('load', () => readStore(dataFile()))

ipcMain.handle('save', (_event, data) => storeData(data))

ipcMain.on('save-now', (event, data) => {
  event.returnValue = storeData(data)
})

ipcMain.handle('theme', () => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light'))

ipcMain.handle('set-top', (_event, value) => {
  if (win && !win.isDestroyed()) win.setAlwaysOnTop(!!value)
  return true
})

ipcMain.handle('copy-text', (_event, text) => {
  clipboard.writeText(String(text || ''))
  return true
})

ipcMain.handle('close', () => {
  if (win && !win.isDestroyed()) win.close()
})

ipcMain.handle('bounds', () => (win && !win.isDestroyed() ? win.getBounds() : null))

ipcMain.handle('set-bounds', (_event, bounds) => {
  if (!win || win.isDestroyed() || !bounds) return
  if (![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)) return
  win.setBounds(clampBounds({
    x: Math.round(bounds.x),
    y: Math.round(bounds.y),
    width: Math.round(bounds.width),
    height: Math.round(bounds.height),
  }))
})

function fetchJSON(url) {
  return fetch(url, {
    headers: { 'User-Agent': 'daiban' },
    signal: AbortSignal.timeout(8000),
  }).then(async (response) => {
    if (!response.ok) throw new Error('request failed')
    return response.json()
  })
}

async function searchOpenMeteo(name) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=8&language=zh&format=json`
  const data = await fetchJSON(url)
  return (data.results || []).map((city) => ({
    name: city.name,
    admin1: city.admin1 || '',
    country: city.country || '',
    latitude: city.latitude,
    longitude: city.longitude,
    kind: 'place',
  }))
}

async function searchPhoton(name) {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(name)}&limit=8`
  const data = await fetchJSON(url)
  return (data.features || []).flatMap((feature) => {
    const props = feature.properties || {}
    const coords = feature.geometry && feature.geometry.coordinates
    if (!coords || coords.length < 2 || !props.name) return []
    if (['railway', 'highway', 'amenity', 'shop', 'tourism'].includes(props.osm_key)) return []
    return [{
      name: props.name,
      admin1: props.state || props.county || props.city || '',
      country: props.country || '',
      latitude: coords[1],
      longitude: coords[0],
      kind: props.type || props.osm_value || 'place',
    }]
  })
}

const placeKinds = new Set(['city', 'town', 'village', 'hamlet', 'administrative', 'district', 'county', 'locality', 'state', 'suburb', 'municipality', 'borough', 'quarter', 'neighbourhood', 'island', 'place'])

function cityScore(city, query) {
  const bare = city.name.replace(/(市|县|区|州)$/u, '')
  let score = 0
  if (city.name === query || bare === query) score += 100
  else if (city.name.includes(query) || query.includes(bare)) score += 40
  if (city.kind === 'city' || city.kind === 'state') score += 30
  else if (city.kind === 'district' || city.kind === 'county' || city.kind === 'locality') score += 16
  if (placeKinds.has(city.kind)) score += 8
  if (city.country === '中国' || city.country === 'China') score += 4
  return score
}

ipcMain.handle('search-city', async (_event, query) => {
  const name = String(query || '').trim()
  if (!name) return []
  const batches = await Promise.all([
    searchPhoton(name).catch(() => []),
    searchOpenMeteo(name).catch(() => []),
  ])
  const seen = new Set()
  const found = batches
    .flat()
    .filter((city) => Number.isFinite(city.latitude) && Number.isFinite(city.longitude))
  const places = found.filter((city) => placeKinds.has(city.kind))
  return (places.length ? places : found)
    .sort((a, b) => cityScore(b, name) - cityScore(a, name))
    .filter((city) => {
      const key = `${city.name}|${city.admin1}|${city.latitude.toFixed(2)}|${city.longitude.toFixed(2)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 6)
    .map(({ name: cityName, admin1, country, latitude, longitude }) => ({
      name: cityName,
      admin1,
      country,
      latitude,
      longitude,
    }))
})

ipcMain.handle('weather', async (_event, place) => {
  if (!place || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) throw new Error('weather failed')
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`
  const data = await fetchJSON(url)
  const code = data.current && data.current.weather_code
  const temp = data.current && Number(data.current.temperature_2m)
  if (typeof code !== 'number' || !Number.isFinite(temp)) throw new Error('weather failed')
  return { code, temp: Math.round(temp) }
})

ipcMain.handle('desktop-todo', () => {
  try {
    const file = path.join(app.getPath('desktop'), '待办.txt')
    return fs.readFileSync(file, 'utf8')
  } catch {
    return ''
  }
})
