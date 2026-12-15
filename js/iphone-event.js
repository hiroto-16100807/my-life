// iOS の「ショートカット」用。呼び出し元は保存済みの通常予定の ID と対象日だけを渡す。
import { occurs } from './agenda.js'
import { googleBody } from './google-events.js'
import { owner } from './google-state.js'
import { dateOK } from './dates.js'

export function iphoneOn(s) {
  return !!(s.iphone?.enabled && s.iphone.name && !s.google?.key)
}

export function shortcutName(config, genreId) {
  return config.routes.find((item) => item.genreId === genreId)?.name || config.name
}

export function shortcutURL(s, id, date) {
  const event = s.events.find((e) => e.id === id)
  if (!iphoneOn(s) || !event || owner(s, id) || !dateOK(date) || !occurs(event, date)) return null
  // iOS のイベント追加アクションで扱える一回分だけを渡す。終日の終了日は翌日。
  const { start, end } = googleBody({ ...event, date, repeat: 'none' })
  const input = {
    title: event.title || '（タイトルなし）',
    start: start.dateTime || start.date + 'T00:00:00+09:00',
    end: end.dateTime || end.date + 'T00:00:00+09:00',
    allDay: event.all,
    location: event.location || '',
  }
  const name = shortcutName(s.iphone, event.genreId)
  return (
    'shortcuts://run-shortcut?name=' +
    encodeURIComponent(name) +
    '&input=text&text=' +
    encodeURIComponent(JSON.stringify(input))
  )
}
