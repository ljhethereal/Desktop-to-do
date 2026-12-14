const assert = require('assert')
const L = require('./logic.js')

const today = '2026-11-20'
const sample = `尽快：
大创中期答辩 12.2

Java博客项目 11.30
线上自习室代码学习 12.30
线上自习室推广 12.30

计网第六章作业 11.24
慕课漫画课程 11.26
`

const parsed = L.parseImport(sample, today)
assert.strictEqual(parsed.skipped, 1)
assert.deepStrictEqual(
  parsed.rows.map((row) => [row.status, row.date, row.text]),
  [
    ['ok', '2026-12-02', '大创中期答辩'],
    ['ok', '2026-11-30', 'Java博客项目'],
    ['ok', '2026-12-30', '线上自习室代码学习'],
    ['ok', '2026-12-30', '线上自习室推广'],
    ['ok', '2026-11-24', '计网第六章作业'],
    ['ok', '2026-11-26', '慕课漫画课程'],
  ]
)

assert.strictEqual(L.parseLine('买 11 号电池', today).status, 'unassigned')
assert.strictEqual(L.parseLine('3号线', today).status, 'unassigned')
assert.strictEqual(L.parseLine('每周一健身', today).status, 'ambiguous')
assert.strictEqual(L.parseLine('出差 11/20-11/22', today).status, 'ambiguous')
assert.strictEqual(L.parseLine('昨天还书', today).status, 'past')
assert.strictEqual(L.parseLine('昨天还书', today).date, '2026-11-19')

const meet = L.parseLine('开会 下周三 14:00', today)
assert.strictEqual(meet.status, 'ok')
assert.strictEqual(meet.date, '2026-11-25')
assert.strictEqual(meet.time, '14:00')
assert.strictEqual(meet.text, '开会')

const night = L.parseLine('复习 明天 晚上8点半', today)
assert.strictEqual(night.date, '2026-11-21')
assert.strictEqual(night.time, '20:30')
assert.strictEqual(night.text, '复习')

const vague = L.parseLine('集合 明天 3点', today)
assert.strictEqual(vague.date, '2026-11-21')
assert.strictEqual(vague.timeNote, '时间未识别')
assert.ok(vague.text.includes('3点'))

assert.strictEqual(L.parseLine('[x] 交表 11月25日', today).done, true)
assert.strictEqual(L.parseLine('明天', today).status, 'empty')

const dates = L.heatmapDates(today)
assert.strictEqual(dates.length, 30)
assert.strictEqual(dates[0], '2026-10-21')
assert.strictEqual(dates[dates.length - 1], '2026-11-19')
assert.strictEqual(L.cutoff(today), '2026-10-21')

const fresh = [
  { id: 'a', kind: 'day', text: '交作业', date: '2026-11-19', done: false, copyId: null },
  { id: 'b', kind: 'day', text: '回邮件', date: '2026-11-19', done: true, copyId: null },
  { id: 'c', kind: 'day', text: '旧事', date: '2026-10-01', done: false, copyId: null },
  { id: 'd', kind: 'long', text: '论文', date: null, done: false },
]
const rolled = L.rollover(fresh, today)
const nineteenth = rolled.filter((item) => item.date === '2026-11-19')
assert.strictEqual(nineteenth.length, 2)
assert.ok(nineteenth.every((item) => item.frozen))
assert.strictEqual(nineteenth.find((item) => item.id === 'a').undoneMark, true)
assert.strictEqual(rolled.some((item) => item.date === '2026-10-01'), false)
assert.strictEqual(rolled.filter((item) => item.kind === 'copy').length, 0)
assert.ok(rolled.some((item) => item.kind === 'long' && item.text === '论文'))
const again = L.rollover(rolled, today)
assert.strictEqual(again.filter((item) => item.kind === 'copy').length, 0)
assert.strictEqual(L.dueLabel('2026-11-21', today), '明天')
assert.strictEqual(L.dueLabel('2026-11-22', today), '后天')
assert.strictEqual(L.dueLabel('2026-11-23', today), '大后天')
assert.strictEqual(L.dueLabel('2026-11-24', today), '4 天后')
assert.strictEqual(L.dueLabel('2026-11-20', today), '')

const exported = L.exportText([
  { kind: 'day', text: '计网第六章作业', date: '2026-11-24', done: false, order: 2 },
  { kind: 'day', text: '开会', date: '2026-11-25', time: '14:00', done: false, order: 3 },
  { kind: 'day', text: '交表', date: '2026-11-25', done: true, order: 4 },
  { kind: 'copy', text: '交作业', sourceDate: '2026-11-19', done: false, order: 5 },
  { kind: 'long', text: '论文', done: false, order: 6 },
])
assert.ok(exported.startsWith('计网第六章作业 11.24'))
assert.ok(exported.includes('开会 11.25 14:00'))
assert.ok(exported.includes('[x] 交表 11.25'))
assert.ok(exported.includes('长久：'))
assert.ok(!exported.includes('11月19日'))
const back = L.parseImport(exported, today)
assert.strictEqual(back.rows.find((row) => row.text === '计网第六章作业').date, '2026-11-24')
assert.strictEqual(back.rows.find((row) => row.text === '开会').time, '14:00')
assert.strictEqual(back.rows.find((row) => row.text === '交表').done, true)
assert.strictEqual(back.rows.find((row) => row.text === '论文').status, 'unassigned')

assert.strictEqual(L.weatherVisual(undefined), null)
assert.strictEqual(L.weatherVisual(0).text, '晴')

assert.strictEqual(L.heatmapLevel(rolled, '2026-11-19'), 'half')
assert.strictEqual(L.heatmapLevel([{ kind: 'day', date: '2026-11-18', done: true }], '2026-11-18'), 'full')
assert.strictEqual(L.heatmapLevel([], '2026-11-18'), 'empty')

console.log('logic ok')
