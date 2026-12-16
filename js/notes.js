import { data, save, uid, copy, remove, put, readImage } from './storage.js'
import { stamp } from './dates.js'
import {
  $,
  $$,
  actions,
  btn,
  ib,
  ic,
  esc,
  form,
  field,
  select,
  titleField,
  both,
  homeCard,
  card,
  empty,
  confirmAction,
  redraw,
  go,
  param,
  route,
  close,
  sheet,
  arrow,
  toast,
  safeLink,
  external,
  errorText,
} from './ui.js'
const text = (value) => ({ type: 'text', value })
const linkRE = /https?:\/\/[^\s<>"'「」『』。、，）！？”]+/gi
const links = (s) => Array.from(s.matchAll(linkRE), (m) => m[0]).filter(safeLink)
const file = (id) => data.files.find((f) => f.id === id)
const folder = (id) => data.folders.find((f) => f.id === id)
const here = () => folder(param())?.id || ''
const path = (id) => {
  const names = []
  for (let x = folder(id); x; x = folder(x.parent)) names.unshift(x.title)
  return names.join(' / ')
}
export function within(parent, id, folders = data.folders) {
  const seen = new Set()
  while (parent) {
    if (seen.has(parent) || parent === id) return true
    seen.add(parent)
    parent = folders.find((x) => x.id === parent)?.parent
  }
  return false
}
const pathOptions = (exclude) => [
  ['', 'メモ直下'],
  ...data.folders
    .filter((x) => !exclude || !within(x.id, exclude))
    .map((x) => [x.id, path(x.id)])
    .sort((a, b) => a[1].localeCompare(b[1], 'ja')),
]
const parentSelect = (parent, id) => select('保存先', 'parent', parent, pathOptions(id))
const content = (x) => x.blocks.map((b) => b.value || b.name || b.url || '').join(' ')
const icon = (x) => (x.blocks ? 'file-text' : 'folder')
const named = (x) => x.title || '無題のメモ'
const newest = (a, b) => b.updated - a.updated
let query = '',
  sort = 'updated',
  stars = false
export function notesCard() {
  const recent = [...data.files, ...data.folders].sort(newest).slice(0, 2)
  return homeCard(
    'notes',
    `<span>${ic('folder', 21, 'gold')}メモ</span>`,
    `<div class="row noteCounts"><p class="sub">フォルダ ${data.folders.length} 件　・　ファイル ${data.files.length} 件</p>
      ${recent.length ? btn('newFile', '作成', 'plus', '', 'quick', 'aria-label="メモを作成"') : ''}</div>` +
      (recent.length
        ? recent
            .map(
              (x) =>
                `<span class="recent">${ic(icon(x), 15)}<span class="cut">${esc(named(x))}</span><small>${stamp(x.updated).slice(5)}</small></span>`,
            )
            .join('')
        : btn('newFile', 'メモを作成', 'plus', '', 'quick')),
    'notes',
  )
}
function rows() {
  const match = (x) =>
    (!stars || x.star) &&
    (query
      ? (named(x) + ' ' + (x.blocks ? content(x) + ' ' + x.blocks.map((b) => b.url || '').join(' ') : ''))
          .toLowerCase()
          .includes(query.toLowerCase())
      : stars || x.parent === here())
  const ordered = (xs) =>
    xs
      .filter(match)
      .sort((a, b) => (sort === 'title' ? named(a).localeCompare(named(b), 'ja') : b[sort] - a[sort]))
  return (
    [...ordered(data.folders), ...ordered(data.files)]
      .map((x) => {
        const isFile = !!x.blocks
        const media = isFile
          ? (x.blocks.some((b) => b.type === 'image') ? ic('image', 14) : '') +
            (x.blocks.some((b) => b.type === 'link' || (b.type === 'text' && links(b.value).length))
              ? ic('link', 14)
              : '')
          : ''
        return `<div class="row noteitem"><button class="item" data-a="openNote" data-v="${x.id}">${ic(icon(x), 21, isFile ? 'blue' : 'gold')}
      <span class="grow"><b class="cut">${esc(named(x))}</b><small>${stamp(x.updated)} ${media}</small>
      ${query || stars ? `<small class="cut">${esc(path(x.parent) || 'メモ直下')}</small>` : ''}
      ${isFile ? `<span class="muted cut">${esc(content(x).slice(0, 120))}</span>` : ''}</span></button>
      ${isFile ? ib('star', 'star', x.star ? 'お気に入りを解除' : 'お気に入り', x.id, x.star ? 'gold fill' : 'muted') : ''}
      ${ib('noteMenu', 'ellipsis', '名前変更・移動・削除', x.id)}</div>`
      })
      .join('') ||
    empty(query || stars ? '該当する項目はありません' : 'この場所にフォルダやメモを作成できます。')
  )
}
export function notes() {
  const current = folder(here())
  return card(
    `${ic('folder-open', 20, 'gold')} ${esc(current?.title || 'すべてのメモ')}`,
    (current ? `<small>${esc(path(current.id))}</small>` : '') +
      both(
        btn('newFolder', 'フォルダ作成', 'folder-plus'),
        btn('newFile', 'ファイル作成', 'file-plus-2', '', 'primary'),
      ) +
      field(
        '',
        'query',
        query,
        'search',
        'placeholder="全フォルダのタイトル・本文を検索" aria-label="メモを検索"',
      ) +
      `<div class="row inset">${select(
        '',
        'order',
        sort,
        [
          ['updated', '更新日時順'],
          ['created', '作成日時順'],
          ['title', '名前順'],
        ],
        'aria-label="並べ替え"',
      )}
   ${btn('stars', 'お気に入り', 'star', '', stars ? 'soft gold fill' : 'plain', `aria-pressed="${stars}"`)}</div><div id="noteRows">${rows()}</div>`,
    current ? ib('openNote', 'arrow-up', '前のフォルダ', current.parent) : '',
  )
}
export function bindNotes() {
  $('[name=query]').oninput = (e) => {
    query = e.target.value
    $('#noteRows').innerHTML = rows()
  }
  $('[name=order]').onchange = (e) => {
    sort = e.target.value
    $('#noteRows').innerHTML = rows()
  }
}
function editItem(id, isFile) {
  const x = (isFile ? file(id) : folder(id)) || { parent: here() }
  const noun = isFile ? 'ファイル' : 'フォルダ'
  form(
    noun + (id ? 'の名前・移動' : '作成'),
    titleField(noun + '名', x.title) + parentSelect(x.parent, isFile ? '' : id),
    async (v) => {
      if (!isFile && id && within(v.parent, id)) throw Error('このフォルダには移動できません。')
      const key = id || uid()
      await save((s) => {
        if (!id) {
          const item = { ...v, id: key, created: Date.now(), updated: Date.now() }
          if (isFile) s.files.push({ ...item, blocks: [text('')], star: false })
          else s.folders.push(item)
        } else put(s, isFile ? 'files' : 'folders', { id, ...v })
      })
      query = ''
      stars = false
      if (isFile && !id) go('editor/' + key)
      else redraw()
    },
    { button: id ? '保存' : '作成' },
  )
}
function menu(id) {
  const isFile = !!file(id),
    x = file(id) || folder(id)
  sheet(
    named(x),
    `<div class="menu">${btn(isFile ? 'fileMeta' : 'folderMeta', '名前の変更・移動', 'folder-input', id, 'item')}
    ${isFile ? btn('duplicate', '複製', 'copy', id, 'item') : ''}${btn('deleteNote', '削除', 'trash-2', id, 'item red')}</div>`,
  )
}
Object.assign(actions, {
  openNote(id) {
    query = ''
    stars = false
    go(file(id) ? 'editor/' + id : id ? 'notes/' + id : 'notes')
  },
  stars() {
    stars = !stars
    redraw()
  },
  newFolder: () => editItem('', false),
  newFile: () => editItem('', true),
  folderMeta: (id) => editItem(id, false),
  fileMeta: (id) => editItem(id, true),
  noteMenu: menu,
  async star(id) {
    await save((s) => put(s, 'files', { id, star: !file(id).star }))
    redraw()
  },
  async duplicate(id) {
    const x = file(id)
    await save((s) => put(s, 'files', { ...copy(x), id: undefined, title: named(x) + ' のコピー' }))
    close()
    redraw()
    toast('同じ場所に複製しました。')
  },
  deleteNote(id) {
    const f = folder(id)
    const ids = data.folders.filter((x) => within(x.id, id)).map((x) => x.id)
    const count = data.files.filter((x) => ids.includes(x.parent)).length
    confirmAction(
      f ? 'フォルダごと削除' : 'メモを削除',
      f
        ? `「${f.title}」と内部の全フォルダ、ファイル ${count} 件とその画像を削除します。元に戻せません。`
        : `「${named(file(id))}」と含まれる画像を削除しますか？`,
      '削除',
      async () => {
        await save((s) => {
          if (f) {
            s.folders = s.folders.filter((x) => !ids.includes(x.id))
            s.files = s.files.filter((x) => !ids.includes(x.parent))
          } else remove(s, 'files', id)
        })
        redraw()
      },
    )
  },
})

// 画像は本文の参照 ID と分離。プレビュー用 URL は編集中だけ保持する。
let draft,
  version = 0,
  written = 0,
  pending = new Map(),
  cursor,
  preview = false,
  timer,
  writing,
  urls = new Map(),
  failure
export const editing = () => !!draft
export const dirty = () => !!draft && version !== written
function release() {
  for (const url of urls.values()) URL.revokeObjectURL(url)
  urls.clear()
}
export function leaveEditor() {
  release()
  draft = null
  pending.clear()
  clearTimeout(timer)
  failure = null
}
function status(s) {
  const el = $('#status')
  if (el) el.textContent = s
}
export async function flush() {
  clearTimeout(timer)
  if (writing) await writing
  if (!dirty()) return
  const seq = version,
    snap = copy(draft),
    images = new Map(pending)
  writing = save(
    (s) => {
      if (!s.files.some((x) => x.id === snap.id)) throw Error('このファイルは見つかりません。')
      put(s, 'files', snap)
    },
    { images },
  )
  try {
    await writing
    written = seq
    for (const id of images.keys()) pending.delete(id)
    if (!dirty()) status('保存済み')
    failure = null
  } catch (e) {
    failure = e
    status('保存に失敗しました')
    if ($('#retry')) $('#retry').hidden = false
    throw e
  } finally {
    writing = null
  }
  if (dirty()) return flush()
}
function changed() {
  version++
  status('保存中…')
  clearTimeout(timer)
  timer = setTimeout(() => flush().catch((e) => toast(errorText(e))), 320)
}
function linked(s) {
  let out = '',
    last = 0
  for (const m of s.matchAll(linkRE)) {
    out += esc(s.slice(last, m.index)) + external(m[0])
    last = m.index + m[0].length
  }
  return out + esc(s.slice(last))
}
function block(b, i) {
  if (b.type === 'text') {
    if (preview) return `<div class="prose">${linked(b.value)}</div>`
    return `<textarea class="part" rows="1" data-index="${i}" aria-label="メモ本文 ${i + 1}" placeholder="${i === 0 ? 'ここにメモを入力…' : ''}"></textarea><div class="autolinks"></div>`
  }
  const controls = preview
    ? ''
    : `<div class="tools">${b.type === 'link' ? ib('linkEdit', 'pencil', 'URLを編集', i) : ''}
    ${i > 1 ? ib('moveUp', 'arrow-up', '上へ移動', i) : ''}${i < draft.blocks.length - 2 ? ib('moveDown', 'arrow-down', '下へ移動', i) : ''}${ib('blockDelete', 'trash-2', 'この項目を削除', i, 'red')}</div>`
  return b.type === 'link'
    ? `<div class="linkblock">${ic('link', 17, 'blue')}${external(b.url, b.name)}${controls}</div>`
    : `<figure><button class="picture" data-a="zoom" data-v="${b.id}" aria-label="画像を拡大"><img data-media="${b.id}" alt="メモの画像" loading="lazy"></button>${controls}</figure>`
}
export function editor() {
  if (!draft) {
    const f = file(param())
    if (!f) return card('メモ', empty('ファイルが見つかりません'))
    draft = copy(f)
    written = version = 0
    preview = false
    cursor = null
  }
  return `<section class="card editor">
    <div class="row"><small id="status" role="status">${failure ? '保存に失敗しました' : dirty() ? '保存中…' : '保存済み'}</small>
    <button class="red" id="retry" data-a="retry" ${failure ? '' : 'hidden'}>再試行</button>
    <div class="row">${ib('draftStar', 'star', 'お気に入り', '', draft.star ? 'gold fill' : 'muted')}${btn('preview', preview ? '編集' : 'プレビュー')}</div></div>
    ${preview ? `<h2>${esc(named(draft))}</h2>` : `<input id="noteTitle" aria-label="ファイル名" placeholder="無題のメモ" maxlength="180" value="${esc(draft.title)}">`}
    ${
      preview
        ? `<small>${esc(path(draft.parent) || 'メモ直下')}</small>`
        : `<div class="editorbar">${ib('insertImage', 'image', '画像を追加')}${ib('insertLink', 'link', 'URLを追加')}${parentSelect(draft.parent)}
    <input hidden type="file" id="photos" accept="image/*" multiple></div>`
    }
    <div id="blocks">${draft.blocks.map(block).join('')}</div>
    ${!navigator.onLine ? '<small>オフライン中は外部リンクを開けないことがあります。</small>' : ''}
  </section>`
}
function remember(t) {
  cursor = { i: +t.dataset.index, start: t.selectionStart, end: t.selectionEnd }
}
function grow(t) {
  t.style.height = 'auto'
  t.style.height = t.scrollHeight + 2 + 'px'
}
function chips(t) {
  t.nextElementSibling.innerHTML = links(t.value)
    .map((u) => external(u, new URL(u).hostname + ' ↗'))
    .join(' ')
}
async function loadImage(el) {
  const id = el.dataset.media
  const blob = pending.get(id) || (await readImage(id))
  if (!el.isConnected) return
  if (!blob) {
    el.alt = '画像が見つかりません'
    return
  }
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob))
  el.src = urls.get(id)
}
export function bindEditor() {
  $$('[data-media]').forEach((el) =>
    loadImage(el).catch(() => {
      el.alt = '画像を読み込めません'
    }),
  )
  if (!draft || preview) return
  $('#noteTitle').oninput = (e) => {
    draft.title = e.target.value
    changed()
  }
  $('[name=parent]').onchange = (e) => {
    draft.parent = e.target.value
    changed()
  }
  $('#photos').onchange = (e) => addImages([...e.target.files])
  for (const t of $$('.part')) {
    t.value = draft.blocks[+t.dataset.index].value
    grow(t)
    chips(t)
    t.oninput = () => {
      draft.blocks[+t.dataset.index].value = t.value
      grow(t)
      remember(t)
      chips(t)
      changed()
    }
    t.onselect = t.onclick = t.onblur = t.onkeyup = t.onfocus = () => remember(t)
    t.onpaste = (e) => {
      const images = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'))
      if (images.length) {
        e.preventDefault()
        remember(t)
        addImages(images)
      }
    }
  }
  const el = $('.editor')
  el.ondragover = (e) => e.preventDefault()
  el.ondrop = (e) => {
    e.preventDefault()
    if (e.target.matches('.part')) remember(e.target)
    addImages([...e.dataTransfer.files])
  }
}
function refreshEditor() {
  changed()
  redraw()
}
function insert(items) {
  if (!items.length) return
  const blocks = draft.blocks
  const i = cursor?.i ?? blocks.length - 1
  const value = blocks[i].value
  const start = cursor?.start ?? value.length,
    end = cursor?.end ?? start
  const next = [text(value.slice(0, start))]
  for (const item of items) next.push(item, text(''))
  next.at(-1).value = value.slice(end)
  blocks.splice(i, 1, ...next)
  // 次の挿入位置だけを保持し、キーボードは入力欄をタップしたときに開く。
  cursor = { i: i + next.length - 1, start: 0, end: 0 }
  refreshEditor()
}
export function imageOK(blob) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif|avif|heic|heif|bmp)$/i.test(blob.type))
      return reject(Error('未対応の画像形式です。PNG や JPEG をお試しください。'))
    const img = new Image(),
      url = URL.createObjectURL(blob)
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve()
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(Error('この端末で画像を読み込めません。PNG や JPEG をお試しください。'))
    }
    img.src = url
  })
}
async function addImages(files) {
  const target = draft,
    items = []
  try {
    for (const f of files) {
      await imageOK(f)
      if (target !== draft) return
      const id = uid()
      pending.set(id, f.slice(0, f.size, f.type))
      items.push({ type: 'image', id })
    }
  } catch (e) {
    toast(errorText(e))
  }
  if (target === draft) insert(items)
}
function linkForm(i) {
  const b = draft.blocks[i] || {}
  form(
    'URL' + (b.url ? 'を編集' : 'を追加'),
    field('URL', 'url', b.url, 'url', 'required placeholder="https://"') +
      field('表示名（任意）', 'name', b.name),
    (v) => {
      if (!safeLink(v.url)) throw Error('http または https のURLを入力してください。')
      const link = { type: 'link', ...v }
      close()
      if (b.url) {
        draft.blocks[i] = link
        refreshEditor()
      } else insert([link])
    },
  )
}
function move(i, step) {
  const b = draft.blocks,
    j = i + step * 2
  if (j < 1 || j >= b.length - 1) return
  ;[b[i], b[j]] = [b[j], b[i]]
  cursor = null
  refreshEditor()
}
Object.assign(actions, {
  preview() {
    preview = !preview
    redraw()
  },
  draftStar() {
    draft.star = !draft.star
    refreshEditor()
  },
  async retry() {
    await flush()
    redraw()
  },
  insertLink: () => linkForm(-1),
  linkEdit: (i) => linkForm(+i),
  insertImage: () => $('#photos').click(),
  moveUp: (i) => move(+i, -1),
  moveDown: (i) => move(+i, 1),
  zoom(id) {
    if (urls.has(id))
      sheet(
        '画像',
        `<button class="fullimg" data-a="zoomToggle"><img src="${urls.get(id)}" alt="拡大画像"></button>`,
        'viewer',
      )
  },
  zoomToggle(v, el) {
    el.classList.toggle('actual')
  },
  blockDelete(v) {
    const i = +v
    confirmAction('項目を削除', 'この項目をメモから削除しますか？', '削除', () => {
      const b = draft.blocks
      const media = b[i].id
      if (media && urls.has(media)) {
        URL.revokeObjectURL(urls.get(media))
        urls.delete(media)
      }
      b.splice(i - 1, 3, text(b[i - 1].value + b[i + 1].value))
      cursor = null
      refreshEditor()
    })
  },
})
