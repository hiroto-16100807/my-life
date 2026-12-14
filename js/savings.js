import { data, save, put, remove } from './storage.js'
import { today, day, month, add, md, money, byDate } from './dates.js'
import { motivate } from './messages.js'
import {
  $,
  actions,
  ic,
  btn,
  ib,
  esc,
  form,
  field,
  select,
  titleField,
  catMemo,
  both,
  homeCard,
  card,
  empty,
  confirmAction,
  redraw,
  toast,
} from './ui.js'
const sum = (xs) => xs.reduce((n, x) => n + x.amount, 0)
let from = '',
  to = '',
  category = ''
const message = (n) => motivate(n, data.savings.length + day(today()))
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
    `<div class="saved"><span>これまでに節約できた金額</span><strong>${money(n)}</strong></div>${goal(n)}<p class="sub">${esc(message(n))}</p>`,
    'saving',
  )
}
function chart(items) {
  const base = to || today()
  const months = Array.from({ length: 6 }, (_, i) => month(base, i - 5).slice(0, 7))
  const values = months.map((m) => sum(items.filter((x) => x.date.startsWith(m))))
  const max = Math.max(1, ...values)
  return `<small>${months[0].replace('-', '年')}月 〜 ${months[5].replace('-', '年')}月（円）</small><div class="bars">${months.map((m, i) => `<div><span>${values[i].toLocaleString()}</span><i style="height:${1 + (72 * values[i]) / max}px"></i>${+m.slice(-2)}月</div>`).join('')}</div>`
}
const cat = (x) => x.cat || '未分類'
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
  const list = all
    .filter((x) => (!category || cat(x) === category) && (!from || x.date >= from) && (!to || x.date <= to))
    .sort(byDate)
  const cats = Array.from(new Set(all.map(cat)))
  const filter =
    both(field('開始日', 'from', from, 'date'), field('終了日', 'to', to, 'date')) +
    select('カテゴリー', 'category', category, [['', 'すべて'], ...cats.map((c) => [c, c])])
  return (
    card(
      '累計節約金額',
      `<strong class="total">${money(total)}</strong>${goal(total)}<p class="sub">${esc(message(total))}</p><div class="stats">${stats}</div>`,
      `<small>合計 ${all.length} 回</small>`,
    ) +
    btn('savingEdit', '我慢したことを追加', 'plus', '', 'primary wide') +
    card(
      '絞り込み',
      `<div class="fields" id="filters">${filter}</div>`,
      btn('clearFilter', '解除', '', '', 'plain'),
    ) +
    card('月ごとの推移', chart(list)) +
    card(
      'カテゴリー別',
      cats
        .filter((c) => list.some((x) => cat(x) === c))
        .map(
          (c) =>
            `<div class="row line"><span>${esc(c)}</span><b>${money(sum(list.filter((x) => cat(x) === c)))}</b></div>`,
        )
        .join('') || empty('対象の記録はありません'),
    ) +
    card(
      '記録一覧',
      list
        .map(
          (x) =>
            `<button class="item" data-a="savingEdit" data-v="${x.id}"><span class="grow">${esc(x.title)}<small>${x.date}　${esc(cat(x))}</small></span><b class="green">${money(x.amount)}</b>${ic('pencil', 15, 'muted')}</button>`,
        )
        .join('') || empty('対象の記録はありません'),
      `<small>${list.length}件　${money(sum(list))}</small>`,
    )
  )
}
export function bindSavings() {
  $('#filters').onchange = () => {
    from = $('[name="from"]').value
    to = $('[name="to"]').value
    category = $('[name="category"]').value
    if (to && from > to) {
      toast('開始日と終了日をご確認ください。')
      return
    }
    redraw()
  }
}
actions.clearFilter = () => {
  category = from = to = ''
  redraw()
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
      catMemo(x),
    async (v) => {
      if (v.date > today()) throw Error('今日までの日付を選んでください。')
      await save((s) => put(s, 'savings', { ...v, id, amount: +v.amount }))
      actions.clearFilter()
      if (!id) toast(money(+v.amount) + ' を節約しました。' + message(sum(data.savings)))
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
                actions.clearFilter()
              },
            )
        : null,
    },
  )
}
