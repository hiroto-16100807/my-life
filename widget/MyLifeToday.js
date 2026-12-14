// My Life for Scriptable • スクリプト名を MyLife にして保存してください。
// Web アプリで「リストを反映」を押したときだけ受け取ります。ネットワーク通信は行いません。
// ウィジェットの Parameter を app にしたときだけ、確認済みのショートカットを呼ぶ。
// 起動用 URL は固定し、受信したデータやタスク名を渡さない。
const tapTarget =
  String(args.widgetParameter || '')
    .trim()
    .toLowerCase() === 'app'
    ? 'shortcuts://run-shortcut?name=MyLifeOpen'
    : 'scriptable:///run/MyLife?view=today'
const files = FileManager.local()
const store = files.joinPath(files.libraryDirectory(), 'my-life-widget-v1.json')
const params = args.queryParameters || {}
const widget = new ListWidget()
const dark = new Color('#303037'),
  light = new Color('#eeeef1')
const foreground = Color.dynamic(dark, light)
const muted = Color.dynamic(new Color('#62626d'), new Color('#c4c4cd'))
const large = config.widgetFamily === 'large'
const small = config.widgetFamily === 'small'
const now = new Date()
const day = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10)
const wd = new Date(day + 'T00:00:00Z').getUTCDay()
const dateText =
  Number(day.slice(5, 7)) + '月' + Number(day.slice(-2)) + '日（' + '日月火水木金土'[wd] + '）'
function valid(snapshot) {
  return (
    snapshot &&
    snapshot.v === 1 &&
    typeof snapshot.stamp === 'string' &&
    Array.isArray(snapshot.tasks) &&
    Array.isArray(snapshot.routines) &&
    snapshot.tasks
      .concat(snapshot.routines)
      .every(
        (x) => typeof x.title === 'string' && typeof x.date === 'string' && typeof x.time === 'string',
      ) &&
    snapshot.routines.every((x) => Array.isArray(x.days) && typeof x.kind === 'string')
  )
}
let snapshot = null
if (!config.runsInWidget && params.reset === '1') {
  if (files.fileExists(store)) files.remove(store)
} else if (!config.runsInWidget && (params.ml || params.clip === '1')) {
  const json = params.ml || Pasteboard.pasteString()
  const input = JSON.parse(json)
  if (!valid(input)) throw Error('データを確認できません。もう一度 My Life から反映してください。')
  files.writeString(store, json)
}
if (files.fileExists(store)) {
  const saved = JSON.parse(files.readString(store))
  if (valid(saved)) snapshot = saved
}
function scheduled(r) {
  if (r.date > day) return false
  switch (r.kind) {
    case 'daily':
      return true
    case 'weekly':
      return r.days.indexOf(wd) >= 0
    case 'monthly':
      return r.nth === Number(day.slice(-2))
    case 'weekday':
      return wd >= 1 && wd <= 5
    case 'weekend':
      return wd === 0 || wd === 6
    default:
      return false
  }
}
function write(parent, s, size, bold = false, sub = false) {
  const t = parent.addText(s)
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size)
  t.textColor = sub ? muted : foreground
  t.lineLimit = 1
  t.minimumScaleFactor = 0.8
  return t
}
function line(parent, x) {
  const row = parent.addStack()
  row.centerAlignContent()
  const prefix = x.done === day ? '✓ ' : x.kind ? '↻ ' : '○ '
  const late = !x.kind && x.date && x.date < day
  write(row, prefix + x.title, 13, false, x.done === day)
  if (!small && (late || x.time)) {
    row.addSpacer(5)
    write(row, late ? '期限超過' : x.time, 10, false, true)
  }
}
function column(parent, name, items, capacity) {
  const box = parent.addStack()
  box.layoutVertically()
  write(box, name + '  ' + items.length, 12, true, true)
  box.addSpacer(4)
  if (!items.length) write(box, 'なし', 12, false, true)
  else {
    const n = items.length > capacity ? capacity - 1 : capacity
    for (const x of items.slice(0, n)) {
      line(box, x)
      box.addSpacer(3)
    }
    if (items.length > n) write(box, 'ほか ' + (items.length - n) + ' 件', 11, false, true)
  }
  box.addSpacer()
}
const order = (a, b) =>
  Number(a.done === day) - Number(b.done === day) || (a.time || '24:00').localeCompare(b.time || '24:00')
