// 端末に保存済みの通常予定から、Google の入力画面またはカレンダーファイルを作る。
// 認証や通信は行わない。データの出力先を押したときだけ呼び出す。
import { googleBody, zone } from './google-events.js'
import { links } from './google-state.js'
const compact = (value) => value.replace(/[-:]/g, '')
const utc = (value) => compact(new Date(value).toISOString().slice(0, 19)) + 'Z'
const time = (x) => (x.date ? compact(x.date) : utc(x.dateTime))

export function exportable(state) {
  if (state.google?.key) return []
  const assigned = new Set(links(state).map((l) => l.local))
  return state.events.filter((e) => !assigned.has(e.id))
}

// Google の入力用リンクでは EXDATE や複数規則の再現が保証されない。
// 例外のある予定は指定した回だけを渡し、除外日を誤って追加しない。
export function draftScope(e) {
  if (e.repeat === 'none') return 'single'
  return e.skip.length || e.rules?.length ? 'instance' : 'series'
}
export function googleDraft(e, original = e.date) {
  const single = draftScope(e) === 'instance'
  const event = googleBody(single ? { ...e, date: original, repeat: 'none', rules: [] } : e)
  const url = new URL('https://calendar.google.com/calendar/render')
  const query = url.searchParams
  query.set('action', 'TEMPLATE')
  query.set('text', event.summary || '（タイトルなし）')
  query.set('dates', time(event.start) + '/' + time(event.end))
  query.set('ctz', zone)
  if (event.location) query.set('location', event.location)
  if (event.recurrence.length) query.set('recur', event.recurrence[0])
  return url.href
}

const escapeText = (text) =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|[\r\n]/g, '\\n')
    .replace(/[,;]/g, '\\$&')
    .replace(/[\x00-\x08\x0B-\x1F\x7F]/g, '')
// RFC 5545。日本語や絵文字を途中で分割せず、継続行の空白も含めて 75 バイト以内にする。
const encoder = new TextEncoder()
function fold(line) {
  let size = 0,
    result = ''
  for (const c of line) {
    const len = encoder.encode(c).length
    if (size + len > 75) {
      result += '\r\n '
      size = 1
    }
    result += c
    size += len
  }
  return result
}
export function calendarFile(state, now = Date.now()) {
  const events = exportable(state)
  if (!events.length) throw Error('書き出せる通常の予定がありません。')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//My Life//Calendar//JA',
    'CALSCALE:GREGORIAN',
    'X-WR-TIMEZONE:' + zone,
  ]
  if (events.some((e) => !e.all)) {
    lines.push(
      'BEGIN:VTIMEZONE',
      'TZID:' + zone,
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0900',
      'TZOFFSETTO:+0900',
      'TZNAME:JST',
      'END:STANDARD',
      'END:VTIMEZONE',
    )
  }
  for (const e of events) {
    const event = googleBody(e)
    const dateLine = (x) =>
      x.date ? ';VALUE=DATE:' + time(x) : ';TZID=' + zone + ':' + compact(x.dateTime.slice(0, 19))
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + e.id + '@my-life.local',
      'DTSTAMP:' + utc(now),
      'SUMMARY:' + escapeText(event.summary || '（タイトルなし）'),
      'DTSTART' + dateLine(event.start),
      'DTEND' + dateLine(event.end),
    )
    if (event.location) lines.push('LOCATION:' + escapeText(event.location))
    const rules = new Set(event.recurrence)
    for (const date of e.skip) {
      rules.add(
        e.all
          ? 'EXDATE;VALUE=DATE:' + compact(date)
          : 'EXDATE;TZID=' + zone + ':' + compact(date + 'T' + e.start) + '00',
      )
    }
    for (const rule of rules) {
      if (!/^(?:RRULE|EXDATE|RDATE|EXRULE)[:;]/.test(rule) || /[\r\n]/.test(rule))
        throw Error('繰り返し設定を確認してください。')
      lines.push(rule)
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
