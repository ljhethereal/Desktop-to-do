const L = TodoLogic

const state = {
  items: [],
  level: 'day',
  selected: L.todayISO(),
  hideCompleted: false,
  alwaysOnTop: false,
  city: null,
  weather: null,
  weatherAt: 0,
  dismissedStarter: false,
  openAtLogin: true,
  longOpen: false,
  draft: '',
  longDraft: '',
  ui: freshUI(),
}

let undoTimer = 0
let cityToken = 0
let saveTimer = 0
let todayMark = L.todayISO()

function freshUI() {
  return {
    menu: false,
    calendar: false,
    calMonth: L.todayISO().slice(0, 7),
    importOpen: false,
    importText: '',
    rows: [],
    skipped: 0,
    truncated: false,
    editing: null,
    openText: null,
    undo: null,
    cityQuery: '',
    cities: [],
    cityMsg: '',
    move: null,
    notice: null,
  }
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]))
}

function today() {
  return L.todayISO()
}

function writable(iso) {
  return iso >= today()
}

function snapshot() {
  return {
    items: state.items,
    level: state.level,
    selected: state.selected,
    hideCompleted: state.hideCompleted,
    alwaysOnTop: state.alwaysOnTop,
    city: state.city,
    weather: state.weather,
    weatherAt: state.weatherAt,
      dismissedStarter: state.dismissedStarter,
      openAtLogin: state.openAtLogin,
      longOpen: state.longOpen,
  }
}

function persist(immediate) {
  clearTimeout(saveTimer)
  if (immediate) {
    window.desk.saveNow(snapshot())
    return
  }
  saveTimer = setTimeout(() => window.desk.save(snapshot()), 200)
}

function dayItems(iso, respectHide) {
  return state.items
    .filter((item) => item.kind === 'day' && item.date === iso)
    .filter((item) => !(respectHide && state.hideCompleted && item.done))
    .sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      if (a.done && b.done) return (a.doneAt || 0) - (b.doneAt || 0)
      return (a.order || 0) - (b.order || 0)
    })
}

function checkSVG() {
  return '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.2 6.4 11 12.5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
}

function weatherSVG(icon) {
  const common = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"'
  if (icon === 'sun') return `<svg ${common}><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v2.2M12 18.3v2.2M4.8 4.8l1.6 1.6M17.6 17.6l1.6 1.6M3.5 12h2.2M18.3 12h2.2M4.8 19.2l1.6-1.6M17.6 6.4l1.6-1.6"/></svg>`
  if (icon === 'rain' || icon === 'storm') return `<svg ${common}><path d="M7 16a4.5 4.5 0 1 1 1.2-8.8A5.5 5.5 0 0 1 18 9.5 3.5 3.5 0 0 1 17.5 16H7z"/><path d="M8 19.5l.8 1.5M12 19.5l.8 1.5M16 19.5l.8 1.5"/></svg>`
  if (icon === 'snow') return `<svg ${common}><path d="M12 4v16M5.5 7.5l13 9M18.5 7.5l-13 9"/></svg>`
  if (icon === 'fog') return `<svg ${common}><path d="M4 10h16M6 14h12M5 18h14"/></svg>`
  return `<svg ${common}><path d="M7 17a4.5 4.5 0 1 1 1.2-8.8A5.5 5.5 0 0 1 18 10.5 3.5 3.5 0 0 1 17.5 17H7z"/></svg>`
}

