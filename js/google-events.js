// Google Calendar の通常の予定だけを変換する。ほかの機能のデータは受け取らない。
import { add, jst, dateOK } from './dates.js'
import { rrulestr } from './rrule.js'
export const zone = 'Asia/Tokyo'
const days = 86400000
const compact = (s) => s.replace(/[-:]/g, '')
const shortDate = (s) => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8)
const freq = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY' }
function checked(ok) {
  if (!ok) throw Error('Google の予定の日時や繰り返しを読み取れません。前の記録を保持しました。')
}
export function when(x) {
  if (dateOK(x?.date)) return x.date
  checked(typeof x?.dateTime === 'string')
  const s = x.dateTime
  const ms = Date.parse(/[Zz]|[+-]\d\d:\d\d$/.test(s) ? s : s + '+09:00')
  checked(Number.isFinite(ms))
  return jst(ms)
}
function stamp(d, t) {
  return d + 'T' + t + ':00+09:00'
}
function endAt(e) {
  const endDate = add(e.date, e.span || 0)
  if (e.all) return { date: add(endDate, 1) }
  // 終了時刻を省略した通常予定は Google 上で 1 時間の枠を確保する。
  const value = e.end ? endDate + 'T' + e.end : jst(Date.parse(stamp(e.date, e.start)) + 3600000)
  return { dateTime: value + ':00+09:00', timeZone: zone }
}
function recurrence(e, exdates = []) {
  if (e.repeat === 'none') return []
  if (e.rules?.length) return [...e.rules]
  const until = e.until ? ';UNTIL=' + compact(e.until) + (e.all ? '' : 'T145959Z') : ''
  const lines = ['RRULE:FREQ=' + freq[e.repeat] + until]
  for (const d of exdates)
    lines.push(
      e.all
        ? 'EXDATE;VALUE=DATE:' + compact(d)
        : 'EXDATE;TZID=Asia/Tokyo:' + compact(d + 'T' + e.start) + '00',
    )
  return lines
}
export function googleBody(e, link = {}) {
  const body = {
    summary: e.title,
    description: e.memo || '',
    location: e.location || '',
    start: e.all ? { date: e.date } : { dateTime: stamp(e.date, e.start), timeZone: zone },
    end: endAt(e),
  }
  if (!link.parent) body.recurrence = recurrence(e, link.exdates)
  return body
}
// 表示専用のジャンル・色・ローカルの例外日付は差分に含めない。
export function fingerprint(e) {
  if (!e) return null
  return JSON.stringify([
    e.title,
    e.memo || '',
    e.location || '',
    e.date,
    e.start,
    when(endAt(e)),
    e.all,
    e.repeat,
    e.until || '',
    e.rules || [],
  ])
}
export function fromGoogle(x) {
  checked(x?.id && x.etag && (!x.eventType || x.eventType === 'default'))
  const start = when(x.start),
    end = when(x.end),
    all = !!x.start.date
  checked(all === !!x.end.date && start < end)
  const date = start.slice(0, 10)
  const span = (Date.parse(end.slice(0, 10)) - Date.parse(date)) / days - (all ? 1 : 0)
  const lines = x.recurrence || []
  checked(Array.isArray(lines) && lines.every((r) => typeof r === 'string'))
  const rule = lines.find((r) => r.startsWith('RRULE:')) || ''
  const parts = Object.fromEntries(
    rule
      .slice(6)
      .split(';')
      .map((p) => p.split('=')),
  )
  const repeat = lines.length ? Object.keys(freq).find((k) => freq[k] === parts.FREQ) || 'custom' : 'none'
  const u = parts.UNTIL
  let until = ''
  if (u) {
    until = shortDate(u)
    if (u.endsWith('Z'))
      until = jst(
        Date.parse(until + 'T' + u.slice(9, 11) + ':' + u.slice(11, 13) + ':' + u.slice(13, 15) + 'Z'),
      ).slice(0, 10)
    checked(dateOK(until) && until >= date)
  }
  // Google が付けた曜日指定、回数、除外日などは編集時にそのまま返す。
  const simple =
    lines.length === 1 &&
    repeat !== 'custom' &&
    Object.keys(parts).every((k) => ['FREQ', 'UNTIL'].includes(k)) &&
    (!u || (all && u.length === 8) || u.endsWith('T145959Z'))
  const e = {
    title: x.summary || '',
    memo: x.description || '',
    location: x.location || '',
    date,
    start: all ? '' : start.slice(11),
    end: all ? '' : end.slice(11),
    all,
    span,
    repeat,
    until,
    rules: simple ? [] : lines,
  }
  checked([e.title, e.memo, e.location].every((v) => typeof v === 'string'))
  if (e.rules.length) compile(e)
  return e
}
// 曜日と時刻を日本時間の壁時計として展開する。UTC の UNTIL / EXDATE は先に変換。
function wall(s) {
  if (!/^\d{8}T\d{6}Z$/.test(s)) return s
  const utc = Date.parse(
    shortDate(s) + 'T' + s.slice(9, 11) + ':' + s.slice(11, 13) + ':' + s.slice(13, 15) + 'Z',
  )
  return compact(new Date(utc + 9 * 3600000).toISOString().slice(0, 19)) + 'Z'
}
function compile(e) {
  const values = ['DTSTART:' + compact(e.date + 'T' + (e.start || '00:00')) + '00Z']
  for (const r of e.rules) {
    checked(/^(RRULE|EXRULE|EXDATE|RDATE)[:;]/.test(r) && !/[\r\n]/.test(r))
    if (/^RDATE|^EXDATE/.test(r)) {
      const [kind, list] = r.split(':')
      values.push(kind.split(';')[0] + ':' + list.split(',').map(wall).join(','))
    } else {
      checked(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;|$)/.test(r) && !/INTERVAL=0(?:;|$)/.test(r))
      values.push(r.replace(/UNTIL=(\d{8}T\d{6}Z)/, (_, v) => 'UNTIL=' + wall(v)))
    }
  }
  try {
    return rrulestr(values.join('\n'), { forceset: true })
  } catch {
    checked(false)
  }
}
const cache = new Map()
export function complexDay(e, d) {
  const year = d.slice(0, 4),
    key = JSON.stringify([e.date, e.start, e.rules, year])
  let dates = cache.get(key)
  if (!dates) {
    const set = compile(e)
    dates = new Set(
      set
        .between(new Date(year + '-01-01T00:00:00Z'), new Date(year + '-12-31T23:59:59Z'), true)
        .map((x) => x.toISOString().slice(0, 10)),
    )
    if (cache.size >= 256) cache.delete(cache.keys().next().value)
    cache.set(key, dates)
  }
  return dates.has(d)
}
export function validExtra(e) {
  if (e.location !== undefined && typeof e.location !== 'string') return false
  if (
    e.span !== undefined &&
    (!Number.isInteger(e.span) || e.span < 0 || e.span > 3652058 || !dateOK(add(e.date, e.span)))
  )
    return false
  if (e.rules !== undefined && !Array.isArray(e.rules)) return false
  if (e.repeat === 'custom' && !e.rules?.length) return false
  if (e.rules?.length) compile(e)
  return true
}
export function cutRules(e, until) {
  const stop = compact(until) + (e.all ? '' : 'T145959Z')
  return (e.rules || []).flatMap((r) => {
    if (/^(RDATE|EXDATE)[:;]/.test(r)) return selectDates(r, (d) => d <= until)
    return r.startsWith('RRULE:') ? r.replace(/;(?:COUNT|UNTIL)=[^;]+/g, '') + ';UNTIL=' + stop : r
  })
}
function selectDates(line, accept) {
  const [kind, list] = line.split(':')
  const dates = list.split(',').filter((d) => accept(shortDate(wall(d))))
  return dates.length ? [kind + ':' + dates.join(',')] : []
}
// 「この日以降」で分割した場合、元の COUNT から既に経過した回数を除く。
export function futureRules(e, date) {
  return (e.rules || []).flatMap((r) => {
    if (/^(RDATE|EXDATE)[:;]/.test(r)) return selectDates(r, (d) => d >= date)
    const count = /;COUNT=(\d+)/.exec(r)
    if (!r.startsWith('RRULE:') || !count) return r
    const before = compile({ ...e, rules: [r] }).between(
      new Date(e.date + 'T00:00:00Z'),
      new Date(Date.parse(date) - 1),
      true,
    ).length
    const remaining = Number(count[1]) - before
    return remaining > 0 ? r.replace(count[0], ';COUNT=' + remaining) : []
  })
}
