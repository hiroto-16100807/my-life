import { today, add, day, month, week } from './dates.js'
import { ic, esc, arrow, ib, btn, card } from './ui.js'
import { swatch, colorFor, ink } from './genres.js'
const typeIcon = (t) => (t === 'routine' ? 'repeat-2' : t === 'task' ? 'list-checks' : 'calendar-days')
export function mark(row) {
  return row.type === 'event' ? swatch(row.color) : ic(typeIcon(row.type), 15, 'kind-' + row.type)
}
export function dayCard(rows, d) {
  const [m, n] = d.slice(5).split('-').map(Number)
  return `<button class="card homecard dates" data-a="go" data-v="calendar">
    <span class="date"><strong>${m}<small>月</small>${n}<small>日</small></strong><span>${week[day(d)]}曜日</span></span>
    <span class="agenda"><b>${ic('calendar-days', 17)}今日の予定</b>
    ${
      rows.length
        ? rows
            .slice(0, 4)
            .map(
              (row) =>
                `<span class="eventmini ${row.done ? 'checked' : ''}">${mark(row)}<time>${row.caption}</time><span class="cut">${esc(row.x.title || '（タイトルなし）')}</span></span>`,
            )
            .join('')
        : '<span class="muted">今日の予定はありません</span>'
    }
    ${rows.length > 4 ? `<small>ほか ${rows.length - 4} 件</small>` : ''}</span>${arrow}</button>`
}
function monthCell(date, first, d, items, action) {
  const current = date === today(),
    same = first.slice(0, 7) === date.slice(0, 7)
  const rows = items(date)
  const content = rows
    .slice(0, 2)
    .map((row) => {
      const c = colorFor(row.color)
      const prefix = row.type === 'routine' ? '↻ ' : row.type === 'task' ? (row.done ? '✓ ' : '▫ ') : ''
      return `<span class="strip ${row.done ? 'finished' : ''}" style="background:${c};color:${ink(c)}">${prefix}${esc(row.x.title || '（タイトルなし）')}</span>`
    })
    .join('')
  return `<button data-a="${action}" data-v="${date}" aria-label="${date}　${rows.length}件" aria-pressed="${date === d}" class="daycell ${same ? '' : 'outside'} ${current ? 'istoday' : ''}">
    <span class="daynum">${+date.slice(-2)}${rows.length > 2 ? `<span>+${rows.length - 2}</span>` : ''}</span>${content}</button>`
}
export function monthGrid(d, items, action = 'pickDay') {
  const first = month(d)
  let cells = [...week].map((w) => `<span class="weekday">${w}</span>`).join('')
  for (let i = 0; i < 42; i++) {
    const date = add(first, i - day(first))
    if (i >= 28 && i % 7 === 0 && date >= month(first, 1)) break
    cells += monthCell(date, first, d, items, action)
  }
  const tools = `<div class="row monthnav">${ib(action, 'chevron-left', '前月', month(d, -1))}${btn(action, '今日', '', today())}${ib(action, 'chevron-right', '翌月', month(d, 1))}${action === 'pickDay' ? ib('go', 'palette', 'ジャンル管理', 'genres') : ''}</div>`
  return card(
    `${+d.slice(0, 4)}年${+d.slice(5, 7)}月`,
    `<div class="monthgrid">${cells}</div>`,
    tools,
    'monthly',
  )
}