function itemRow(item, compact) {
  const canWrite = item.kind !== 'day' || writable(item.date)
  const editing = state.ui.editing === item.id
  const source = item.sourceDate ? `<span class="meta">来自 ${esc(L.monthDayLabel(item.sourceDate))}</span>` : ''
  const time = item.time ? `<span class="meta">${esc(item.time)}</span>` : ''
  const due = !compact && item.kind === 'day' && item.date > today() && state.level !== 'soon'
    ? `<span class="meta due">${esc(L.dueLabel(item.date, today()))} · ${esc(L.monthDayLabel(item.date))}</span>`
    : ''
  const undone = item.undoneMark && !item.done ? '<span class="tag">未做</span>' : ''
  const mark = item.done
    ? `<span class="mark on">${checkSVG()}</span>`
    : canWrite
      ? `<button class="check" data-act="toggle" data-id="${item.id}" aria-label="完成"></button>`
      : '<span class="mark"></span>'
  const textBtn = `<button class="text ${item.done ? 'done' : ''} ${!compact && state.ui.openText === item.id ? 'open' : ''}" data-act="edit" data-id="${item.id}" data-compact="${compact ? '1' : ''}" title="${esc(item.text)}">${esc(item.text)}</button>`
  const body = editing
    ? `<textarea class="edit" id="edit-input" data-id="${item.id}" rows="3">${esc(item.text)}</textarea>`
    : due
      ? `<div class="body">${textBtn}${due}</div>`
      : textBtn
  const grip = canWrite && !item.done && item.kind === 'day'
    ? `<span class="grip" draggable="true" data-drag="${item.id}">⋮⋮</span>`
    : '<span class="grip"></span>'
  const del = canWrite || item.kind === 'day'
    ? `<button class="iconbtn" data-act="delete" data-id="${item.id}" aria-label="删除">×</button>`
    : ''
  const mover = canWrite && !compact && !editing
    ? `<button class="iconbtn word" data-act="move" data-id="${item.id}" aria-label="改期">${state.ui.move === item.id ? '收' : '改'}</button>`
    : ''
  const movePanel = state.ui.move === item.id && canWrite && !compact
    ? `<div class="move">
        <input type="date" data-act="move-date" data-id="${item.id}" min="${today()}" value="${item.date && item.date >= today() ? esc(item.date) : today()}" />
      </div>`
    : ''
  return `<div class="row ${compact ? 'compact' : ''}" data-drop="${item.id}">${grip}${mark}${body}${time}${undone}${source}${mover}${del}${movePanel}</div>`
}

function header() {
  const selected = state.selected
  const rel = L.relativeLabel(selected, today())
  const back = selected === today() ? '' : '<button class="textbtn" data-act="goto-today">回到今天</button>'
  const lock = writable(selected) ? '' : '<span class="lock">只读</span>'
  const wx = state.weather
    ? `<div class="wx">${weatherSVG(state.weather.icon)}<span>${esc(state.weather.text)}</span><b>${esc(state.weather.temp)}°</b></div>`
    : ''
  const prevOff = selected <= L.cutoff(today()) ? 'disabled' : ''
  return `<header class="top">
    <div>
      <div class="wd">${esc(L.weekdayLabel(selected))}</div>
      <div class="sub">
        <button class="datebtn" data-act="calendar">${esc(L.monthDayLabel(selected))}</button>
        ${rel ? `<span class="rel">${rel}</span>` : ''}
        ${lock}
        <button class="nav" data-act="shift-day" data-dir="-1" ${prevOff}>‹</button>
        <button class="nav" data-act="shift-day" data-dir="1">›</button>
        ${back}
      </div>
    </div>
    <div class="side">${wx}<button class="more" data-act="menu" aria-label="更多">···</button></div>
  </header>`
}

function monthBlock() {
  const [year, month] = state.selected.split('-').map(Number)
  const first = `${year}-${String(month).padStart(2, '0')}-01`
  const start = L.weekDates(first)[0]
  const cells = Array.from({ length: 42 }, (_v, index) => L.addDays(start, index))
  while (cells.length > 28 && cells.slice(-7).every((date) => Number(date.slice(5, 7)) !== month)) cells.splice(-7, 7)
  const limit = L.cutoff(today())
  const grid = cells.map((date) => {
    if (Number(date.slice(5, 7)) !== month) return '<span class="sq pad"></span>'
    const level = L.heatmapLevel(state.items, date)
    const on = date === state.selected ? 'on' : ''
    const disabled = date < limit ? 'disabled' : ''
    return `<button class="sq ${level} ${on}" data-act="select" data-date="${date}" title="${esc(L.monthDayLabel(date))}" ${disabled}></button>`
  }).join('')
  const heads = ['一', '二', '三', '四', '五', '六', '日'].map((label) => `<span>${label}</span>`).join('')
  return `<section class="heat">
    <div class="heat-bar">
      <button class="nav" data-act="shift-month" data-dir="-1" ${first <= limit ? 'disabled' : ''}>‹</button>
      <span>${year}年${month}月</span>
      <button class="nav" data-act="shift-month" data-dir="1">›</button>
    </div>
    <div class="heat-wd">${heads}</div>
    <div class="heat-grid">${grid}</div>
  </section>`
}

function levelBar() {
  const choices = [['soon', '接下来'], ['day', '当日'], ['week', '星期'], ['month', '月']]
  return `<div class="levels">${choices.map(([id, label]) =>
    `<button class="${state.level === id ? 'on' : ''}" data-act="set-level" data-level="${id}">${label}</button>`
  ).join('')}</div>`
}

