import { data, save, put, remove } from './storage.js'
import { today, add, day, month, week, md, label } from './dates.js'
import {
  $,
  actions,
  go,
  btn,
  ib,
  ic,
  esc,
  form,
  field,
  check,
  select,
  titleField,
  catMemo,
  both,
  card,
  empty,
  confirmAction,
  redraw,
  arrow,
} from './ui.js'

const repeats = [
  ['none', 'なし'],
  ['daily', '毎日'],
  ['weekly', '毎週（開始日と同じ曜日）'],
  ['monthly', '毎月（開始日と同じ日）'],
]
const colors = [
  ['blue', 'ブルー'],
  ['green', 'グリーン'],
  ['violet', 'パープル'],
  ['gold', 'オレンジ'],
  ['rose', 'ピンク'],
]
let selected,
  limit = 12
export function occurs(e, d) {
  if (d < e.date || (e.until && d > e.until) || e.skip.includes(d)) return false
  return (
    d === e.date ||
    e.repeat === 'daily' ||
    (e.repeat === 'weekly' && day(e.date) === day(d)) ||
    (e.repeat === 'monthly' && d.slice(-2) === e.date.slice(-2))
  )
}
const at = (d) => data.events.filter((e) => occurs(e, d)).sort((a, b) => a.start.localeCompare(b.start))
const dot = (e) => `<i class="dot ${e.color}"></i>`
export function dateCard() {
  const d = today(),
    events = at(d),
    [m, n] = d.slice(5).split('-').map(Number)
  return `<button class="card homecard dates" data-a="go" data-v="schedule">
    <span class="date"><strong>${m}<small>月</small>${n}<small>日</small></strong><span>${week[day(d)]}曜日</span></span>
    <span class="agenda"><b>${ic('calendar-days', 17, 'blue')}今日の予定</b>
    ${
      events.length
        ? events
            .slice(0, 3)
            .map(
              (e) =>
                `<span class="eventmini">${dot(e)}<time>${e.start || '終日'}</time><span class="cut">${esc(e.title)}</span></span>`,
            )
            .join('')
        : '<span class="muted">今日の予定はありません</span>'
    }
    ${events.length > 3 ? `<small>ほか ${events.length - 3} 件</small>` : ''}</span>${arrow}</button>`
}
function eventRows(d, events = at(d)) {
  return (
    events
      .map(
        (e) => `<button class="item" data-a="editEvent" data-v="${e.id}/${d}">${dot(e)}
    <span class="grow"><strong>${esc(e.title)}</strong> ${e.repeat !== 'none' ? ic('repeat-2', 14, 'muted') : ''}
    <small>${e.start ? e.start + (e.end ? ' 〜 ' + e.end : '') : '終日'}　${esc(e.cat)}</small>
    ${e.memo ? `<span class="cut muted">${esc(e.memo)}</span>` : ''}</span>${ic('pencil', 16, 'muted')}</button>`,
      )
      .join('') || empty('予定はありません')
  )
}
function group(d, title) {
  return card(
    `${title} <small>${label(d)}</small>`,
    eventRows(d),
    ib('addEvent', 'plus', 'この日に追加', d),
  )
}
// 各系列の次回を求め、遠い将来の単発予定も列挙する。
function upcoming(from) {
  const days = new Set()
  for (const e of data.events) {
    let d = e.date < from ? from : e.date
    if (e.repeat === 'none') {
      if (occurs(e, d)) days.add(d)
      continue
    }
    if (e.repeat === 'weekly') d = add(d, (day(e.date) - day(d) + 7) % 7)
    if (e.repeat === 'monthly') d = month(d)
    for (let i = 0; i <= limit && d.length === 10 && (!e.until || d <= e.until);) {
      const occurrence = e.repeat === 'monthly' ? d.slice(0, 8) + e.date.slice(8) : d
      if (
        occurrence >= from &&
        new Date(occurrence).getUTCMonth() === new Date(d).getUTCMonth() &&
        occurs(e, occurrence)
      ) {
        days.add(occurrence)
        i++
      }
      d = e.repeat === 'monthly' ? month(d, 1) : add(d, e.repeat === 'weekly' ? 7 : 1)
    }
  }
  const list = [...days].sort()
  return (
    list
      .slice(0, limit)
      .map((d) => `<h3>${d.slice(0, 4)}年${label(d)}</h3>${eventRows(d)}`)
      .join('') +
      (list.length > limit ? btn('moreEvents', 'さらに表示', 'chevron-down', '', 'wide soft') : '') ||
    empty('今後の予定はありません')
  )
}
export function schedule() {
  const d = today()
  return (
    both(
      btn('addEvent', '予定を追加', 'plus', d, 'primary'),
      btn('calendar', 'カレンダーを開く', 'calendar-days', '', 'soft'),
    ) +
    group(d, '今日') +
    group(add(d, 1), '明日') +
    card('今後の予定', upcoming(add(d, 2)))
  )
}
export function calendar() {
  const d = selected || today(),
    first = month(d)
  let cells = [...week].map((w) => `<small>${w}</small>`).join('')
  for (let i = 0; i < 42; i++) {
    const date = add(first, i - day(first))
    if (i >= 28 && i % 7 === 0 && date >= month(d, 1)) break
    cells += `<button data-a="pickDay" data-v="${date}" aria-label="${date}" class="${date.slice(0, 7) === d.slice(0, 7) ? '' : 'faint'} ${date === today() ? 'today' : ''} ${date === d ? 'chosen' : ''}">${+date.slice(-2)}<span>${at(date).slice(0, 3).map(dot).join('')}</span></button>`
  }
  return (
    card(
      `${+d.slice(0, 4)}年${+d.slice(5, 7)}月`,
      `<div class="calendar">${cells}</div>`,
      `<div class="row">${ib('pickDay', 'chevron-left', '前月', month(d, -1))}${btn('pickDay', '今日', '', today())}${ib('pickDay', 'chevron-right', '翌月', month(d, 1))}</div>`,
    ) + card(label(d), eventRows(d), btn('addEvent', '予定を追加', 'plus', d, 'primary'))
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
    titleField('予定名', e.title) +
      scope +
      field('日付', 'date', d, 'date', 'required') +
      check('終日', 'all', e.all) +
      `<div id="times">${both(field('開始時刻', 'start', e.start ?? '09:00', 'time', 'required'), field('終了時刻', 'end', e.end, 'time'))}</div>` +
      select('繰り返し', 'repeat', e.repeat || 'none', repeats) +
      `<div id="until">${field('繰り返し終了日（任意）', 'until', e.until, 'date')}</div>` +
      select('色', 'color', e.color || 'blue', colors) +
      catMemo(e),
    async (v) => {
      const all = !!v.all,
        only = v.scope === 'one'
      if (!all && v.end && v.end <= v.start) throw Error('終了時刻は開始時刻より後にしてください。')
      const repeat = only ? 'none' : v.repeat,
        until = repeat === 'none' ? '' : v.until
      if (until && until < v.date) throw Error('繰り返し終了日をご確認ください。')
      await save((s) => {
        if (recurring) truncate(s, e, d, only)
        put(s, 'events', {
          id: recurring ? undefined : e.id,
          title: v.title,
          cat: v.cat,
          memo: v.memo,
          color: v.color,
          date: v.date,
          all,
          start: all ? '' : v.start,
          end: all ? '' : v.end,
          repeat,
          until,
          skip: recurring && !only ? e.skip.filter((x) => x >= d) : [],
        })
      })
      selected = v.date
      redraw()
    },
    {
      setup(f) {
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
    selected = today()
    go('calendar')
  },
  moreEvents() {
    limit += 20
    redraw()
  },
  pickDay(v) {
    selected = v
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