const tasks = snapshot ? snapshot.tasks.filter((x) => !x.date || x.date <= day).sort(order) : []
const routines = snapshot ? snapshot.routines.filter(scheduled).sort(order) : []
const reflected = snapshot ? snapshot.stamp.slice(5).replace('-', '/').replace('T', ' ') + ' 反映' : ''

// ウィジェットと同じ保存済みリストを読み取り専用で表示する。
async function presentToday() {
  const table = new UITable()
  table.showSeparators = true
  function row(title, subtitle = '', header = false) {
    const r = new UITableRow()
    r.isHeader = header
    r.height = subtitle ? 70 : 43
    const c = r.addText(title, subtitle)
    c.titleFont = header ? Font.boldSystemFont(16) : Font.systemFont(16)
    c.subtitleFont = Font.systemFont(13)
    c.subtitleColor = muted
    table.addRow(r)
  }
  row(dateText + '　My Life', reflected || '未反映', true)
  function section(title, items) {
    row(title + '　' + items.length + '件', '', true)
    if (!items.length) row('なし')
    for (const x of items) {
      const done = x.done === day
      const late = !x.kind && x.date && x.date < day
      const deadline = x.time ? x.time + 'まで' : x.kind ? '時刻なし' : x.date ? '当日中' : '期限なし'
      const status = done ? '完了' : late ? '期限超過　' + x.date.replace(/-/g, '/') : ''
      row((done ? '✓ ' : x.kind ? '↻ ' : '○ ') + x.title, [status, deadline].filter(Boolean).join('　'))
    }
  }
  if (snapshot) {
    section('やること', tasks)
    section('ルーティン', routines)
    row('この一覧は閲覧専用です', '編集はホーム画面の My Life アイコンから')
  } else {
    row('ホーム画面の My Life を開いてください', '設定 → リストを反映')
  }
  await table.present()
}

widget.url = tapTarget
widget.backgroundColor = Color.dynamic(light, dark)
widget.setPadding(13, 14, 12, 14)
const head = widget.addStack()
head.centerAlignContent()
write(head, dateText, small ? 13 : 15, true)
if (!small) {
  head.addSpacer()
  write(head, 'My Life', 14, true, true)
}
widget.addSpacer(7)
if (!snapshot) {
  write(widget, 'My Life の設定から', 12)
  write(widget, 'リストを反映してください', 12)
  widget.addSpacer()
} else {
  if (small) {
    write(widget, 'やること  ' + tasks.length, 11, true, true)
    if (tasks.length) line(widget, tasks[0])
    else write(widget, 'なし', 11)
    widget.addSpacer(5)
    write(widget, 'ルーティン  ' + routines.length, 11, true, true)
    if (routines.length) line(widget, routines[0])
    else write(widget, 'なし', 11)
    widget.addSpacer()
  } else {
    const row = widget.addStack()
    row.layoutHorizontally()
    const capacity = large ? 12 : 3
    column(row, 'やること', tasks, capacity)
    row.addSpacer(14)
    column(row, 'ルーティン', routines, capacity)
    widget.addSpacer()
  }
  write(widget, reflected, 10, false, true)
}
widget.refreshAfterDate = new Date(
  Math.min(now.getTime() + 30 * 60000, Date.parse(day + 'T15:00:00Z') + 30000),
)
Script.setWidget(widget)
if (!config.runsInWidget) {
  if (params.view === 'today') await presentToday()
  else await widget.presentMedium()
}
Script.complete()