function weekStrip() {
  const days = L.weekDates(state.selected)
  const chips = days.map((date) => {
    const hasItems = dayItems(date, false).length > 0
    const dot = hasItems ? L.heatmapLevel(state.items, date) : 'none'
    return `<button class="chip ${date === state.selected ? 'on' : ''} ${date === today() ? 'today' : ''}" data-act="select" data-date="${date}">
      <span>${L.WEEK_LABEL[L.weekdayIndex(date)]}</span>
      <b>${parseInt(date.slice(8), 10)}</b>
      <i class="dot ${dot}"></i>
    </button>`
  }).join('')
  return `<div class="strip">
    <button class="nav" data-act="shift-week" data-dir="-1">‹</button>
    <div class="strip-days">${chips}</div>
    <button class="nav" data-act="shift-week" data-dir="1">›</button>
  </div>`
}

function columns() {
  const days = L.weekDates(state.selected)
  return `<div class="cols">${days.map((date) => {
    const items = dayItems(date, true).map((item) => itemRow(item, true)).join('')
    return `<section class="col ${date === state.selected ? 'on' : ''}">
      <button class="colhead" data-act="select" data-date="${date}"><span>${L.WEEK_LABEL[L.weekdayIndex(date)]}</span><b>${parseInt(date.slice(8), 10)}</b></button>
      <div class="mini">${items || ''}</div>
    </section>`
  }).join('')}</div>`
}

function soonBlock() {
  const items = state.items
    .filter((item) => item.kind === 'day' && item.date && item.date >= today() && !item.done)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')) || (a.order || 0) - (b.order || 0))
  if (!items.length) return '<div class="list"><div class="empty">接下来没有待办</div></div>'
  const groups = []
  items.forEach((item) => {
    const last = groups[groups.length - 1]
    if (!last || last.date !== item.date) groups.push({ date: item.date, items: [item] })
    else last.items.push(item)
  })
  return `<div class="list soon">${groups.map((group) => `
    <div class="soon-head"><b>${esc(L.weekdayLabel(group.date))} ${esc(L.monthDayLabel(group.date))}</b><span>${esc(L.dueLabel(group.date, today()))}</span></div>
    ${group.items.map((item) => itemRow(item, false)).join('')}
  `).join('')}</div>`
}

function dayList(compact) {
  const items = dayItems(state.selected, true)
  const cls = compact ? 'list compact' : 'list'
  if (!items.length) return `<div class="${cls}"><div class="empty">这一天还没有事项</div></div>`
  return `<div class="${cls}">${items.map((item) => itemRow(item, false)).join('')}</div>`
}

function composer() {
  if (state.level === 'soon') {
    return `<input class="composer" id="draft" placeholder="输入事项，写上日期就归到那一天" value="${esc(state.draft)}" />`
  }
  if (!writable(state.selected)) return ''
  const label = state.level === 'week'
    ? `将加入 ${L.weekdayLabel(state.selected)} ${L.monthDayLabel(state.selected)}`
    : state.selected === today()
      ? '输入今天的事项'
      : `输入 ${L.monthDayLabel(state.selected)} 的事项`
  return `<input class="composer" id="draft" placeholder="${esc(label)}" value="${esc(state.draft)}" />`
}

function menu() {
  if (!state.ui.menu) return ''
  const cities = state.ui.cities.map((city, index) =>
    `<button class="city-hit" data-act="pick-city" data-i="${index}">${esc(city.name)}${city.admin1 ? ' · ' + esc(city.admin1) : ''}${city.country ? ' · ' + esc(city.country) : ''}</button>`
  ).join('')
  return `<div class="menu">
    <button data-act="toggle-top">${state.alwaysOnTop ? '取消上浮' : '上浮'}</button>
    <button data-act="toggle-login">${state.openAtLogin ? '取消开机启动' : '开机启动'}</button>
    <button data-act="copy-text">复制成文本</button>
    <button data-act="open-import">导入文本</button>
    <button data-act="fill-desktop">填入桌面待办.txt</button>
    <button data-act="toggle-hide">${state.hideCompleted ? '显示已完成' : '隐藏已完成'}</button>
    <label>天气城市<input id="city-input" placeholder="例如 杭州" value="${esc(state.ui.cityQuery || (state.city && state.city.name) || '')}" /></label>
    <button data-act="find-city">查找城市</button>
    ${cities}
    <div class="hint">${esc(state.ui.cityMsg || (state.city ? state.city.name : '未选城市时不显示天气'))}</div>
    <button data-act="close-app">关闭</button>
  </div>`
}

