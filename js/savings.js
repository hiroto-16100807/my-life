import { data, save, put, remove } from './storage.js'
import { today, day, month, add, money, byDate } from './dates.js'
import { purchase, cheer } from './messages.js'
import {
  actions,
  ic,
  btn,
  esc,
  form,
  field,
  titleField,
  area,
  sheet,
  homeCard,
  card,
  empty,
  confirmAction,
  redraw,
} from './ui.js'
const sum = (xs) => xs.reduce((n, x) => n + x.amount, 0)
function afford(n) {
  const option = purchase(n, Math.max(0, data.savings.length - 1))
  return option
    ? `<p class="afford">${ic('wallet', 17)}<span>${esc(option.name)} <small>（目安 ${option.price.toLocaleString('ja-JP')}円）</small></span></p>`
    : '<p class="sub">節約額で買えるものを、ここに表示します。</p>'
}
function celebrate(amount) {
  const n = sum(data.savings)
  const message = cheer(n, n - amount, data.settings.goal)
  sheet(
    '今日の節約',
    `<div class="reward">
   <div class="rewardpic"><img src="./icons/save.svg" alt="">${Array.from({ length: 12 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
   <strong>＋${money(amount)}</strong>
   <b>節約できました！</b>
   <p>${message}</p><small>これまでの合計　${money(n)}</small>
   </div>${btn('close', '閉じる', '', '', 'primary wide')}`,
    'rewardSheet',
  )
}
function goal(n) {
  const aim = data.settings.goal
  if (!aim) return ''
  return `<div class="row"><small>目標 ${money(aim)}</small><b class="green">${n >= aim ? '達成' : Math.floor((100 * n) / aim) + '%'}</b></div><progress value="${Math.min(n, aim)}" max="${aim}"></progress>`
}
export function savingCard() {
  const n = sum(data.savings)
  return homeCard(
    'savings',
    `<span>${ic('piggy-bank', 21, 'green')}我慢リスト</span>`,
    `<div class="saved"><span>これまでに節約できた金額</span><strong>${money(n)}</strong></div>${goal(n)}${afford(n)}`,
    'saving',
  )
}
export function savings() {
  const all = data.savings,
    total = sum(all),
    d = today(),
    monday = add(d, -((day(d) + 6) % 7))
  const stats = [
    ['今日', d],
    ['今週', monday],
    ['今月', month(d)],
  ]
    .map(
      ([title, start]) =>
        `<div>${title}<strong>${money(sum(all.filter((x) => x.date >= start && x.date <= d)))}</strong></div>`,
    )
    .join('')
  const list = [...all].sort(byDate)
  return (
    card(
      '累計節約金額',
      `<strong class="total">${money(total)}</strong>${goal(total)}${afford(total)}<div class="stats">${stats}</div>`,
      `<small>合計 ${all.length} 回</small>`,
    ) +
    btn('savingEdit', '我慢したことを追加', 'plus', '', 'primary wide') +
    card(
      '記録一覧',
      list
        .map(
          (x) =>
            `<button class="item" data-a="savingEdit" data-v="${x.id}"><span class="grow">${esc(x.title)}<small>${x.date}</small></span><b class="green">${money(x.amount)}</b>${ic('pencil', 15, 'muted')}</button>`,
        )
        .join('') || empty('まだ記録がありません'),
    )
  )
}
actions.savingEdit = (id) => {
  const x = data.savings.find((s) => s.id === id) || {}
  form(
    id ? '記録を編集' : '我慢したことを追加',
    titleField('我慢したこと・買わなかったもの', x.title) +
      field(
        '金額（円）',
        'amount',
        x.amount,
        'number',
        'inputmode="numeric" min="1" max="999999999" step="1" required',
      ) +
      field('日付', 'date', x.date || today(), 'date', 'required') +
      area('メモ（任意）', x.memo),
    async (v) => {
      if (v.date > today()) throw Error('今日までの日付を選んでください。')
      await save((s) => put(s, 'savings', { ...v, id, cat: x.cat || '', amount: +v.amount }))
      redraw()
      if (!id) celebrate(+v.amount)
    },
    {
      del: id
        ? () =>
            confirmAction(
              '記録を削除',
              `「${x.title}」を削除して金額を再計算しますか？`,
              '削除',
              async () => {
                await save((s) => remove(s, 'savings', id))
                redraw()
              },
            )
        : null,
    },
  )
}
