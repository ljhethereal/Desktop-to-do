;(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  root.TodoLogic = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict'

  const WEEK = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 }
  const WEEK_LABEL = ['日', '一', '二', '三', '四', '五', '六']

  function pad(n) {
    return String(n).padStart(2, '0')
  }

  function parseISODate(iso) {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(y, m - 1, d)
  }

  function formatISODate(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
  }

  function todayISO(now) {
    return formatISODate(now || new Date())
  }

  function addDays(iso, days) {
    const date = parseISODate(iso)
    date.setDate(date.getDate() + days)
    return formatISODate(date)
  }

  function addMonths(iso, months) {
    const date = parseISODate(iso)
    date.setMonth(date.getMonth() + months)
    return formatISODate(date)
  }

  function cutoff(today) {
    return addDays(today, -30)
  }

  function isRealDate(year, month, day) {
    const date = new Date(year, month - 1, day)
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  }

  function ymd(year, month, day) {
    return year + '-' + pad(month) + '-' + pad(day)
  }

  function weekdayIndex(iso) {
    return parseISODate(iso).getDay()
  }

  function weekdayLabel(iso) {
    return '周' + WEEK_LABEL[weekdayIndex(iso)]
  }

  function monthDayLabel(iso) {
    const date = parseISODate(iso)
    return date.getMonth() + 1 + '月' + date.getDate() + '日'
  }

  function shortMD(iso) {
    const date = parseISODate(iso)
    return date.getMonth() + 1 + '/' + date.getDate()
  }

  function relativeLabel(iso, today) {
    if (iso === today) return '今天'
    if (iso === addDays(today, -1)) return '昨天'
    if (iso === addDays(today, 1)) return '明天'
    return ''
  }

  function daysUntil(iso, today) {
    const ms = parseISODate(iso) - parseISODate(today)
    return Math.round(ms / 86400000)
  }

  function dueLabel(iso, today) {
    if (!iso || iso <= today) return ''
    const days = daysUntil(iso, today)
    if (days === 1) return '明天'
    if (days === 2) return '后天'
    if (days === 3) return '大后天'
    return days + ' 天后'
  }

  function exportText(items) {
    const oneLine = (text) => String(text || '').replace(/\s+/g, ' ').trim()
    const days = (items || [])
      .filter((item) => item && item.kind === 'day' && item.date && oneLine(item.text))
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')) || (a.order || 0) - (b.order || 0))
    const longs = (items || [])
      .filter((item) => item && (item.kind === 'long' || item.kind === 'copy') && oneLine(item.text))
      .slice()
      .sort((a, b) => (a.order || 0) - (b.order || 0))
    const lineOf = (item, suffix) => `${item.done ? '[x] ' : ''}${oneLine(item.text)}${suffix}`
    const lines = days.map((item) => {
      const date = parseISODate(item.date)
      const md = (date.getMonth() + 1) + '.' + date.getDate()
      const time = item.time ? ' ' + item.time : ''
      return lineOf(item, ' ' + md + time)
    })
    if (longs.length) {
      if (lines.length) lines.push('')
      lines.push('长久：')
      longs.forEach((item) => lines.push(lineOf(item, '')))
    }
    return lines.join('\n')
  }

  function startOfWeekMonday(iso) {
    const day = weekdayIndex(iso)
    const delta = day === 0 ? -6 : 1 - day
    return addDays(iso, delta)
  }

  function weekDates(iso) {
    const start = startOfWeekMonday(iso)
    return Array.from({ length: 7 }, (_v, i) => addDays(start, i))
  }

  function heatmapDates(today) {
    const start = addDays(today, -30)
    const end = addDays(today, -1)
    const dates = []
    for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) dates.push(cursor)
    return dates
  }

  function heatmapGrid(today) {
    const dates = heatmapDates(today)
    const set = new Set(dates)
    const start = startOfWeekMonday(dates[0])
    const end = addDays(startOfWeekMonday(dates[dates.length - 1]), 6)
    const cells = []
    for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
      cells.push({ date: cursor, inRange: set.has(cursor) })
    }
    return cells
  }

  function resolveMonthDay(month, day, today) {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null
    const year = parseISODate(today).getFullYear()
    if (!isRealDate(year, month, day)) return null
    let iso = ymd(year, month, day)
    if (iso < addMonths(today, -6)) {
      if (!isRealDate(year + 1, month, day)) return null
      iso = ymd(year + 1, month, day)
    }
    return iso
  }

  function weekDate(prefix, character, today) {
    const target = WEEK[character]
    const todayWeekday = weekdayIndex(today)
    const mondayDelta = todayWeekday === 0 ? -6 : 1 - todayWeekday
    const fromMonday = target === 0 ? 6 : target - 1
    let delta = mondayDelta + fromMonday
    if (prefix === '下周') delta += 7
    if (prefix === '下下周') delta += 14
    return addDays(today, delta)
  }

  const DATE_AT = [
    { type: 'ymd', re: /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/ },
    { type: 'cn', re: /^(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/ },
    { type: 'rel', re: /^(大后天|后天|明天|今天|昨天)/ },
    { type: 'week', re: /^(下下周|下周|本周|这周|星期|周)([一二三四五六日天])/ },
    { type: 'sep', re: /^(\d{1,2})[/-](\d{1,2})(?!\d)/ },
    { type: 'dot', re: /^(\d{1,2})\.(\d{1,2})(?!\d)/ },
  ]

  function matchDateAt(slice) {
    for (const pattern of DATE_AT) {
      const match = slice.match(pattern.re)
      if (match) return { type: pattern.type, raw: match[0], groups: match.slice(1) }
    }
    return null
  }

  function locateDates(text) {
    const found = []
    let index = 0
    while (index < text.length) {
      const match = matchDateAt(text.slice(index))
      if (match) {
        found.push({ index, raw: match.raw, type: match.type, groups: match.groups })
        index += match.raw.length
      } else {
        index += 1
      }
    }
    return found
  }

  function interpretDate(found, today) {
    if (found.type === 'ymd') {
      const year = Number(found.groups[0])
      const month = Number(found.groups[1])
      const day = Number(found.groups[2])
      return isRealDate(year, month, day) ? ymd(year, month, day) : null
    }
    if (found.type === 'cn' || found.type === 'sep' || found.type === 'dot') {
      return resolveMonthDay(Number(found.groups[0]), Number(found.groups[1]), today)
    }
    if (found.type === 'rel') {
      const shift = { 今天: 0, 明天: 1, 后天: 2, 大后天: 3, 昨天: -1 }[found.raw]
      return addDays(today, shift)
    }
    if (found.type === 'week') return weekDate(found.groups[0], found.groups[1], today)
    return null
  }

  function formatTime(hour, minute) {
    return pad(hour) + ':' + pad(minute)
  }

  function matchTime(text, atEnd) {
    const hm = atEnd
      ? text.match(/(?:^|\s)(\d{1,2})[:：](\d{2})\s*$/)
      : text.match(/^(\d{1,2})[:：](\d{2})(?:\s+|$)/)
    if (hm) {
      const hour = Number(hm[1])
      const minute = Number(hm[2])
      if (hour > 23 || minute > 59) return null
      return { time: formatTime(hour, minute), raw: hm[0] }
    }
    const cn = atEnd
      ? text.match(/(?:^|\s)(凌晨|早上|上午|中午|下午|晚上)\s*(\d{1,2})\s*点\s*(半|\d{1,2})?\s*$/)
      : text.match(/^(凌晨|早上|上午|中午|下午|晚上)\s*(\d{1,2})\s*点\s*(半|\d{1,2})?(?:\s+|$)/)
    if (cn) {
      let hour = Number(cn[2])
      const part = cn[1]
      const extra = cn[3]
      if ((part === '下午' || part === '晚上') && hour < 12) hour += 12
      if ((part === '上午' || part === '早上' || part === '凌晨') && hour === 12) hour = 0
      if (part === '中午' && hour < 11) hour += 12
      const minute = extra === '半' ? 30 : extra ? Number(extra) : 0
      if (hour > 23 || minute > 59) return null
      return { time: formatTime(hour, minute), raw: cn[0] }
    }
    const noon = atEnd ? text.match(/(?:^|\s)中午\s*$/) : text.match(/^中午(?:\s+|$)/)
    if (noon) return { time: '12:00', raw: noon[0] }
    return null
  }

  function matchUnclearTime(text) {
    return /(?:^|\s)(?<!凌晨|早上|上午|中午|下午|晚上)(\d{1,2})\s*点(?:\s*半|\s*\d{1,2})?\s*$/.test(text)
  }

  function stripToken(text, raw, atEnd) {
    if (atEnd) {
      const index = text.lastIndexOf(raw.trim())
      if (index < 0) return text.trim()
      return (text.slice(0, index) + text.slice(index + raw.trim().length)).replace(/\s+/g, ' ').trim()
    }
    return text.slice(raw.length).replace(/\s+/g, ' ').trim()
  }

  function peelTime(text) {
    const end = matchTime(text, true)
    if (end) return { time: end.time, rest: stripToken(text, end.raw, true), note: null }
    const start = matchTime(text, false)
    if (start) return { time: start.time, rest: stripToken(text, start.raw, false), note: null }
    if (matchUnclearTime(text)) return { time: null, rest: text, note: '时间未识别' }
    return { time: null, rest: text, note: null }
  }

  function hasRange(text) {
    return /\d{1,2}\s*月\s*\d{1,2}\s*[日号]?\s*[-~～到至]\s*\d{1,2}/.test(text) ||
      /\d{1,2}[./-]\d{1,2}\s*[-~～到至]\s*\d{1,2}[./-]\d{1,2}/.test(text)
  }

  function isHeader(text) {
    return /^[^\d]{1,16}[：:]\s*$/.test(text)
  }

  function parseLine(rawLine, today) {
    const raw = String(rawLine || '').trim()
    if (!raw) return { status: 'blank', raw }
    if (isHeader(raw)) return { status: 'skip', raw }

    let done = false
    let text = raw
    const box = text.match(/^\[(x|X| )\]\s*/)
    if (box) {
      done = box[1].toLowerCase() === 'x'
      text = text.slice(box[0].length).trim()
    } else {
      text = text.replace(/^(?:[-*•]|[0-9]+[.、])\s+/, '').trim()
    }

    if (/每\s*(周|星期)/.test(text) || hasRange(text)) {
      return { status: 'ambiguous', raw, text, done, reason: '歧义' }
    }

    const located = locateDates(text)
      .map((found) => ({ ...found, iso: interpretDate(found, today) }))
      .filter((found) => found.iso)
    if (located.length > 1) return { status: 'ambiguous', raw, text, done, reason: '歧义' }

    let date = null
    let rest = text
    if (located.length === 1) {
      const found = located[0]
      date = found.iso
      rest = (text.slice(0, found.index) + ' ' + text.slice(found.index + found.raw.length)).replace(/\s+/g, ' ').trim()
    }

    const timeHit = peelTime(rest)
    rest = timeHit.rest.trim()
    if (!rest) return { status: 'empty', raw, date, time: timeHit.time, timeNote: timeHit.note, done }
    if (!date) {
      return { status: 'unassigned', raw, text: rest, time: timeHit.time, timeNote: timeHit.note, done }
    }
    if (date < today) {
      return { status: 'past', raw, text: rest, date, time: timeHit.time, timeNote: timeHit.note, done }
    }
    return { status: 'ok', raw, text: rest, date, time: timeHit.time, timeNote: timeHit.note, done }
  }

  function parseImport(text, today) {
    const lines = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n')
    const rows = []
    let skipped = 0
    let seen = 0
    let truncated = false
    for (const line of lines) {
      if (!line.trim()) continue
      seen += 1
      if (seen > 300) {
        truncated = true
        break
      }
      const row = parseLine(line, today)
      if (row.status === 'skip') skipped += 1
      else if (row.status !== 'blank') rows.push(row)
    }
    return { rows, skipped, truncated }
  }

  function uid() {
    if (globalThis.crypto && globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID()
    return 'id-' + Math.random().toString(16).slice(2) + Date.now().toString(16)
  }

  function rollover(items, today) {
    const limit = cutoff(today)
    const next = items.map((item) => ({ ...item }))
    for (const item of next) {
      if (item.kind !== 'day' || !item.date || item.date >= today || item.date < limit || item.frozen) continue
      item.frozen = true
      item.undoneMark = !item.done
    }
    return next.filter((item) => !(item.kind === 'day' && item.date && item.date < limit))
  }

  function heatmapLevel(items, iso) {
    const day = items.filter((item) => item.kind === 'day' && item.date === iso)
    if (!day.length) return 'empty'
    if (day.every((item) => item.done)) return 'full'
    return 'half'
  }

  function weatherVisual(code) {
    if (typeof code !== 'number' || !Number.isFinite(code)) return null
    if (code === 0) return { text: '晴', icon: 'sun' }
    if (code <= 2) return { text: '多云', icon: 'cloud' }
    if (code === 3) return { text: '阴', icon: 'overcast' }
    if (code <= 48) return { text: '雾', icon: 'fog' }
    if (code <= 57) return { text: '小雨', icon: 'rain' }
    if (code <= 67) return { text: '雨', icon: 'rain' }
    if (code <= 77) return { text: '雪', icon: 'snow' }
    if (code <= 82) return { text: '阵雨', icon: 'rain' }
    if (code <= 86) return { text: '阵雪', icon: 'snow' }
    return { text: '雷雨', icon: 'storm' }
  }

  return {
    todayISO,
    addDays,
    cutoff,
    weekdayLabel,
    weekdayIndex,
    monthDayLabel,
    shortMD,
    relativeLabel,
    dueLabel,
    exportText,
    weekDates,
    heatmapDates,
    heatmapGrid,
    parseLine,
    parseImport,
    rollover,
    heatmapLevel,
    weatherVisual,
    uid,
    WEEK_LABEL,
  }
})