function calendar() {
  if (!state.ui.calendar) return ''
  const [year, month] = state.ui.calMonth.split('-').map(Number)
  const first = `${year}-${String(month).padStart(2, '0')}-01`
  const start = L.weekDates(first)[0]
  const cells = Array.from({ length: 42 }, (_v, index) => L.addDays(start, index))
  const limit = L.cutoff(today())
  const buttons = cells.map((date) => {
    const outside = Number(date.slice(5, 7)) !== month
    const disabled = date < limit
    const cls = [
      date === state.selected ? 'on' : '',
      date === today() ? 'today' : '',
      outside ? 'out' : '',
    ].filter(Boolean).join(' ')
    return `<button class="${cls}" data-act="select" data-date="${date}" ${disabled ? 'disabled' : ''}>${Number(date.slice(8))}</button>`
  }).join('')
  const heads = ['一', '二', '三', '四', '五', '六', '日'].map((label) => `<span>${label}</span>`).join('')
  return `<div class="cal">
    <div class="cal-bar">
      <button class="nav" data-act="cal-move" data-dir="-1">‹</button>
      <span>${year}年${month}月</span>
      <button class="nav" data-act="cal-move" data-dir="1">›</button>
    </div>
    <div class="cal-wd">${heads}</div>
    <div class="cal-grid">${buttons}</div>
  </div>`
}

function toast() {
  if (state.ui.undo) return '<div class="toast"><span>已删除</span><button class="textbtn" data-act="undo">撤销</button></div>'
  if (state.ui.notice) return `<div class="toast"><span>${esc(state.ui.notice)}</span></div>`
  return ''
}

function statusText(row) {
  const names = { ok: '已识别', unassigned: '未分配', past: '日期已过去', ambiguous: '歧义', empty: '缺少正文' }
  const extra = [
    row.date && row.status !== 'unassigned' ? L.monthDayLabel(row.date) : '',
    row.time || '',
    row.timeNote || '',
    row.done ? '已完成' : '',
  ].filter(Boolean).join(' · ')
  return `${names[row.status] || ''}${extra ? ' · ' + extra : ''}`
}

function importView() {
  const rows = state.ui.rows.map((row, index) => {
    const dateField = row.action === 'date'
      ? `<input type="date" data-act="dest-date" data-i="${index}" min="${today()}" value="${esc(row.actionDate || '')}" />`
      : ''
    return `<div class="irow">
      <div class="text">${esc(row.text || row.raw)}</div>
      <div class="status">${esc(statusText(row))}</div>
      <div class="row-dest">
        <select data-act="dest" data-i="${index}">
          <option value="skip" ${row.action === 'skip' ? 'selected' : ''}>跳过</option>
          <option value="date" ${row.action === 'date' ? 'selected' : ''}>指定日期</option>
        </select>
        ${dateField}
      </div>
    </div>`
  }).join('')
  const notes = [
    state.ui.skipped ? `已略过 ${state.ui.skipped} 行标题` : '',
    state.ui.truncated ? '只处理前 300 行' : '',
  ].filter(Boolean).join(' · ')
  return `<section class="import">
    <div class="source" id="import-text" contenteditable="true" data-placeholder="一行一条，例如：计网第六章作业 11.24">${esc(state.ui.importText)}</div>
    <div class="import-actions">
      <button class="pill" data-act="parse">解析</button>
      <button class="pill primary" data-act="write-import" ${canWrite() ? '' : 'disabled'}>写入</button>
      <button class="pill" data-act="close-import">关闭</button>
    </div>
    ${notes ? `<div class="status">${esc(notes)}</div>` : ''}
    <div class="list">${rows || '<div class="empty">贴上文字后点解析</div>'}</div>
  </section>`
}

function canWrite() {
  return state.ui.rows.some((row) => rowReady(row))
}

function rowReady(row) {
  const text = (row.text || '').trim()
  if (!text) return false
  if (row.action === 'date') return !!(row.actionDate && row.actionDate >= today())
  return false
}

