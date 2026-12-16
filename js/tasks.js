import { routineDay } from './agenda.js'
import { data, save, put, remove } from './storage.js'
import { today, add, day, week, jst, stamp, md, label } from './dates.js'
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
  arrow,
} from './ui.js'
let mode = 'tasks',
  sort = 'due',
  showDone = true
const kinds = [
  ['daily', '毎日'],
  ['weekly', '毎週・曜日を指定'],
  ['monthly', '毎月'],
  ['weekday', '平日のみ'],
  ['weekend', '土日のみ'],
]
const priorities = [
  ['0', '指定なし'],
  ['3', '高'],
  ['2', '中'],
  ['1', '低'],
]
export const scheduled = (x, d = today()) => routineDay(x, d)
const routineText = (x) =>
  x.kind === 'weekly'
    ? '毎週 ' + x.days.map((i) => week[i]).join('・')
    : x.kind === 'monthly'
      ? '毎月 ' + x.nth + '日'
      : kinds.find((k) => k[0] === x.kind)?.[1]
const complete = (x, d = today()) => (x.kind ? x.done.includes(d) : !!x.completed)
const deadline = (x, date = today()) =>
  x.kind ? (x.time ? date + 'T' + x.time : '') : x.date ? x.date + 'T' + (x.time || '23:59') : ''
