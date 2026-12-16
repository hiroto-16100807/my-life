import { data } from './storage.js'
import { today, add, label, md } from './dates.js'
import { actions, btn, ic, esc, card, empty, redraw, sheet } from './ui.js'
import { agendaFor } from './agenda.js'
import { editTask, tickButton, dueText } from './tasks.js'
import { monthGrid } from './agenda-layout.js'

let selected
export function resetCalendar() {
  selected = undefined
}

function dayRow({ x, type, done }, d) {
  const routine = type === 'routine'
  return `<div class="task ${done ? 'done' : ''}">
    ${tickButton(x, d)}
    <button class="taskname" data-a="${routine ? 'routineEdit' : 'taskEdit'}" data-v="${x.id}">
      <span class="grow"><strong class="name">${esc(x.title)}</strong>
      <small>${ic(routine ? 'repeat-2' : 'list-checks', 15, 'kind-' + type)} ${routine ? 'ルーティン' : 'やること'}　${dueText(x, d)}${done ? '　完了' : ''}</small></span>
      ${ic('pencil', 16, 'muted')}
    </button>
  </div>`
}

function group(d, now, items) {
  const prefix = d === now ? '今日' : d === add(now, 1) ? '明日' : ''
  const year = d.slice(0, 4) === now.slice(0, 4) ? '' : d.slice(0, 4) + '年'
  const date = prefix ? year + label(d) : label(d).slice(md(d).length)
  return card(
    `${prefix || md(d)}<small>${date}</small>`,
    items(d)
      .map((row) => dayRow(row, d))
      .join('') || empty('やること・ルーティンはありません'),
    btn('addForDay', 'やること・ルーティンを追加', 'plus', d, 'primary'),
    'agendaGroup',
  )
}
export function calendar() {
  const now = today()
  const d = selected || now
  const items = (date) => agendaFor(data, date, now)
  return (
    monthGrid(d, items) +
    group(d, now, items) +
    group(add(d, 1), now, items) +
    btn('go', 'すべてのタスクと完了履歴', 'list-checks', 'list', 'wide soft')
  )
}

actions.pickDay = (d) => {
  selected = d === today() ? undefined : d
  redraw()
}
actions.addForDay = (d) => {
  sheet(
    d.slice(0, 4) + '年' + label(d),
    `
    ${btn('newTask', 'やることを追加', 'list-checks', d, 'item')}
    ${btn('newRoutine', 'ルーティンを追加', 'repeat-2', d, 'item')}`,
  )
}
function create(routine, d) {
  editTask('', routine, d, (date) => {
    selected = date && date !== today() ? date : undefined
  })
}
actions.newTask = (d) => create(false, d)
actions.newRoutine = (d) => create(true, d)