function render() {
  const view = state.level === 'heat' ? 'month' : state.level
  const wideWeek = window.innerWidth >= 720
  const body = state.ui.importOpen
    ? importView()
    : `${levelBar()}
      ${view === 'month' ? monthBlock() : ''}
      ${view === 'soon' ? soonBlock() : ''}
      ${view === 'week' ? (wideWeek ? columns() : weekStrip()) : ''}
      ${view === 'day' || view === 'month' || (view === 'week' && !wideWeek) ? dayList(view === 'month') : ''}
      ${composer()}`
  const open = view === 'soon'
    ? state.items.filter((item) => item.kind === 'day' && item.date >= today() && !item.done).length
    : state.items.filter((item) => item.kind === 'day' && item.date === state.selected && !item.done).length
  const count = view === 'soon' ? `接下来 ${open} 件` : `${open} 件未完成`
  document.getElementById('app').innerHTML = `
    ${header()}
    ${!state.ui.importOpen && open ? `<div class="count">${count}</div>` : ''}
    ${body}
    ${menu()}
    ${calendar()}
    ${toast()}
  `
  const edit = document.getElementById('edit-input')
  if (edit) {
    edit.focus()
    edit.setSelectionRange(edit.value.length, edit.value.length)
  }
}

function decorate(rows) {
  return rows.map((row) => ({
    ...row,
    action: row.status === 'ok' ? 'date' : 'skip',
    actionDate: row.status === 'ok' ? row.date : '',
  }))
}

function applyParse(text) {
  const result = L.parseImport(text, today())
  state.ui.importText = text
  state.ui.rows = decorate(result.rows)
  state.ui.skipped = result.skipped
  state.ui.truncated = result.truncated
}

function makeDay(text, date, extra) {
  return {
    id: L.uid(),
    kind: 'day',
    text,
    date,
    time: extra && extra.time ? extra.time : null,
    done: !!(extra && extra.done),
    doneAt: extra && extra.done ? Date.now() : null,
    order: Date.now(),
    frozen: false,
    undoneMark: false,
    copyId: null,
    copyDismissed: false,
  }
}

function addDraft() {
  const text = state.draft.trim()
  if (!text) return
  const parsed = L.parseLine(text, today())
  if (parsed.status === 'ok') {
    state.items.push(makeDay(parsed.text, parsed.date, parsed))
    state.selected = parsed.date
  } else {
    const date = writable(state.selected) ? state.selected : today()
    if (state.level !== 'soon' && !writable(state.selected)) return
    state.items.push(makeDay(text, date))
    if (!writable(state.selected)) state.selected = date
  }
  state.draft = ''
  persist()
  render()
}

function commitEdit(id, value) {
  const text = value.trim()
  state.ui.editing = null
  if (!text) {
    removeItem(id)
    return
  }
  state.items = state.items.map((item) => (item.id === id ? { ...item, text } : item))
  persist()
  render()
}

function removeItem(id) {
  const prev = state.items.map((item) => ({ ...item }))
  const target = state.items.find((item) => item.id === id)
  state.items = state.items.filter((item) => item.id !== id)
  if (target && target.kind === 'copy' && target.sourceId) {
    state.items = state.items.map((item) => (
      item.id === target.sourceId ? { ...item, copyDismissed: true, copyId: null } : item
    ))
  }
  state.ui.undo = { items: prev }
  clearTimeout(undoTimer)
  undoTimer = setTimeout(() => {
    state.ui.undo = null
    render()
  }, 4000)
  persist()
  render()
}

let noticeTimer = 0

function notice(text) {
  state.ui.notice = text
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    state.ui.notice = null
    render()
  }, 1600)
  render()
}

function moveItem(id, dest) {
  const item = state.items.find((entry) => entry.id === id)
  if (!item || !dest || dest < today()) return
  if (item.kind === 'day' && !writable(item.date)) return
  state.items = state.items.map((entry) => (entry.id === id ? {
    ...entry,
    kind: 'day',
    date: dest,
    sourceDate: null,
    sourceId: null,
    frozen: false,
    undoneMark: false,
    copyId: entry.kind === 'day' ? entry.copyId : null,
    copyDismissed: false,
  } : entry))
  state.selected = dest
  state.ui.move = null
  persist()
  render()
}

function selectDate(iso) {
  if (!iso || iso < L.cutoff(today())) return
  state.selected = iso
  state.ui.calendar = false
  persist()
  render()
}

function shiftSelected(days) {
  const next = L.addDays(state.selected, days)
  if (next < L.cutoff(today())) return
  state.selected = next
  persist()
  render()
}

