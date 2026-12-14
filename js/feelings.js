import { data, save, put, remove } from './storage.js'
import { jst } from './dates.js'
import { support } from './messages.js'
import {
  $,
  actions,
  ic,
  btn,
  esc,
  form,
  field,
  area,
  select,
  titleField,
  homeCard,
  card,
  empty,
  confirmAction,
  redraw,
  sheet,
  segment,
  arrow,
  close,
} from './ui.js'

let archive = 'open',
  query = ''
export function feelingCard() {
  return homeCard(
    'feelings',
    `<span>${ic('book-heart', 20, 'violet')}気持ちの整理</span>`,
    '<p class="sub">気になったことを、ここにそっと書き留めて。</p>',
    'feel',
  )
}
const date = (x) => esc(x.when.replace('T', ' '))
const body = (x) => [x.title, x.body, x.cat].join(' ')
const searchText = (x) => [body(x), ...x.recalls.map(body)].join(' ').normalize('NFKC').toLowerCase()
function list() {
  return (
    data.feelings
      .filter(
        (x) =>
          x.archived === (archive === 'archived') &&
          searchText(x).includes(query.normalize('NFKC').toLowerCase()),
      )
      .sort((a, b) => b.updated - a.updated)
      .map(
        (x) =>
          `<button class="item" data-a="feelingView" data-v="${x.id}"><span class="grow"><span class="cut">${esc(x.title)}</span><small>${date(x)}　${esc(x.cat)}</small></span>${arrow}</button>`,
      )
      .join('') ||
    empty(
      query
        ? '一致する記録はありません'
        : archive === 'open'
          ? '必要なときに、いつでも書けます。'
          : '整理できた記録をここに移せます。',
    )
  )
}
export function feelings() {
  return (
    card(
      `${ic('book-heart', 20, 'violet')} 気持ちの整理`,
      `<p class="copy">思い浮かんだことを、自分の言葉で。書いた内容はこの端末に保存されます。</p>${btn('feelingEdit', '記録する', 'plus', '', 'primary wide')}`,
    ) +
    card(
      '過去の記録',
      segment(
        'archiveTab',
        [
          ['open', '記録'],
          ['archived', 'アーカイブ'],
        ],
        archive,
      ) +
        field('', 'query', query, 'search', 'placeholder="記録を検索" aria-label="記録を検索"') +
        `<div id="records">${list()}</div>`,
    )
  )
}
export function bindFeelings() {
  $('[name=query]').oninput = (e) => {
    query = e.target.value
    $('#records').innerHTML = list()
  }
}
const find = (id) => data.feelings.find((x) => x.id === id)
function score(a, b) {
  const norm = (t) =>
    t
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s。、！？]/g, '')
  const grams = (t) => new Set([...t].slice(0, -1).map((_, i) => t.slice(i, i + 2)))
  const x = norm(a),
    y = norm(b)
  if (!x || !y) return 0
  if (x === y) return 1
  if (Math.min(x.length, y.length) > 1 && (x.includes(y) || y.includes(x))) return 0.8
  const A = grams(x),
    B = grams(y)
  return (2 * [...A].filter((k) => B.has(k)).length) / (A.size + B.size || 1)
}
function view(id) {
  const x = find(id)
  const info = (r) =>
    `<small>${date(r)}　${esc(r.cat)} ${r.level ? '・ 強さ ' + r.level + '/5' : ''}</small><p class="copy">${esc(r.body)}</p>`
  sheet(
    x.title,
    info(x) +
      `<div class="wrap">${btn('feelingEdit', '編集', 'pencil', id)}${btn('addRecall', '思い出したことを追加', 'plus', id)}
    ${btn('archive', '' + (x.archived ? '元に戻す' : 'アーカイブ'), 'archive', id)}${btn('deleteFeeling', '削除', 'trash-2', id, 'red')}</div>
    <h3>思い出した記録（初回を除く ${x.recalls.length} 回）</h3>` +
      x.recalls
        .map(
          (r, i) =>
            `<div class="line"><strong>${esc(r.title)}</strong>${info(r)}${btn('feelingEdit', '編集', 'pencil', id + '/' + i, 'plain')}${btn('deleteFeeling', '削除', 'trash-2', id + '/' + i, 'red')}</div>`,
        )
        .join(''),
  )
}
function soothe(repeat) {
  const [a, b, c] = support(repeat)
  sheet(
    repeat ? '記録に追加しました' : '書き留めました',
    `<div class="comfort">${ic('heart', 26, 'violet')}<p>${a}</p></div><h3>気分転換に</h3><p>${b}</p><h3>小さな雑学</h3><p>${c}</p>${btn('close', '閉じる', '', '', 'primary wide')}`,
  )
}
function edit(key = '', attach = '') {
  const [id, num] = key.split('/'),
    parent = find(id)
  const x = (num != null ? parent.recalls[+num] : parent) || {}
  const title = attach ? find(attach).title : x.title
  const choices = !id && !attach && data.feelings.length
  form(
    id ? '記録を編集' : attach ? '過去の記録に追加' : '記録する',
    titleField('嫌だったことのタイトル', title) +
      area('具体的な内容', x.body, 'body') +
      (choices ? '<div id="matches"></div>' : '') +
      field('記録日時（日本時間）', 'when', x.when || jst(), 'datetime-local', 'required') +
      field('カテゴリー（任意）', 'cat', x.cat, 'text', 'maxlength="60"') +
      select('気持ちの強さ（任意）', 'level', x.level, [
        ['', '指定なし'],
        ['1', '1　弱い'],
        ['2', '2'],
        ['3', '3'],
        ['4', '4'],
        ['5', '5　強い'],
      ]),
    async (v) => {
      const target = attach || v.target
      delete v.target
      await save((s) => {
        if (target) {
          const t = s.feelings.find((y) => y.id === target)
          t.recalls.push(v)
          t.updated = Date.now()
        } else if (num != null) {
          const t = s.feelings.find((y) => y.id === id)
          t.recalls[+num] = v
          t.updated = Date.now()
        } else put(s, 'feelings', { id, ...v, ...(id ? {} : { archived: false, recalls: [] }) })
      })
      redraw()
      if (id) view(id)
      else soothe(!!target)
    },
    {
      setup(f) {
        if (!choices) return
        function suggest() {
          const t = f.elements.title.value,
            b = f.elements.body.value,
            old = f.elements.target?.value || ''
          const sorted = data.feelings
            .map((x) => [x, Math.max(score(t, x.title), score(b, x.body))])
            .sort((a, b) => b[1] - a[1])
          const matches = sorted.filter(([, s]) => s >= 0.24)
          $('#matches', f).innerHTML =
            (matches.length
              ? `<p class="sub">似ている記録　${matches
                  .slice(0, 3)
                  .map(([x]) => esc(x.title))
                  .join('、')}</p>`
              : '') +
            select('登録先', 'target', old, [
              ['', '新しい出来事として登録'],
              ...sorted.map(([x, s]) => [
                x.id,
                (s >= 0.24 ? '候補 ・ ' : '') +
                  '過去の記録に追加　' +
                  x.title +
                  '（' +
                  x.when.slice(0, 10) +
                  '）',
              ]),
            ])
        }
        f.elements.title.oninput = f.elements.body.oninput = suggest
        suggest()
      },
    },
  )
}
Object.assign(actions, {
  archiveTab(v) {
    archive = v
    redraw()
  },
  feelingView: view,
  feelingEdit: (v) => edit(v),
  addRecall: (id) => edit('', id),
  async archive(id) {
    await save((s) => put(s, 'feelings', { id, archived: !find(id).archived }))
    close()
    redraw()
  },
  deleteFeeling(v) {
    const [id, num] = v.split('/')
    confirmAction(
      '記録を削除',
      num != null ? 'この追記を削除しますか？' : '関連する追記を含め、削除しますか？',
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
