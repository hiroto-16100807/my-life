export const week = '日月火水木金土'
export const jst = (ts = Date.now()) => new Date(ts + 9 * 3600000).toISOString().slice(0, 16)
export const today = () => jst().slice(0, 10)
export const time = () => jst().slice(11)
export const stamp = (ts) => jst(ts).replace('T', ' ').replaceAll('-', '/')
export const iso = (d) => d.toISOString().slice(0, 10)
export const add = (date, n) => iso(new Date(Date.parse(date) + 86400000 * n))
export const day = (date) => new Date(date).getUTCDay()
export const month = (date, n = 0) => {
  const d = new Date(date.slice(0, 7) + '-01')
  d.setUTCMonth(d.getUTCMonth() + n)
  return iso(d)
}
export const md = (date) => Number(date.slice(5, 7)) + '月' + Number(date.slice(8, 10)) + '日'
export const label = (date) => md(date) + '（' + week[day(date)] + '）'
export const money = (n) => '¥' + n.toLocaleString('ja-JP')
export const byDate = (a, b) => b.date.localeCompare(a.date) || b.created - a.created
export const dateOK = (s) =>
  typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && isFinite(Date.parse(s)) && iso(new Date(s)) === s
export const timeOK = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
