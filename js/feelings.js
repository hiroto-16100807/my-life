import { data, save, remove, uid } from './storage.js'
import { today } from './dates.js'
import { support } from './messages.js'
import { summarize, isSimilar } from './reflection.js'
import {
  actions,
  ic,
  btn,
  esc,
  form,
  field,
  area,
  homeCard,
  card,
  empty,
  confirmAction,
  redraw,
  sheet,
  arrow,
} from './ui.js'
export function feelingCard() {
  return homeCard(
    'feelings',
    `<span>${ic('book-heart', 20, 'violet')}気持ちの整理</span>`,
    '<p class="sub">気になったことを、ここにそっと書き留めて。</p>' +
      btn('feelingEdit', '記録する', 'plus', '', 'quick'),
    'feel',
  )
}
const date = (x) => esc(x.when.slice(0, 10).replaceAll('-', '/'))
const find = (id) => data.feelings.find((x) => x.id === id)
function list() {
  // 旧版でアーカイブした記録や過去の追記も消さずに一つの一覧に出す。
  return (
    data.feelings
      .slice()
      .reverse()
      .sort((a, b) => b.when.slice(0, 10).localeCompare(a.when.slice(0, 10)))
      .map(
        (x) =>
          `<button class="item" data-a="feelingView" data-v="${x.id}"><span class="grow"><span class="cut">${esc(x.title || x.summary)}</span><small>${date(x)}</small></span>${arrow}</button>`,
      )
      .join('') || empty('必要なときに、いつでも書けます。')
  )
}
export function feelings() {
  return (
    card(
      `${ic('book-heart', 20, 'violet')} 気持ちの整理`,
      `<p class="copy">思い浮かんだことを、自分の言葉で。要約と過去の記録との比較は、この端末内で行います。</p>${btn('feelingEdit', '記録する', 'plus', '', 'primary wide')}`,
    ) + card('記録', `<div id="records">${list()}</div>`)
  )
}
function view(id) {
  const x = find(id)
  const info = (r) =>
    `<small>${date(r)}</small>${r.summary && r.summary !== r.body && r.summary !== r.title ? `<div class="recap"><small>要約</small><p>${esc(r.summary)}</p></div>` : ''}<p class="copy">${esc(r.body)}</p>`
  sheet(
    x.title || '記録',
    info(x) +
      `<div class="wrap">${btn('feelingEdit', '編集', 'pencil', id)}${btn('deleteFeeling', '削除', 'trash-2', id, 'red')}</div>` +
      (x.recalls.length
        ? `<h3>以前の追記（${x.recalls.length} 回）</h3>` +
          x.recalls
            .map(
              (r, i) =>
                `<div class="line"><strong>${esc(r.title)}</strong>${info(r)}${btn('feelingEdit', '編集', 'pencil', id + '/' + i, 'plain')}${btn('deleteFeeling', '削除', 'trash-2', id + '/' + i, 'red')}</div>`,
            )
            .join('')
        : ''),
  )
}
function soothe(similar) {
  const [a, b, c] = support(similar)
  sheet(
    similar ? '似たような記録がありました' : '書き留めました',
    `<div class="comfort">${ic('heart', 26, 'violet')}<p>${a}</p></div><h3>気分転換に</h3><p>${b}</p><h3>小さな雑学</h3><p>${c}</p>${btn('close', '閉じる', '', '', 'primary wide')}`,
  )
}
function edit(key = '') {
  const [id, num] = key.split('/'),
    parent = find(id),
    x = (num != null ? parent.recalls[+num] : parent) || {}
  form(
    id ? '記録を編集' : '記録する',
    field(
      'タイトル（任意）',
      'title',
      x.title,
      'text',
      'maxlength="180" placeholder="空欄なら本文から要約"',
    ) + area('具体的な内容', x.body, 'body'),
    async (v, fd, f) => {
      if (!v.title && !v.body.trim()) throw Error('タイトルか内容を入力してください。')
      const submit = f.querySelector('[type=submit]')
      submit.textContent = '整理中…'
      try {
        const summary = await summarize(v.body, v.title)
        if (!f.isConnected || !f.closest('dialog[open]')) return false
        const item = { ...v, summary, when: x.when || today() }
        const similar =
          !id &&
          isSimilar(
            item,
            data.feelings.flatMap((y) => [y, ...y.recalls]),
          )
        const stamp = Date.parse(item.when.slice(0, 10) + 'T00:00:00+09:00')
        await save((s) => {
          if (!id) s.feelings.push({ ...item, id: uid(), recalls: [], created: stamp, updated: stamp })
          else {
            const old = s.feelings.find((y) => y.id === id)
            Object.assign(num != null ? old.recalls[+num] : old, item)
            old.updated = Date.parse(today() + 'T00:00:00+09:00')
          }
        })
        redraw()
        if (id) view(id)
        else soothe(similar)
      } finally {
        submit.textContent = '保存'
      }
    },
  )
}
Object.assign(actions, {
  feelingView: view,
  feelingEdit: edit,
  deleteFeeling(v) {
    const [id, num] = v.split('/')
    confirmAction(
      '記録を削除',
      num != null
        ? 'この追記を削除しますか？'
        : find(id).recalls.length
          ? '以前の追記を含めて削除しますか？'
          : 'この記録を削除しますか？',
      '削除',
      async () => {
        await save((s) => {
          if (num == null) remove(s, 'feelings', id)
          else s.feelings.find((x) => x.id === id).recalls.splice(+num, 1)
        })
        redraw()
        if (num != null) view(id)
      },
    )
  },
})
