import { data, save, uid } from './storage.js'
import { $, $$, actions, ic, esc, btn, form, field, card, confirmAction, redraw } from './ui.js'

// カレンダーの色はテーマのアクセントから独立させる。
export const palette = {
  blue: '#267bb2',
  green: '#23895d',
  violet: '#9162c7',
  gold: '#c26b20',
  rose: '#ca517c',
  coral: '#d35147',
  aqua: '#138b91',
  indigo: '#5666bd',
  lemon: '#a98515',
  grey: '#6e6c78',
}
export const customColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
export const colorOK = (value) =>
  typeof value === 'string' && (Object.hasOwn(palette, value) || customColor(value))
export const colorFor = (value) => (customColor(value) ? value : palette[value] || palette.grey)
export function ink(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((c) => parseInt(c, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#111115' : '#fff'
}
const colors = Object.values(palette)
export const swatch = (value) => `<i class="swatch" style="background:${colorFor(value)}"></i>`
function picker(value) {
  const hex = colorFor(value)
  return `<div class="colorline">${colors.map((c, i) => `<button type="button" data-a="chooseColor" aria-label="${['青', '緑', '紫', 'オレンジ', 'ピンク', '赤', '青緑', '藍', '黄', 'グレー'][i]}" aria-pressed="${hex === c}" data-v="${c}" style="background:${c};color:${ink(c)}">${ic('check', 17)}</button>`).join('')}
 <label class="customcolor">${ic('plus', 18)}<input type="color" name="color" aria-label="好きな色を選ぶ" value="${hex}"></label></div>`
}
function syncColors(f) {
  const color = f.elements.color.value
  for (const b of $$('[data-a="chooseColor"]', f)) b.setAttribute('aria-pressed', b.dataset.v === color)
  $('.customcolor', f).style.borderColor = color
  $('.customcolor', f).style.color = color
}
actions.chooseColor = (c, b) => {
  const f = b.form
  f.elements.color.value = c
  f.elements.color.dispatchEvent(new Event('input'))
}
function checkName(name, id) {
  if (!name) throw Error('ジャンル名を入力してください。')
  if (data.genres.some((g) => g.id !== id && g.title.normalize('NFKC') === name.normalize('NFKC')))
    throw Error('同じ名前のジャンルがあります。')
}
export function genreField(e) {
  const id = e.genreId || ''
  return `<div class="genreBlock">
 <button class="genreSummary row" type="button" aria-expanded="false" data-a="genreOpen"><span>ジャンル</span><b></b>${ic('chevron-down', 17, 'muted')}</button>
 <div class="genreList" hidden><div class="genreOptions">
 ${[['', '指定なし', e.color || 'blue'], ...data.genres.map((g) => [g.id, g.title, g.color]), ['new', '新しいジャンルを作成', '']].map(([key, name, color]) => `<label class="genreChoice"><input type="radio" name="genre" value="${key}" ${key === id ? 'checked' : ''}>${color ? swatch(color) : ic('plus', 18)}<span>${esc(name)}</span>${ic('check', 17)}</label>`).join('')}
 </div><div class="makeGenre">${field('ジャンル名', 'genreTitle', '', 'text', 'placeholder="例　授業、バイト、趣味" maxlength="60"')}</div>
 <div class="pickColor">${picker(e.color || 'blue')}</div>
 <small>新しく作ったジャンルは予定と一緒に保存されます。</small></div></div>`
}
actions.genreOpen = (_, b) => {
  const list = $('.genreList', b.form)
  list.hidden = !list.hidden
  b.setAttribute('aria-expanded', !list.hidden)
}
export function bindGenres(f) {
  const el = f.elements
  function sync() {
    const key = el.genre.value,
      g = data.genres.find((x) => x.id === key)
    const creating = key === 'new'
    $('.makeGenre', f).hidden = !creating
    $('.pickColor', f).hidden = !!g
    $('.genreSummary b', f).innerHTML =
      swatch(g?.color || el.color.value) +
      esc(g?.title || (creating ? el.genreTitle.value || '新規作成' : '指定なし'))
    syncColors(f)
  }
  for (const radio of $$('[name="genre"]', f))
    radio.onchange = () => {
      sync()
      if (radio.value === 'new') el.genreTitle.focus()
      else if (radio.value) actions.genreOpen('', $('.genreSummary', f))
    }
  el.genreTitle.oninput = el.color.oninput = sync
  sync()
}
export function eventGenre(v) {
  let genre = data.genres.find((g) => g.id === v.genre)
  const create = v.genre === 'new'
  if (create) {
    checkName(v.genreTitle)
    genre = { id: uid(), title: v.genreTitle, color: v.color }
  }
  return {
    create: create ? genre : null,
    genreId: genre?.id || '',
    cat: genre?.title || '',
    color: genre?.color || v.color,
  }
}
export function genres() {
  return card(
    '予定のジャンル',
    data.genres
      .map(
        (g) =>
          `<button type="button" class="item" data-a="genreEdit" data-v="${g.id}">${swatch(g.color)}<span class="grow">${esc(g.title)}</span>${ic('pencil', 16, 'muted')}</button>`,
      )
      .join('') || '<p class="empty">ジャンルを作ると、予定を色で見分けられます。</p>',
    btn('genreEdit', '追加', 'plus'),
  )
}
actions.genreEdit = (id) => {
  const entry = data.genres.find((g) => g.id === id)
  form(
    id ? 'ジャンルを編集' : 'ジャンルを追加',
    field('ジャンル名', 'title', entry?.title, 'text', 'required autofocus maxlength="60"') +
      picker(entry?.color || colors[data.genres.length % colors.length]),
    async (v) => {
      checkName(v.title, id)
      await save((s) => {
        if (!id) s.genres.push({ ...v, id: uid() })
        else {
          Object.assign(
            s.genres.find((g) => g.id === id),
            v,
          )
          for (const e of s.events) if (e.genreId === id) Object.assign(e, { cat: v.title, color: v.color })
        }
      })
      redraw()
    },
    {
      setup(f) {
        f.elements.color.oninput = () => syncColors(f)
        syncColors(f)
      },
      del: id
        ? () =>
            confirmAction(
              'ジャンルを削除',
              'このジャンルの予定と色は残り、ジャンルの指定だけが外れます。',
              '削除',
              async () => {
                await save((s) => {
                  s.genres = s.genres.filter((g) => g.id !== id)
                  for (const e of s.events) if (e.genreId === id) Object.assign(e, { cat: '', genreId: '' })
                })
                redraw()
              },
            )
        : null,
    },
  )
}
