import { complexDay } from './google-events.js'
// ホーム、月間カレンダー、Scriptable で共有する日付判定。端末の保存領域には依存しない。
export function routineDay(x, d) {
  if (x.deleted || x.date > d) return false
  const w = new Date(d).getUTCDay()
  switch (x.kind) {
    case 'daily':
      return true
    case 'weekly':
      return x.days.includes(w)
    case 'monthly':
      return +d.slice(-2) === x.nth
    case 'weekday':
      return w > 0 && w < 6
    case 'weekend':
      return w === 0 || w === 6
  }
}

export function occurs(e, d) {
  if (d < e.date || (e.until && d > e.until) || e.skip?.includes(d)) return false
  if (e.rules?.length && typeof complexDay === 'function') return complexDay(e, d)
  return (
    d === e.date ||
    e.repeat === 'daily' ||
    (e.repeat === 'weekly' && new Date(e.date).getUTCDay() === new Date(d).getUTCDay()) ||
    (e.repeat === 'monthly' && d.slice(-2) === e.date.slice(-2))
  )
}
// 予定そのものは複製しない。各リストの現在の状態から日付別の表示を作る。
export function agendaFor(data, d, now) {
  const rows = []
  for (const e of data.events) {
    let original = d
    let found = occurs(e, d)
    if (!found && e.span && d > e.date) {
      if (e.repeat === 'none') {
        original = e.date
        found = (Date.parse(d) - Date.parse(e.date)) / 86400000 <= e.span && occurs(e, e.date)
      } else {
        for (let i = 1; i <= e.span && original > e.date && !found; i++) {
          original = new Date(Date.parse(d) - 86400000 * i).toISOString().slice(0, 10)
          found = occurs(e, original)
        }
      }
      if (
        original !== d &&
        (Date.parse(d) - Date.parse(original)) / 86400000 === e.span &&
        e.end === '00:00'
      )
        found = false
    }
    if (found)
      rows.push({
        type: 'event',
        original,
        x: e,
        time: e.start,
        caption: e.start || '終日',
        color: e.color,
        done: false,
      })
  }
  for (const x of data.tasks) {
    const carry =
      d === now &&
      (!x.date || x.date < now) &&
      (!x.completed || new Date(x.completed + 9 * 3600000).toISOString().startsWith(d))
    if (x.date !== d && !carry) continue
    const late = x.date && x.date < d
    rows.push({
      type: 'task',
      x,
      time: late ? '00:00' : x.time || '24:00',
      caption: late ? '超過' : x.time || (!x.date ? '未定' : '期限'),
      color: late ? 'coral' : 'aqua',
      done: !!x.completed,
    })
  }
  for (const x of data.routines)
    if (routineDay(x, d))
      rows.push({
        type: 'routine',
        x,
        time: x.time || '24:00',
        caption: x.time || '日課',
        color: 'violet',
        done: x.done.includes(d),
      })
  return rows.sort((a, b) => Number(a.done) - Number(b.done) || a.time.localeCompare(b.time))
}
