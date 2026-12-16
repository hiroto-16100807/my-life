// オブジェクトストアを変更する場合は DB_VERSION を上げる。データ形式の変更は schema と migrate で扱う。
const DB_VERSION = 1
const DB_NAME = 'my-life-private'
// WebKit では画像の復元時にも初めからバイト列を使い、Blob の書き込みが止まる場合を避ける。
let db,
  useBytes =
    /AppleWebKit/i.test(globalThis.navigator?.userAgent || '') &&
    !/Chrom(e|ium)\//i.test(globalThis.navigator?.userAgent || ''),
  queue = Promise.resolve()
export let data
export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('')
export const nagoya = { name: '名古屋市', area: '愛知県', lat: 35.1815, lon: 136.9066 }
export const initial = () => ({
  schema: 3,
  genres: [],
  revision: 0,
  events: [],
  tasks: [],
  routines: [],
  savings: [],
  feelings: [],
  folders: [],
  files: [],
  settings: { theme: 'system', goal: 0, fixed: { ...nagoya }, gps: false, lastBackup: 0 },
  weather: null,
})
export function migrate(saved) {
  if (saved === undefined) return initial()
  if (saved.schema === 1) {
    // 旧版のカテゴリーと色を再利用可能なジャンルに変換。本文と画像 ID は変更しない。
    saved.genres = []
    for (const e of saved.events) {
      if (typeof e.cat !== 'string') throw Error('予定のカテゴリーを読み込めません。')
      let g = saved.genres.find((x) => x.title === e.cat && x.color === e.color)
      if (!g && e.cat) {
        g = { id: uid(), title: e.cat, color: e.color }
        saved.genres.push(g)
      }
      e.genreId = g?.id || ''
    }
    saved.schema = 2
  }
  if (saved.schema === 2) {
    // 旧版の予定・分類はバックアップ用に保持し、廃止した連携の設定だけを外す。
    delete saved.google
    delete saved.iphone
    delete saved.settings.homeOnResume
    for (const e of saved.events) {
      delete e.googleDraftFor
      delete e.iphoneRequested
      delete e.localOnly
    }
    saved.schema = 3
  }
  if (saved.schema !== 3) throw new Error('対応していないデータ形式です。アプリを更新してください。')
  return saved
}
const result = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
export async function startDB() {
  const req = indexedDB.open(DB_NAME, DB_VERSION)
  req.onupgradeneeded = (e) => {
    if (e.oldVersion < 1) {
      req.result.createObjectStore('state')
      req.result.createObjectStore('images')
    }
  }
  req.onblocked = () => document.dispatchEvent(new Event('databaseblocked'))
  db = await result(req)
  db.onversionchange = () => {
    db.close()
    document.dispatchEvent(new Event('databaseblocked'))
  }
  try {
    sessionStorage.removeItem('my-life.calendar.oauth.v1')
  } catch {}
  const stored = await result(db.transaction('state').objectStore('state').get('app'))
  const upgrading = stored && stored.schema < 3
  data = migrate(stored)
  // 旧版を開いていた別タブからの書き戻しを防ぐため、移行も通常のリビジョン管理で確定。
  if (upgrading) await save(() => {})
}
function asBlob(entry) {
  if (entry?.bytes instanceof ArrayBuffer) return new Blob([entry.bytes], { type: entry.type })
  return entry
}
export async function readImage(id) {
  return asBlob(await result(db.transaction('images').objectStore('images').get(id)))
}
export const imageIDs = (s) =>
  new Set(s.files.flatMap((f) => f.blocks.filter((b) => b.type === 'image').map((b) => b.id)))
export const copy = (x) =>
  typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x))

// 書き込みを直列化し、他タブの更新を古いデータで上書きしない。
// 本文と画像は同一トランザクションで確定。失敗時は表示用の data も変更しない。
export function save(change, { images = new Map(), replace = false } = {}) {
  const write = (mediaEntries) =>
    new Promise((resolve, reject) => {
      const next = replace ? initial() : copy(data)
      change(next)
      next.revision = data.revision + 1
      const tx = db.transaction(['state', 'images'], 'readwrite')
      const state = tx.objectStore('state'),
        media = tx.objectStore('images')
      let failure
      tx.onabort = () => reject(failure || tx.error || new Error('保存を完了できませんでした。'))
      tx.oncomplete = () => {
        data = next
        resolve()
      }
      const check = state.get('app')
      check.onsuccess = () => {
        try {
          if ((check.result?.revision ?? 0) !== data.revision)
            throw new Error('別の画面で変更されています。入力を控えてから再読み込みしてください。')
          const keep = imageIDs(next)
          if (replace) media.clear()
          else for (const id of imageIDs(data)) if (!keep.has(id)) media.delete(id)
          for (const [id, blob] of mediaEntries) if (keep.has(id)) media.put(blob, id)
          state.put(next, 'app')
        } catch (e) {
          failure = e
          tx.abort()
        }
      }
    })
  // 一部の WebKit 環境では Blob の保存だけが拒否される。
  // 中断したトランザクションを、同じ画像のバイト列で再実行する。
  const task = queue.then(async () => {
    if (!images.size) return write(images)
    if (!useBytes)
      try {
        return await write(images)
      } catch (e) {
        if (!['UnknownError', 'DataCloneError', 'NotSupportedError'].includes(e.name)) throw e
      }
    const encoded = new Map()
    for (const [id, blob] of images) encoded.set(id, { bytes: await blob.arrayBuffer(), type: blob.type })
    await write(encoded)
    useBytes = true
  })
  queue = task.catch(() => {})
  return task
}
export function put(s, key, record) {
  const i = s[key].findIndex((item) => item.id === record.id)
  if (i >= 0) s[key][i] = { ...s[key][i], ...record, updated: Date.now() }
  else s[key].push({ ...record, id: uid(), created: Date.now(), updated: Date.now() })
}
export function remove(s, key, id) {
  s[key] = s[key].filter((x) => x.id !== id)
}
export function snapshot() {
  return queue.then(async () => {
    const state = copy(data),
      ids = [...imageIDs(state)]
    const transaction = db.transaction(['state', 'images'])
    const revision = result(transaction.objectStore('state').get('app'))
    const media = transaction.objectStore('images')
    const images = await Promise.all(ids.map(async (id) => [id, asBlob(await result(media.get(id)))]))
    if (((await revision)?.revision ?? 0) !== state.revision)
      throw new Error('別の画面で変更されました。再読み込みしてください。')
    return { state, images }
  })
}
