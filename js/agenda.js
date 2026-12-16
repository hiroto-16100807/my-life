import { day, jst } from './dates.js'

export function routineDay(x, d) {
  if (x.deleted || x.date > d) return false
  const w = day(d)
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

// 期限日を残したまま、未完了の期限超過・期限なしの項目は今日にも表示する。
export function agendaFor({ tasks, routines }, d, now) {
  const rows = []
  for (const x of tasks) {
    const carry = d === now && (!x.date || x.date < now) && (!x.completed || jst(x.completed).startsWith(d))
    if (x.date !== d && !carry) continue
    const late = !!x.date && x.date < now && !x.completed
    rows.push({ x, type: 'task', done: !!x.completed, late })
  }
  for (const x of routines) {
    if (routineDay(x, d)) rows.push({ x, type: 'routine', done: x.done.includes(d) })
  }
  return rows.sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      Number(!!b.late) - Number(!!a.late) ||
      (a.x.time || '24:00').localeCompare(b.x.time || '24:00'),
  )
}
