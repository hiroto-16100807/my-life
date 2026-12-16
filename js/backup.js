import { save, snapshot, imageIDs, migrate } from './storage.js'
import { dateOK, timeOK, jst, stamp } from './dates.js'
import { within, imageOK } from './notes.js'
import { validWeather, stopWeather } from './weather.js'
import { $, actions, confirmAction, field, sheet, safeLink } from './ui.js'

const format = 'MyLife-v3'
const check = (value) => {
  if (!value) throw Error('形式や内容が正しくないか、ファイルが破損しています。')
}
const isId = (x) => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x)
const count = (n) => Number.isSafeInteger(n) && n >= 0
const ts = (n) => count(n) && n < 253402268400000
const str = (x) => typeof x === 'string'
const bool = (x) => typeof x === 'boolean'
const txt = (obj, ...keys) => keys.every((k) => str(obj[k]))
const idDate = (x) => isId(x.id) && ts(x.created) && ts(x.updated) && str(x.title)
const when = (v) => str(v) && v[10] === 'T' && dateOK(v.slice(0, 10)) && timeOK(v.slice(11))
const cat = (x) => txt(x, 'memo', 'cat')
const place = (x) =>
  txt(x, 'name', 'area') &&
  Number.isFinite(x.lat) &&
  Math.abs(x.lat) <= 90 &&
  Number.isFinite(x.lon) &&
  Math.abs(x.lon) <= 180
const oneOf = (v, ...opts) => opts.includes(v)
const moment = (x) =>
  txt(x, 'title', 'body') && (x.summary === undefined || str(x.summary)) && (dateOK(x.when) || when(x.when))
const time = (v) => v === '' || timeOK(v)
const date = (v) => v === '' || dateOK(v)

