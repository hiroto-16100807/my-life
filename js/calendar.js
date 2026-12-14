import { data, save, put, remove } from './storage.js'
import { today, add, label } from './dates.js'
import {
  $,
  actions,
  btn,
  ic,
  esc,
  form,
  field,
  check,
  select,
  titleField,
  area,
  both,
  card,
  empty,
  confirmAction,
  redraw,
  go,
} from './ui.js'
import { agendaFor, occurs } from './agenda.js'
import { scheduled } from './tasks.js'
import { bindGenres, genreField, eventGenre } from './genres.js'
import { mark, dayCard, monthGrid } from './agenda-layout.js'

const repeats = [
  ['none', 'なし'],
  ['daily', '毎日'],
  ['weekly', '毎週（開始日と同じ曜日）'],
  ['monthly', '毎月（開始日と同じ日）'],
]
let selected,
  limit = 10
export function resetCalendar() {
  selected = undefined
  limit = 10
}
export { occurs }
const items = (d) => agendaFor(data, d, today())
export function dateCard() {
  const d = today()
  return dayCard(items(d), d)
}
function eventRows(d) {
  return (
    items(d)
      .map((row) => {
        const { x, type, done } = row,
          isEvent = type === 'event'
        const action = isEvent ? 'editEvent' : type === 'task' ? 'taskEdit' : 'routineEdit'
        const value = isEvent ? x.id + '/' + d : x.id
        const detail = isEvent
          ? (x.start ? x.start + (x.end ? ' 〜 ' + x.end : '') : '終日') + '　' + x.cat
          : (type === 'task' ? 'タスク' : 'ルーティン') +
            '　' +
            (x.date && x.date < d && type === 'task' ? x.date + ' ' : '') +
            (x.time ? x.time + 'まで' : type === 'task' ? (x.date ? '当日まで' : '期限なし') : '時刻なし') +
            (done ? '　完了' : '')
        return `<button class="item ${done ? 'checked' : ''}" data-a="${action}" data-v="${value}">${mark(row)}
     <span class="grow"><strong>${esc(x.title)}</strong> ${isEvent && x.repeat !== 'none' ? ic('repeat-2', 14, 'muted') : ''}
     <small>${esc(detail)}</small>${x.memo ? `<span class="cut muted">${esc(x.memo)}</span>` : ''}</span>${ic('pencil', 16, 'muted')}</button>`
      })
      .join('') || empty('予定はありません')
  )
}
function group(d, title) {
  const full = d.slice(0, 4) === today().slice(0, 4) ? label(d) : d.slice(0, 4) + '年' + label(d)
  return card(
    title ? `${title} <small>${full}</small>` : full,
    eventRows(d),
    btn('addEvent', '予定を追加', 'plus', d, 'primary'),
    'agendaGroup',
  )
}
function upcoming(from) {
  const dates = new Set()
  // 周期の異なる各系列から必要な日数だけ取り出す。
  for (const x of [...data.events, ...data.routines.filter((x) => !x.deleted)]) {
    let d = from < x.date ? x.date : from
    if (x.repeat === 'none') {
      if (occurs(x, d)) dates.add(d)
      continue
    }
    let remaining = limit + 1
    for (
      let n = 0;
      n <= (limit + 2 + (x.skip?.length || 0)) * 62 &&
      remaining > 0 &&
      d.length === 10 &&
      (!x.until || d <= x.until);
      n++
    ) {
      if (x.kind ? scheduled(x, d) : occurs(x, d)) {
        dates.add(d)
        remaining--
      }
      d = add(d, 1)
    }
  }
  for (const task of data.tasks) if (task.date >= from) dates.add(task.date)
  const list = [...dates].sort()
  return (
    list
      .slice(0, limit)
      .map((d) => `<h3>${d.slice(0, 4)}年${label(d)}</h3>${eventRows(d)}`)
      .join('') +
      (list.length > limit ? btn('moreEvents', 'さらに表示', 'chevron-down', '', 'wide soft') : '') ||
    empty('今後の予定はありません')
  )
}
export function calendar() {
  const d = selected || today()
  return (
    monthGrid(d, items) +
    group(d, d === today() ? '今日' : d === add(today(), 1) ? '明日' : '') +
    group(add(d, 1), d === today() ? '明日' : '翌日') +
    card('今後の予定', upcoming(add(d, 2)))
  )
}