export function dueText(x, date = today()) {
  const d = x.kind ? date : x.date,
    limit = deadline(x, date)
  if (!limit) return '<span class="muted">' + (x.kind ? '時刻なし' : '期限なし') + '</span>'
  const left = Date.parse(limit + ':00+09:00') - Date.parse(jst() + ':00+09:00')
  const late = left < 0 && !complete(x, date),
    soon = !complete(x, date) && !late && left <= 3 * 3600000
  const name =
    d === today()
      ? x.time
        ? ''
        : '今日'
      : d === add(today(), 1)
        ? '明日'
        : (d.slice(0, 4) !== today().slice(0, 4) ? d.slice(0, 4) + '年' : '') + md(d)
  return `<span class="${late ? 'red' : soon ? 'orange' : 'muted'}">${late ? '期限超過 ' : soon ? 'まもなく ' : ''}${name}${name && x.time ? ' ' : ''}${x.time}まで</span>`
}
function list(r, home) {
  const due = (a, b) => (deadline(a) || 'z').localeCompare(deadline(b) || 'z')
  if (r) return data.routines.filter((x) => scheduled(x)).sort(due)
  return data.tasks
    .filter((x) => home || showDone || !x.completed)
    .sort(
      (a, b) =>
        complete(a) - complete(b) ||
        (a.completed
          ? b.completed - a.completed
          : (!home && sort === 'priority' ? b.priority - a.priority : 0) ||
            due(a, b) ||
            b.priority - a.priority),
    )
}
export function tickButton(x, d = today()) {
  const checked = complete(x, d)
  return `<button type="button" role="checkbox" aria-checked="${checked}" aria-label="${esc(x.title)}" class="tick" data-a="toggle" data-v="${x.id}/${d}"><span>${checked ? ic('check', 14) : ''}</span></button>`
}
function row(x, home = false, all = false) {
  const checked = complete(x)
  return `<div class="task ${checked && !all ? 'done' : ''}">
  ${all ? ic('repeat-2', 18, 'blue') : tickButton(x)}
  <button class="taskname" data-a="${home ? 'go' : x.kind ? 'routineEdit' : 'taskEdit'}" data-v="${home ? 'tasks' : x.id}">
    <span class="grow"><span class="name">${esc(x.title)}</span>
    ${!home ? `<small>${x.kind ? routineText(x) : x.priority ? '優先度 ' + priorities.find((p) => +p[0] === x.priority)[1] : ''} ${x.completed ? '完了 ' + stamp(x.completed) : ''}</small><span class="muted cut">${esc(x.memo)}</span>` : ''}</span>
    <span class="due">${all ? (x.time ? x.time + 'まで' : '') : dueText(x)}</span>${home ? '' : ic('pencil', 15, 'muted')}</button></div>`
}
export function tasks(home = false) {
  const r = mode === 'routines',
    routines = list(true),
    items = r ? routines : list(false, home)
  const count = routines.filter((x) => complete(x)).length + '/' + routines.length
  const tabs = `<div class="tasktabs">${btn('taskTab', 'やることリスト', 'list-checks', 'tasks', !r ? 'chosen' : '', `aria-pressed="${!r}"`)}
    <button data-a="taskTab" data-v="routines" class="${r ? 'chosen' : ''}" aria-pressed="${r}">${ic('repeat-2', 16)}ルーティン <small>${count}</small></button>
    ${home ? `<button data-a="go" data-v="tasks" aria-label="タスク管理を開く" class="more">${arrow}</button>` : ''}</div>`
  const addButton = btn(
    r ? 'routineEdit' : 'taskEdit',
    r ? 'ルーティンを追加' : 'タスクを追加',
    'plus',
    '',
    'quick',
  )
  const rows = (home ? items.slice(0, 5) : items).map((x) => row(x, home)).join('')
  if (home)
    return `<section class="card homecard todo" data-a="go" data-v="tasks"><time class="taskDate" datetime="${today()}">${label(today())}</time>${tabs}${rows || `<p class="nothing">${r ? '今日のルーティンはありません' : 'やることはまだありません'}</p>`}
    <div class="row">${addButton}${items.length > 5 ? btn('go', 'ほか ' + (items.length - 5) + ' 件', '', 'tasks', 'plain') : ''}</div></section>`
  const tool = r
    ? `<h3>今日のルーティン　${count}</h3>`
    : `<div class="row inset">${select(
        '',
        'sort',
        sort,
        [
          ['due', '期限順'],
          ['priority', '優先度順'],
        ],
        'aria-label="並べ替え"',
      )}${check('完了済みを表示', 'showDone', showDone)}</div>`
  const history = r
    ? data.routines.flatMap((x) => x.done.map((d) => [d, x.title]))
    : data.tasks.filter((x) => x.completed).map((x) => [stamp(x.completed), x.title])
  history.sort((a, b) => b[0].localeCompare(a[0]))
  return (
    card(
      '',
      tabs +
        tool +
        (rows || empty(r ? '今日のルーティンはありません' : '表示するタスクはありません')) +
        addButton,
    ) +
    (r
      ? card(
          '登録したルーティン',
          data.routines
            .filter((x) => !x.deleted)
            .map((x) => row(x, false, true))
            .join('') || empty('曜日や日にちを指定して登録できます'),
        )
      : '') +
    card(
      '',
      `<details><summary>${ic('history', 18)} 完了履歴（${history.length}）</summary>${history.map(([d, t]) => `<div class="item"><small>${d}</small>${esc(t)}</div>`).join('') || empty('完了した記録はありません')}</details>`,
    )
  )
}
export function bindTasks() {
  if (!$('[name="sort"]')) return
  $('[name="sort"]').onchange = (e) => {
    sort = e.target.value
    redraw()
  }
  $('[name="showDone"]').onchange = (e) => {
    showDone = e.target.checked
    redraw()
  }
}
export function editTask(id, r, date, afterSave) {
  const key = r ? 'routines' : 'tasks',
    x = data[key].find((t) => t.id === id) || {},
    base = x.date || date || today()
  const weekdays = [...week]
    .map(
      (w, i) =>
        `<label><input type="checkbox" name="days" value="${i}" ${(x.days || [day(base)]).includes(i) ? 'checked' : ''}><span>${w}</span></label>`,
    )
    .join('')
  const config = r
    ? select('繰り返し', 'kind', x.kind, kinds) +
      `<div id="weekly">曜日（複数選択可）<div class="weekdays">${weekdays}</div></div>` +
      `<div id="monthly">${select(
        '実施日',
        'nth',
        x.nth || +base.slice(-2),
        Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 + '日']),
      )}<small>該当日がない月はお休みです。</small></div>`
    : ''
  const name = r ? 'ルーティン' : 'タスク'
  form(
    name + (id ? 'を編集' : 'を追加'),
    titleField(r ? 'ルーティン名' : 'やることの内容', x.title) +
      config +
      both(
        field(
          r ? '開始日' : '期限日',
          'date',
          id ? x.date : date || (r ? today() : ''),
          'date',
          r ? 'required' : '',
        ),
        field('期限時刻', 'time', x.time, 'time'),
      ) +
      (r
        ? ''
        : '<small>時刻だけを指定すると、今日が期限になります。</small>' +
          select('優先度', 'priority', x.priority, priorities) +
          check('完了済み', 'completed', x.completed)) +
      area('メモ（任意）', x.memo),
    async (v, fd) => {
      const days = fd.getAll('days').map(Number)
      if (r && v.kind === 'weekly' && !days.length) throw Error('曜日を選択してください。')
      const record = {
        id,
        title: v.title,
        date: v.date || (v.time ? today() : ''),
        time: v.time,
        memo: v.memo,
      }
      if (r) Object.assign(record, { kind: v.kind, days, nth: +v.nth, done: x.done || [], deleted: false })
      else
        Object.assign(record, {
          priority: +v.priority,
          completed: v.completed ? x.completed || Date.now() : 0,
        })
      await save((s) => put(s, key, record))
      afterSave?.(record.date)
      redraw()
    },
    {
      setup(f) {
        if (!r) return
        f.onchange = (event) => {
          if (!id && event?.target === f.elements.date && f.elements.date.value) {
            const start = f.elements.date.value
            if (f.elements.kind.value !== 'weekly') {
              for (const box of f.elements.days) box.checked = Number(box.value) === day(start)
            }
            if (f.elements.kind.value !== 'monthly') f.elements.nth.value = Number(start.slice(-2))
          }
          $('#weekly', f).hidden = f.elements.kind.value !== 'weekly'
          $('#monthly', f).hidden = f.elements.kind.value !== 'monthly'
        }
        f.onchange()
      },
      del: id
        ? () =>
            confirmAction(
              name + 'を削除',
              `「${x.title}」を削除しますか？${r ? '完了履歴は残ります。' : ''}`,
              '削除',
              async () => {
                await save((s) => {
                  if (r && x.done.length) put(s, key, { id, deleted: true })
                  else remove(s, key, id)
                })
                redraw()
              },
            )
        : null,
    },
  )
}
Object.assign(actions, {
  taskTab(v) {
    mode = v
    redraw()
  },
  taskEdit: (v) => editTask(v, false),
  routineEdit: (v) => editTask(v, true),
  async toggle(value) {
    const [id, d] = value.split('/')
    await save((s) => {
      const x = s.tasks.find((t) => t.id === id) || s.routines.find((t) => t.id === id)
      if (!x || (x.kind && !scheduled(x, d))) return
      if (x.kind) x.done = complete(x, d) ? x.done.filter((day) => day !== d) : [...x.done, d]
      else x.completed = x.completed ? 0 : Date.now()
      x.updated = Date.now()
    })
    redraw()
  },
})