// 旧版の予定は復元・再出力するだけでカレンダーに展開しない。
const colorOK = (value) =>
  str(value) && /^(?:blue|green|violet|gold|rose|coral|aqua|indigo|lemon|grey|#[0-9a-f]{6})$/i.test(value)
function validExtra(e) {
  if (e.location !== undefined && !str(e.location)) return false
  if (
    e.span !== undefined &&
    (!count(e.span) ||
      e.span > 3652058 ||
      Date.parse(e.date) + e.span * 86400000 > Date.parse('9999-12-31'))
  )
    return false
  if (e.repeat === 'custom' && !e.rules?.length) return false
  return (
    e.rules === undefined ||
    (Array.isArray(e.rules) &&
      e.rules.every(
        (rule) => str(rule) && /^(RRULE|EXRULE|RDATE|EXDATE)[:;]/.test(rule) && !/[\r\n]/.test(rule),
      ))
  )
}
export function validate(s) {
  check(s.schema === 3 && count(s.revision))
  const a = s.settings
  check(
    oneOf(a.theme, 'system', 'light', 'dark') &&
      count(a.goal) &&
      ts(a.lastBackup) &&
      bool(a.gps) &&
      place(a.fixed),
  )
  check(s.weather === null || (validWeather(s.weather) && place(s.weather.place)))
  const ids = new Set()
  for (const key of ['events', 'tasks', 'routines', 'savings', 'feelings', 'folders', 'files']) {
    check(Array.isArray(s[key]))
    for (const x of s[key]) {
      check(idDate(x) && !ids.has(x.id))
      ids.add(x.id)
    }
  }
  check(Array.isArray(s.genres))
  for (const g of s.genres) {
    check(isId(g.id) && !ids.has(g.id) && str(g.title) && g.title.trim() && colorOK(g.color))
    ids.add(g.id)
  }
  for (const e of s.events)
    check(
      dateOK(e.date) &&
        bool(e.all) &&
        time(e.start) &&
        time(e.end) &&
        (e.all ? e.start === '' && e.end === '' : e.start && (!e.end || e.span > 0 || e.end > e.start)) &&
        cat(e) &&
        colorOK(e.color) &&
        (e.genreId === '' || s.genres.some((g) => g.id === e.genreId)) &&
        oneOf(e.repeat, 'none', 'daily', 'weekly', 'monthly', 'custom') &&
        validExtra(e) &&
        date(e.until) &&
        (!e.until || e.until >= e.date) &&
        Array.isArray(e.skip) &&
        e.skip.every(dateOK),
    )
  for (const t of s.tasks)
    check(
      date(t.date) &&
        time(t.time) &&
        (!t.time || t.date) &&
        str(t.memo) &&
        ts(t.completed) &&
        oneOf(t.priority, 0, 1, 2, 3),
    )
  for (const r of s.routines)
    check(
      dateOK(r.date) &&
        time(r.time) &&
        str(r.memo) &&
        bool(r.deleted) &&
        oneOf(r.kind, 'daily', 'weekly', 'monthly', 'weekday', 'weekend') &&
        count(r.nth) &&
        r.nth >= 1 &&
        r.nth <= 31 &&
        Array.isArray(r.days) &&
        r.days.every((n) => count(n) && n < 7) &&
        (r.kind !== 'weekly' || r.days.length) &&
        Array.isArray(r.done) &&
        r.done.every(dateOK),
    )
  for (const x of s.savings)
    check(dateOK(x.date) && cat(x) && count(x.amount) && x.amount > 0 && x.amount <= 999999999)
  for (const x of s.feelings)
    check(
      moment(x) &&
        (x.archived == null || bool(x.archived)) &&
        Array.isArray(x.recalls) &&
        x.recalls.every(moment),
    )
  const paths = new Set(s.folders.map((x) => x.id))
  for (const x of [...s.folders, ...s.files])
    check((x.parent === '' || paths.has(x.parent)) && !within(x.parent, x.id, s.folders))
  for (const f of s.files) {
    check(bool(f.star) && Array.isArray(f.blocks) && f.blocks.length % 2 === 1)
    f.blocks.forEach((b, i) =>
      check(
        i % 2 === 0
          ? b.type === 'text' && str(b.value)
          : b.type === 'image'
            ? isId(b.id)
            : b.type === 'link' && txt(b, 'name', 'url') && safeLink(b.url),
      ),
    )
  }
}
const hash = async (bytes) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
const digest = (obj) => hash(new TextEncoder().encode(JSON.stringify(obj)))
function encode(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
export async function makeBackup() {
  const { state, images } = await snapshot()
  validate(state)
  const created = Date.now(),
    media = [],
    parts = []
  state.settings.lastBackup = created
  for (const [id, blob] of images) {
    check(blob instanceof Blob)
    media.push({ id, type: blob.type, size: blob.size, hash: await hash(await blob.arrayBuffer()) })
    if (parts.length) parts.push(',')
    parts.push('"', new Blob([await encode(blob)]), '"')
  }
  const meta = { format, created, state, media }
  const file = new Blob(
    ['{"meta":', JSON.stringify(meta), ',"checksum":"', await digest(meta), '","images":[', ...parts, ']}'],
    { type: 'application/json' },
  )
  return { file, created }
}
export async function readBackup(file) {
  const { meta, checksum, images } = JSON.parse(await file.text())
  check(
    ((meta.format === format && meta.state?.schema === 3) ||
      (meta.format === 'MyLife-v2' && meta.state?.schema === 2) ||
      (meta.format === 'MyLife-v1' && meta.state?.schema === 1)) &&
      ts(meta.created) &&
      checksum === (await digest(meta)),
  )
  delete meta.state.google
  delete meta.state.iphone
  migrate(meta.state)
  validate(meta.state)
  const ids = imageIDs(meta.state),
    all = new Map()
  check(
    Array.isArray(images) &&
      Array.isArray(meta.media) &&
      images.length === ids.size &&
      meta.media.length === ids.size,
  )
  for (const [i, x] of meta.media.entries()) {
    check(ids.has(x.id) && !all.has(x.id) && str(images[i]) && str(x.type))
    const raw = atob(images[i]),
      bytes = new Uint8Array(raw.length)
    for (let j = 0; j < raw.length; j++) bytes[j] = raw.charCodeAt(j)
    check(bytes.length === x.size && (await hash(bytes)) === x.hash)
    const blob = new Blob([bytes], { type: x.type })
    await imageOK(blob)
    all.set(x.id, blob)
  }
  return { state: meta.state, images: all, created: meta.created }
}
let fileUrl
actions.backup = async (_, b) => {
  b.disabled = true
  b.textContent = '作成中…'
  try {
    const { file, created } = await makeBackup()
    if (fileUrl) URL.revokeObjectURL(fileUrl)
    fileUrl = URL.createObjectURL(file)
    const name = 'My-Life-' + jst(created).replaceAll(':', '-') + '.json'
    sheet(
      'バックアップを作成しました',
      `<p>画像を含む全データ（${(file.size / 1048576).toFixed(2)} MB）を保存できます。暗号化されていないので、他の人と共有しないでください。</p>
      <a id="download" class="primary wide" download="${name}" href="${fileUrl}">ファイルをダウンロード</a>
      <small>端末の「ファイル」で保存を確認してから閉じてください。</small>`,
    )
    $('#download').onclick = async () => {
      try {
        await save((s) => {
          s.settings.lastBackup = created
        })
        if ($('#lastBackup')) $('#lastBackup').textContent = stamp(created)
      } catch {
        $('#lastBackup').textContent = '日時の保存に失敗しました'
      }
    }
  } catch (e) {
    sheet(
      'バックアップを作成できませんでした',
      '<p>画像の読み込み、空き容量、データ形式を確認してください。既存データは変更していません。</p>',
    )
    console.error(e)
  } finally {
    b.disabled = false
    b.textContent = 'バックアップを作成'
  }
}
export async function restore(file) {
  if (!file) return
  const token = Date.now()
  sheet('内容を確認中…', `<p id="validating" data-token="${token}">画像とデータを検証しています。</p>`)
  const current = () => $('#validating')?.dataset.token === String(token)
  try {
    const { state, images, created } = await readBackup(file)
    if (!current()) return
    confirmAction(
      'バックアップから復元',
      `${stamp(created)} 作成\nタスク ${state.tasks.length} 件、ルーティン ${state.routines.filter((x) => !x.deleted).length} 件、メモ ${state.files.length} 件、画像 ${images.size} 点など。\n\n現在のデータをすべて上書きします。元には戻せません。復元してもよろしいですか？`,
      '上書きして復元',
      async () => {
        stopWeather()
        await save((s) => Object.assign(s, state), { images, replace: true })
        location.replace('./#settings')
        location.reload()
      },
    )
  } catch (e) {
    if (current())
      sheet(
        '復元できませんでした',
        '<p>形式、整合性、画像のいずれかを確認できませんでした。既存のデータは変更していません。</p>',
      )
  }
}
actions.wipe = () =>
  confirmAction(
    'すべてのデータを削除',
    'この端末のタスク・記録・画像・設定をすべて削除します。元に戻せません。必要なら先にバックアップを保存してください。',
    '完全に削除する',
    async (v) => {
      if (v.word !== '削除') throw Error('「削除」と入力してください。')
      stopWeather()
      await save(() => {}, { replace: true })
      // 旧版が別に保持していた一時表示用コピーも全消去の対象。
      indexedDB.deleteDatabase('my-life-widget-display')
      location.replace('./#home')
      location.reload()
    },
    field('確認のため「削除」と入力', 'word', '', 'text', 'required'),
  )