function truncate(s, orig, d, only) {
  if (only) s.events.find((x) => x.id === orig.id).skip.push(d)
  else if (d === orig.date) remove(s, 'events', orig.id)
  else s.events.find((x) => x.id === orig.id).until = add(d, -1)
}
function edit(d, e = {}) {
  const recurring = e.id && e.repeat !== 'none'
  const scope = recurring
    ? select('編集・削除する範囲', 'scope', 'one', [
        ['one', 'この日だけ'],
        ['future', 'この日以降すべて'],
      ])
    : ''
  form(
    e.id ? '予定を編集' : '予定を追加',
    genreField(e) +
      titleField('予定名', e.title) +
      scope +
      field('日付', 'date', d, 'date', 'required') +
      check('終日', 'all', e.all) +
      `<div id="times">${both(field('開始時刻', 'start', e.start ?? '09:00', 'time', 'required'), field('終了時刻', 'end', e.end, 'time'))}</div>` +
      select('繰り返し', 'repeat', e.repeat || 'none', repeats) +
      `<div id="until">${field('繰り返し終了日（任意）', 'until', e.until, 'date')}</div>` +
      area('メモ（任意）', e.memo),
    async (v) => {
      const all = !!v.all,
        only = v.scope === 'one'
      if (!all && v.end && v.end <= v.start) throw Error('終了時刻は開始時刻より後にしてください。')
      const repeat = only ? 'none' : v.repeat,
        until = repeat === 'none' ? '' : v.until
      if (until && until < v.date) throw Error('繰り返し終了日をご確認ください。')
      const genre = eventGenre(v)
      await save((s) => {
        if (genre.create) s.genres.push(genre.create)
        if (recurring) truncate(s, e, d, only)
        put(s, 'events', {
          id: recurring ? undefined : e.id,
          title: v.title,
          cat: genre.cat,
          genreId: genre.genreId,
          memo: v.memo,
          color: genre.color,
          date: v.date,
          all,
          start: all ? '' : v.start,
          end: all ? '' : v.end,
          repeat,
          until,
          skip: recurring && !only ? e.skip.filter((x) => x >= d) : [],
        })
      })
      selected = v.date === today() ? undefined : v.date
      redraw()
    },
    {
      setup(f) {
        bindGenres(f)
        const el = f.elements
        function sync() {
          $('#times', f).hidden = el.all.checked
          el.start.disabled = el.end.disabled = el.all.checked
          el.repeat.disabled = el.scope?.value === 'one'
          $('#until', f).hidden = el.until.disabled = el.repeat.disabled || el.repeat.value === 'none'
        }
        f.onchange = sync
        sync()
      },
      del: e.id
        ? (f) => {
            const only = f.elements.scope?.value === 'one'
            confirmAction(
              '予定を削除',
              `「${e.title}」${recurring ? (only ? 'のこの日だけ' : 'のこの日以降すべて') : ''}を削除しますか？`,
              '削除',
              async () => {
                await save((s) => (recurring ? truncate(s, e, d, only) : remove(s, 'events', e.id)))
                redraw()
              },
            )
          }
        : null,
    },
  )
}
Object.assign(actions, {
  calendar() {
    selected = undefined
    go('calendar')
  },
  moreEvents() {
    limit += 20
    redraw()
  },
  pickDay(v) {
    selected = v === today() ? undefined : v
    limit = 10
    redraw()
  },
  addEvent: (d) => edit(d || today()),
  editEvent(v) {
    const [id, d] = v.split('/')
    edit(
      d,
      data.events.find((x) => x.id === id),
    )
  },
})