function shiftMonth(dir) {
  const [year, month, day] = state.selected.split('-').map(Number)
  const cursor = new Date(year, month - 1 + dir, 1)
  const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
  const next = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`
  if (next < L.cutoff(today())) return
  state.selected = next
  persist()
  render()
}

async function findCity() {
  const input = document.getElementById('city-input')
  const query = (input ? input.value : state.ui.cityQuery).trim()
  state.ui.cityQuery = query
  if (!query) {
    state.ui.cityMsg = '先输入城市'
    render()
    return
  }
  state.ui.cityMsg = '正在查找…'
  render()
  const token = ++cityToken
  try {
    const cities = await window.desk.searchCity(query)
    if (token !== cityToken) return
    state.ui.cities = cities
    state.ui.cityMsg = cities.length ? `找到 ${cities.length} 个` : '没有找到这个城市'
  } catch {
    if (token !== cityToken) return
    state.ui.cities = []
    state.ui.cityMsg = '查找失败，请再试一次'
  }
  render()
}

let weatherBusy = false

async function refreshWeather() {
  if (!state.city || weatherBusy) return
  weatherBusy = true
  try {
    const current = await window.desk.weather(state.city)
    const visual = L.weatherVisual(current.code)
    if (!visual || !Number.isFinite(current.temp)) throw new Error('weather failed')
    const next = { ...visual, temp: current.temp }
    const prev = state.weather
    const same = prev && prev.temp === next.temp && prev.text === next.text && prev.icon === next.icon
    state.weather = next
    state.weatherAt = Date.now()
    state.ui.cityMsg = state.city.name
    if (!same) {
      persist()
      render()
    }
  } catch {
    if (!state.weather) {
      state.ui.cityMsg = '暂时取不到天气'
      render()
    }
  } finally {
    weatherBusy = false
  }
}

function readImportText() {
  const box = document.getElementById('import-text')
  if (box) state.ui.importText = box.innerText.replace(/\u00a0/g, ' ')
  return state.ui.importText
}

const actions = {
  menu() {
    state.ui.menu = !state.ui.menu
    state.ui.calendar = false
    render()
  },
  calendar() {
    state.ui.calendar = !state.ui.calendar
    state.ui.menu = false
    state.ui.calMonth = state.selected.slice(0, 7)
    render()
  },
  'goto-today'() { selectDate(today()) },
  'shift-day'(node) { shiftSelected(Number(node.dataset.dir)) },
  'shift-week'(node) { shiftSelected(Number(node.dataset.dir) * 7) },
  select(node) { selectDate(node.dataset.date) },
  'set-level'(node) {
    const level = node.dataset.level
    if (!['soon', 'day', 'week', 'month'].includes(level)) return
    state.level = level
    persist()
    render()
  },
  'shift-month'(node) { shiftMonth(Number(node.dataset.dir)) },
  'toggle-top'() {
    state.alwaysOnTop = !state.alwaysOnTop
    window.desk.setTop(state.alwaysOnTop)
    persist()
    render()
  },
  'toggle-login'() {
    state.openAtLogin = !state.openAtLogin
    persist()
    render()
  },
  async 'copy-text'() {
    const text = L.exportText(state.items)
    if (!text.trim()) {
      state.ui.menu = false
      notice('没有事项')
      return
    }
    try {
      await window.desk.copyText(text)
      state.ui.menu = false
      notice('已复制')
    } catch {
      notice('复制失败')
    }
  },
  'toggle-hide'() {
    state.hideCompleted = !state.hideCompleted
    persist()
    render()
  },
  'close-app'() { window.desk.close() },
  'open-import'() {
    state.ui.menu = false
    state.ui.importOpen = true
    render()
  },
  async 'fill-desktop'() {
    const text = await window.desk.desktopTodo()
    state.ui.importText = text || ''
    state.ui.menu = false
    state.ui.importOpen = true
    if (text) applyParse(text)
    render()
  },
  parse() {
    applyParse(readImportText())
    render()
  },
  'close-import'() {
    state.ui.importOpen = false
    if (!state.items.length) state.dismissedStarter = true
    persist()
    render()
  },
  'write-import'() {
    let count = 0
    state.ui.rows.forEach((row) => {
      if (!rowReady(row)) return
      const text = row.text.trim()
      state.items.push(makeDay(text, row.actionDate, row))
      count += 1
    })
    if (!count) return
    state.ui.importOpen = false
    state.dismissedStarter = true
    const first = state.ui.rows.find((row) => row.action === 'date' && row.actionDate)
    if (first) state.selected = first.actionDate
    persist()
    render()
  },
  dest(node) {
    const row = state.ui.rows[Number(node.dataset.i)]
    row.action = node.value
    if (row.action === 'date' && !row.actionDate) row.actionDate = row.date && row.date >= today() ? row.date : today()
    render()
  },
  toggle(node) {
    const id = node.dataset.id
    state.items = state.items.map((item) => {
      if (item.id !== id) return item
      if (item.kind === 'day' && !writable(item.date)) return item
      const done = !item.done
      return { ...item, done, doneAt: done ? Date.now() : null, undoneMark: done ? false : item.undoneMark }
    })
    persist()
    render()
  },
  delete(node) { removeItem(node.dataset.id) },
  move(node) {
    const id = node.dataset.id
    state.ui.move = state.ui.move === id ? null : id
    render()
  },
  undo() {
    if (!state.ui.undo) return
    state.items = state.ui.undo.items
    state.ui.undo = null
    clearTimeout(undoTimer)
    persist()
    render()
  },
  edit(node) {
    const item = state.items.find((entry) => entry.id === node.dataset.id)
    if (!item) return
    const compact = node.dataset.compact === '1'
    const canWrite = item.kind !== 'day' || writable(item.date)
    const overflowing = node.scrollHeight > node.clientHeight + 2
    if (!compact && overflowing && state.ui.openText !== item.id) {
      state.ui.openText = item.id
      render()
      return
    }
    if (!canWrite) {
      state.ui.openText = null
      render()
      return
    }
    state.ui.openText = null
    state.ui.editing = item.id
    render()
  },
  'cal-move'(node) {
    const [year, month] = state.ui.calMonth.split('-').map(Number)
    const date = new Date(year, month - 1 + Number(node.dataset.dir), 1)
    state.ui.calMonth = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
    render()
  },
  'find-city': findCity,
  'pick-city'(node) {
    const city = state.ui.cities[Number(node.dataset.i)]
    if (!city || !Number.isFinite(city.latitude) || !Number.isFinite(city.longitude)) return
    state.city = {
      name: city.name,
      admin1: city.admin1 || '',
      latitude: city.latitude,
      longitude: city.longitude,
    }
    state.ui.cities = []
    state.ui.cityQuery = city.name
    state.ui.cityMsg = city.name
    refreshWeather(true)
  },
}

document.getElementById('app').addEventListener('click', (event) => {
  const node = event.target.closest('[data-act]')
  if (!node || node.disabled) return
  if (node.tagName === 'SELECT' || node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') return
  const action = actions[node.dataset.act]
  if (action) action(node)
})

document.getElementById('app').addEventListener('change', (event) => {
  const node = event.target.closest('[data-act]')
  if (!node) return
  if (node.dataset.act === 'dest') actions.dest(node)
  if (node.dataset.act === 'dest-date') {
    state.ui.rows[Number(node.dataset.i)].actionDate = node.value
    render()
  }
  if (node.dataset.act === 'move-date') moveItem(node.dataset.id, node.value)
})

document.getElementById('app').addEventListener('input', (event) => {
  if (event.target.id === 'draft') state.draft = event.target.value
  if (event.target.id === 'import-text') state.ui.importText = event.target.innerText
  if (event.target.id === 'city-input') state.ui.cityQuery = event.target.value
})

document.getElementById('app').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.id === 'draft') {
    event.preventDefault()
    addDraft()
  }
  if (event.key === 'Enter' && event.target.id === 'edit-input') {
    if (event.shiftKey) return
    event.preventDefault()
    commitEdit(event.target.dataset.id, event.target.value)
  }
  if (event.key === 'Escape') {
    if (state.ui.editing || state.ui.openText || state.ui.move) {
      state.ui.editing = null
      state.ui.openText = null
      state.ui.move = null
      render()
      return
    }
    state.ui.menu = false
    state.ui.calendar = false
    render()
  }
  if (event.key === 'Enter' && event.target.id === 'city-input') {
    event.preventDefault()
    findCity()
  }
})

document.getElementById('app').addEventListener('dragstart', (event) => {
  const grip = event.target.closest('[data-drag]')
  if (!grip) return
  event.dataTransfer.setData('text/plain', grip.dataset.drag)
  event.dataTransfer.effectAllowed = 'move'
})

document.getElementById('app').addEventListener('dragover', (event) => {
  if (event.target.closest('[data-drop]')) event.preventDefault()
})

document.getElementById('app').addEventListener('drop', (event) => {
  const row = event.target.closest('[data-drop]')
  if (!row) return
  event.preventDefault()
  const fromId = event.dataTransfer.getData('text/plain')
  const toId = row.dataset.drop
  if (!fromId || fromId === toId) return
  const from = state.items.find((item) => item.id === fromId)
  const to = state.items.find((item) => item.id === toId)
  if (!from || !to || from.kind !== 'day' || from.date !== to.date || from.done || to.done || from.frozen) return
  const ids = state.items
    .filter((item) => item.kind === 'day' && item.date === from.date && !item.done)
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((item) => item.id)
    .filter((id) => id !== fromId)
  ids.splice(Math.max(0, ids.indexOf(toId)), 0, fromId)
  const order = new Map(ids.map((id, index) => [id, index]))
  state.items = state.items.map((item) => (order.has(item.id) ? { ...item, order: order.get(item.id) } : item))
  persist()
  render()
})

let weekWide = window.innerWidth >= 720
window.addEventListener('resize', () => {
  const next = window.innerWidth >= 720
  if (next === weekWide) return
  weekWide = next
  if (state.level === 'week') render()
})

window.addEventListener('beforeunload', () => persist(true))

function applyRollover() {
  const mark = today()
  const viewingToday = state.selected === todayMark
  state.items = L.rollover(state.items, mark)
  if (viewingToday) state.selected = mark
  if (state.selected < L.cutoff(mark)) state.selected = mark
  todayMark = mark
}

async function boot() {
  const theme = await window.desk.theme()
  document.documentElement.dataset.theme = theme
  window.desk.onTheme((next) => {
    document.documentElement.dataset.theme = next
  })
  const loaded = await window.desk.load()
  const saved = loaded && loaded.data
  const corrupt = !!(loaded && loaded.corrupt)
  if (saved && typeof saved === 'object') {
    state.items = Array.isArray(saved.items) ? saved.items : []
    state.level = saved.level === 'heat' ? 'month' : (['soon', 'day', 'week', 'month'].includes(saved.level) ? saved.level : 'day')
    state.hideCompleted = !!saved.hideCompleted
    state.alwaysOnTop = saved.alwaysOnTop === true
    state.city = saved.city || null
    state.weather = saved.weather || null
    state.weatherAt = saved.weatherAt || 0
    state.dismissedStarter = !!saved.dismissedStarter
    state.openAtLogin = saved.openAtLogin !== false
    state.longOpen = !!saved.longOpen
    if (state.city) state.ui.cityQuery = state.city.name
  }
  todayMark = today()
  state.selected = today()
  applyRollover()
  if (!corrupt) persist()
  render()
  if (!state.items.length && !state.dismissedStarter) {
    const text = await window.desk.desktopTodo()
    if (text && text.trim()) {
      state.ui.importOpen = true
      applyParse(text)
      render()
    }
  }
  refreshWeather()
  setInterval(() => {
    if (today() !== todayMark) {
      applyRollover()
      persist()
      render()
    }
    refreshWeather()
  }, 30000)
}

function edgeAt(event) {
  const margin = 8
  const left = event.clientX <= margin
  const right = event.clientX >= window.innerWidth - margin
  const top = event.clientY <= margin
  const bottom = event.clientY >= window.innerHeight - margin
  const horizontal = left ? 'w' : right ? 'e' : ''
  const vertical = top ? 'n' : bottom ? 's' : ''
  return horizontal + vertical
}

const edgeCursor = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  ne: 'nesw-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
  sw: 'nesw-resize',
}

window.addEventListener('mousemove', (event) => {
  if (event.buttons) return
  document.body.style.cursor = edgeCursor[edgeAt(event)] || ''
})

window.addEventListener('mousedown', async (event) => {
  const edge = edgeAt(event)
  if (!edge || event.button !== 0) return
  event.preventDefault()
  const start = await window.desk.bounds()
  if (!start) return
  const origin = { x: event.screenX, y: event.screenY }
  const move = (ev) => {
    const dx = ev.screenX - origin.x
    const dy = ev.screenY - origin.y
    const next = { ...start }
    if (edge.includes('e')) next.width = Math.max(280, start.width + dx)
    if (edge.includes('s')) next.height = Math.max(400, start.height + dy)
    if (edge.includes('w')) {
      next.width = Math.max(280, start.width - dx)
      next.x = start.x + start.width - next.width
    }
    if (edge.includes('n')) {
      next.height = Math.max(400, start.height - dy)
      next.y = start.y + start.height - next.height
    }
    window.desk.setBounds(next)
  }
  const up = () => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)
})

boot()
