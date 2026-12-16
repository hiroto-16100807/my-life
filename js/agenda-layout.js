import { today, add, day, month, week } from './dates.js'
import { esc, ib, btn, card } from './ui.js'

function monthCell(date, first, d, items) {
  const current = date === today(),
    same = first.slice(0, 7) === date.slice(0, 7)
  const rows = items(date)
  const content = rows
    .slice(0, 2)
    .map((row) => {
      const prefix = row.type === 'routine' ? '↻ ' : row.done ? '✓ ' : '▫ '
      return `<span class="strip ${row.type === 'routine' ? 'dailyStrip' : row.late ? 'lateStrip' : ''} ${row.done ? 'finished' : ''}">${prefix}${esc(row.x.title)}</span>`
    })
    .join('')
  return `<button data-a="pickDay" data-v="${date}" aria-label="${date}　${rows.length}件" aria-pressed="${date === d}" class="daycell ${same ? '' : 'outside'} ${current ? 'istoday' : ''}">
    <span class="daynum">${+date.slice(-2)}${rows.length > 2 ? `<span>+${rows.length - 2}</span>` : ''}</span>${content}</button>`
}
export function monthGrid(d, items) {
  const first = month(d)
  let cells = [...week].map((w) => `<span class="weekday">${w}</span>`).join('')
  for (let i = 0; i < 42; i++) {
    const date = add(first, i - day(first))
    if (i >= 28 && i % 7 === 0 && date >= month(first, 1)) break
    cells += monthCell(date, first, d, items)
  }
  const tools = `<div class="row monthnav">${ib('pickDay', 'chevron-left', '前月', month(d, -1))}${btn('pickDay', '今日', '', today())}${ib('pickDay', 'chevron-right', '翌月', month(d, 1))}${ib('go', 'list-checks', 'すべてのタスクと完了履歴', 'list')}</div>`
  return card(
    `${+d.slice(0, 4)}年${+d.slice(5, 7)}月`,
    `<div class="monthgrid">${cells}</div>`,
    tools,
    'monthly',
  )
}
