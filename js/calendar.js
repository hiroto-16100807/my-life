import { iphoneOn } from './iphone-event.js'
import { bindDestination, sendToIphone } from './iphone.js'
import { calendarStatus } from './google.js'
import { googleDraft, draftScope, exportable } from './google-draft.js'
import { data, save, put, remove, uid } from './storage.js'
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
  toast,
} from './ui.js'
import { agendaFor, occurs } from './agenda.js'
import { scheduled } from './tasks.js'
import { bindGenres, genreField, eventGenre } from './genres.js'
import { owner, destination, targets, recordException, recordSplit } from './google-state.js'
import { cutRules, futureRules } from './google-events.js'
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
function draftKey(e, day) {
  return draftScope(e) === 'instance' ? day : 'all'
}
function launchDraft(e, day) {
  if (!navigator.onLine) {
    toast('予定は端末にあります。接続後に「Googleに追加」を押してください。')
    return
  }
  const key = draftKey(e, day)
  if (
    e.googleDraftFor === key &&
    !window.confirm(
      '前にこの予定の追加画面を開きました。Google で保存済みの場合は重複します。もう一度開きますか？',
    )
  )
    return
  const link = document.createElement('a')
  link.href = googleDraft(e, day)
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  document.body.append(link)
  link.click()
  link.remove()
  // Google で保存したかは取得できない。「開いた」履歴だけを重複警告用に残す。
  if (e.googleDraftFor !== key) {
    save((s) => {
      const current = s.events.find((x) => x.id === e.id)
      if (current) current.googleDraftFor = key
    }).catch(() => toast('追加画面の履歴を記録できませんでした。重複にご注意ください。'))
  }
  toast('Google 側で「保存」を押すと追加されます。')
}
actions.googleDraft = (value) => {
  const [id, day] = value.split('/')
  const event = exportable(data).find((e) => e.id === id)
  if (!event || !occurs(event, day)) return redraw()
  launchDraft(event, day)
}
function eventRows(d, choices) {
  return (
    items(d)
      .map((row) => {
        const { x, type, done } = row,
          isEvent = type === 'event'
        const action = isEvent ? 'editEvent' : type === 'task' ? 'taskEdit' : 'routineEdit'
        const value = isEvent ? x.id + '/' + row.original : x.id
        const detail = isEvent
          ? (x.start ? x.start + (x.end ? ' 〜 ' + x.end : '') : '終日') +
            '　' +
            [x.cat, x.location].filter(Boolean).join('　')
          : (type === 'task' ? 'タスク' : 'ルーティン') +
            '　' +
            (x.date && x.date < d && type === 'task' ? x.date + ' ' : '') +
            (x.time ? x.time + 'まで' : type === 'task' ? (x.date ? '当日まで' : '期限なし') : '時刻なし') +
            (done ? '　完了' : '')
        const item = `<button class="item ${done ? 'checked' : ''}" data-a="${action}" data-v="${value}">${mark(row)}
     <span class="grow"><strong>${esc(x.title || '（タイトルなし）')}</strong> ${isEvent && x.repeat !== 'none' ? ic('repeat-2', 14, 'muted') : ''}
     <small>${esc(detail)}</small>${x.memo ? `<span class="cut muted">${esc(x.memo)}</span>` : ''}</span>${ic('pencil', 16, 'muted')}</button>`
        if (!isEvent || !choices?.has(x.id)) return item
        if (iphoneOn(data)) {
          const label = x.iphoneRequested === row.original ? '追加を再試行' : 'iPhoneに追加'
          return `<div class="draftRow">${item}${btn('iphoneRetry', label + (x.repeat === 'none' ? '' : '\n（この回のみ）'), 'smartphone', value, 'soft draftLink')}</div>`
        }
        const range = { single: '', series: '\n（全回）', instance: '\n（この回のみ）' }[draftScope(x)]
        return `<div class="draftRow">${item}${btn('googleDraft', 'Googleに追加' + range, 'external-link', value, 'soft draftLink')}</div>`
      })
      .join('') || empty('予定はありません')
  )
}
function group(d, title, choices) {
  const full = d.slice(0, 4) === today().slice(0, 4) ? label(d) : d.slice(0, 4) + '年' + label(d)
  return card(
    title ? `${title} <small>${full}</small>` : full,
    eventRows(d, choices),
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
  const choices = new Set(exportable(data).map((e) => e.id))
  return (
    monthGrid(d, items) +
    group(d, d === today() ? '今日' : d === add(today(), 1) ? '明日' : '', choices) +
    group(add(d, 1), d === today() ? '明日' : '翌日', choices) +
    card('今後の予定', upcoming(add(d, 2))) +
    calendarStatus()
  )
}

function truncate(s, orig, d, only) {
  const series = s.events.find((x) => x.id === orig.id)
  if (only) {
    if (!series.skip.includes(d)) series.skip.push(d)
    series.updated = Date.now()
    return
  }
  const b = owner(s, orig.id)
  if (b) {
    const affected = b.links.filter((l) => l.parent === orig.id && l.original >= d)
    for (const child of affected) remove(s, 'events', child.local)
    b.links = b.links.filter((l) => !affected.includes(l))
  }
  if (d === orig.date) remove(s, 'events', orig.id)
  else {
    series.until = add(d, -1)
    series.rules = cutRules(orig, series.until)
    series.updated = Date.now()
  }
}
function edit(d, e = {}) {
  const recurring = e.id && e.repeat !== 'none'
  const exception = e.id && owner(data, e.id)?.links.some((l) => l.local === e.id && l.parent)
  const scope = recurring
    ? select('編集・削除する範囲', 'scope', 'one', [
        ['one', 'この日だけ'],
        ['future', 'この日以降すべて'],
        ['series', 'シリーズ全体'],
      ])
    : ''
  form(
    e.id ? '予定を編集' : '予定を追加',
    genreField(e) +
      titleField('予定名', e.title) +
      scope +
      field('日付', 'date', d, 'date', 'required') +
      check('終日', 'all', e.all) +
      field('終了日（同日なら省略）', 'endDate', e.span ? add(d, e.span) : '', 'date') +
      `<div id="times">${both(field('開始時刻', 'start', e.start ?? '09:00', 'time', 'required'), field('終了時刻', 'end', e.end, 'time'))}</div>` +
      select(
        '繰り返し',
        'repeat',
        e.repeat || 'none',
        e.repeat === 'custom' ? [...repeats, ['custom', 'Google の繰り返し']] : repeats,
      ) +
      `<div id="until">${field('繰り返し終了日（任意）', 'until', e.until, 'date')}</div>` +
      (e.rules?.length
        ? '<small>Google の詳細な繰り返しを保持しています。繰り返しの種類を変更すると新しい規則に切り替わります。</small>'
        : '') +
      field('場所（任意）', 'location', e.location) +
      area('メモ（任意）', e.memo) +
      (owner(data, e.id) || (data.google?.key && !e.id) ? '<small id="googleDestination"></small>' : ''),
    async (v, _fd, f, submitter) => {
      const toGoogle = !e.id && submitter?.id === 'saveAndGoogle'
      let saved, forwarded
      const all = !!v.all,
        only = v.scope === 'one',
        split = recurring && v.scope === 'future' && d !== e.date,
        span = v.endDate ? (Date.parse(v.endDate) - Date.parse(v.date)) / 86400000 : 0
      if (span < 0 || (span && !all && !v.end)) throw Error('終了日と終了時刻を確認してください。')
      if (!all && !span && v.end && v.end <= v.start)
        throw Error('終了時刻は開始時刻より後にしてください。')
      const repeat = only || exception ? 'none' : v.repeat,
        until = repeat === 'none' ? '' : v.until
      if (until && until < v.date) throw Error('繰り返し終了日をご確認ください。')
      const genre = eventGenre(v)
      await save((s) => {
        if (genre.create) s.genres.push(genre.create)
        if (e.id && s.events.find((x) => x.id === e.id)?.updated !== e.updated)
          throw Error('この予定は他で更新されました。開き直してください。')
        if (only || split) truncate(s, e, d, only)
        const keepRules = !only && e.rules?.length && repeat === e.repeat
        put(s, 'events', {
          id: only || split ? undefined : e.id,
          span,
          location: v.location,
          rules: keepRules
            ? until === e.until
              ? split
                ? futureRules(e, d)
                : e.rules
              : until
                ? cutRules({ ...e, all }, until)
                : e.rules.map((r) => r.replace(/;UNTIL=[^;]+/g, ''))
            : [],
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
          skip: recurring && !only ? e.skip.filter((x) => !split || x >= d) : [],
        })
        if (only) recordException(s, e.id, d, s.events.at(-1), uid())
        if (split) recordSplit(s, e.id, s.events.at(-1))
        if (!e.id && iphoneOn(s) && v.iphoneSend && !toGoogle) {
          forwarded = s.events.at(-1)
          forwarded.iphoneRequested = forwarded.date
        }
        if (toGoogle && !s.google?.key) saved = s.events.at(-1)
      })
      selected = v.date === today() ? undefined : v.date
      redraw()
      if (forwarded) sendToIphone(forwarded.id, forwarded.date)
      if (saved && f.isConnected) launchDraft(saved, saved.date)
    },
    {
      setup(f) {
        bindGenres(f)
        if (!e.id && iphoneOn(data)) {
          $('.fields', f).insertAdjacentHTML(
            'beforeend',
            check('iPhone のカレンダーにも追加', 'iphoneSend', true) +
              '<small id="calendarDestination"></small>',
          )
          bindDestination(f)
        } else if (!e.id && !data.google?.key) {
          f.insertAdjacentHTML(
            'beforeend',
            `<div class="draftSave">
            <button id="saveAndGoogle" class="wide soft">${ic('external-link', 16)}保存してGoogleを開く</button>
            <small>予定名・日時・場所・繰り返しを渡します。Google で「保存」を押すと追加されます。以後の変更は別々です。</small>
          </div>`,
          )
        }
        const el = f.elements
        let lastScope = el.scope?.value
        function sync() {
          const hint = $('#googleDestination', f)
          if (hint) {
            const current = owner(data, e.id)
            const dest = current
              ? targets(data).find((t) => t.key === current.key)
              : destination(data, el.genre.value)
            hint.textContent = dest
              ? (data.google.enabled ? '同期先　' : '同期を再開すると送ります　') +
                dest.name +
                '（予定のメモも含む）' +
                (current ? '。ジャンルを変えても保存先は変わりません。' : '')
              : 'この予定の同期先は現在選択されていません。'
          }
          if (lastScope !== el.scope?.value) {
            lastScope = el.scope.value
            el.date.value = lastScope === 'series' ? e.date : d
            el.endDate.value = e.span ? add(el.date.value, e.span) : ''
          }
          $('#times', f).hidden = el.all.checked
          el.start.disabled = el.end.disabled = el.all.checked
          el.repeat.disabled = !!exception || el.scope?.value === 'one'
          $('#until', f).hidden = el.until.disabled = el.repeat.disabled || el.repeat.value === 'none'
        }
        f.onchange = sync
        sync()
      },
      del: e.id
        ? (f) => {
            const only = f.elements.scope?.value === 'one',
              series = f.elements.scope?.value === 'series'
            confirmAction(
              '予定を削除',
              `「${e.title}」${recurring ? (only ? 'のこの日だけ' : series ? 'のシリーズ全体' : 'のこの日以降すべて') : ''}を削除しますか？`,
              '削除',
              async () => {
                await save((s) => {
                  if (s.events.find((x) => x.id === e.id)?.updated !== e.updated)
                    throw Error('予定が更新されています。開き直してください。')
                  if (recurring) truncate(s, e, series ? e.date : d, only)
                  else remove(s, 'events', e.id)
                  if (only) recordException(s, e.id, d, null, uid())
                })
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
