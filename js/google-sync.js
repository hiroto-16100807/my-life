// Google の差分とローカルの未送信変更を、最後に合意した内容を基準に突き合わせる。
// 書き込み対象は state.events のみ。画面用の統合リストは参照しない。
import { fingerprint, googleBody, fromGoogle, when } from './google-events.js'
import { activeBook, incomingGenre, owner } from './google-state.js'
import { uid } from './storage.js'

const find = (s, id) => s.events.find((e) => e.id === id)
const mapping = (b, id) => b.links.find((l) => l.local === id)
const dirty = (l, e) => l.deleted || l.pending || l.base !== fingerprint(e)
const activeFields = (l, e, etag, remote) =>
  Object.assign(l, {
    base: fingerprint(e),
    server: fingerprint(remote),
    etag,
    pending: false,
    attempted: false,
    deleted: false,
    conflict: null,
  })
function skip(s, l) {
  const parent = find(s, l.parent)
  if (parent && !parent.skip.includes(l.original)) parent.skip.push(l.original)
}
function drop(s, b, l) {
  if (l.parent) skip(s, l)
  b.links = b.links.filter((x) => x !== l)
  s.events = s.events.filter((x) => x.id !== l.local)
}
function useGoogle(s, b, l, record, isNew = false) {
  if (!record.value) {
    // Google からシリーズ削除が通知された場合でも、未送信の例外は確認を待つ。
    for (const x of b.links.filter((x) => x.parent === l.local)) {
      const child = find(s, x.local)
      if (child && dirty(x, child)) x.conflict = { value: null, etag: '' }
      else drop(s, b, x)
    }
    drop(s, b, l)
    return
  }
  const old = !isNew && find(s, l.local),
    now = Date.now()
  const e = old || { id: l.local, created: now, cat: '', genreId: '', color: 'blue', skip: [] }
  if (!old) {
    const genre = incomingGenre(s, b)
    if (genre) Object.assign(e, { genreId: genre.id, cat: genre.title, color: genre.color })
  }
  Object.assign(e, record.value, { updated: now })
  if (!old) s.events.push(e)
  if (l.parent) skip(s, l)
  l.exdates = []
  activeFields(l, e, record.etag, record.value)
}
export function resolveConflict(s, id, useRemote) {
  const b = owner(s, id),
    l = b && mapping(b, id)
  if (!l?.conflict) throw Error('競合の内容が更新されました。')
  const incoming = l.conflict
  const local = find(s, id)
  if (useRemote || (!incoming.value && !local)) return useGoogle(s, b, l, incoming)
  if (!incoming.value) {
    // 削除済みイベント ID は再利用しない。元の予定は独立した予定として復元。
    Object.assign(l, {
      remote: 'ml' + uid(),
      pending: true,
      attempted: false,
      parent: null,
      original: null,
      conflict: null,
    })
  } else {
    l.etag = incoming.etag
    l.server = fingerprint(incoming.value)
    l.base = l.server
    l.pending = false
    l.conflict = null
  }
}
function incoming(s, b, l, raw, value = raw.status === 'cancelled' ? null : fromGoogle(raw)) {
  const record = { value, etag: raw.etag || '' }
  const local = find(s, l.local)
  if (!value && !local) {
    drop(s, b, l)
    return
  }
  const remote = fingerprint(value)
  if (value && remote === l.server && !l.conflict) {
    l.etag = record.etag
    return
  }
  // 以前の送信で応答だけが失われた場合、同一内容を二重に作らない。
  if (value && (remote === fingerprint(local) || remote === l.sent)) {
    const deleted = l.deleted
    activeFields(l, local, record.etag, value)
    if (deleted) l.deleted = true
    if (l.sent === remote) l.base = remote
    delete l.sent
    if (l.parent) skip(s, l)
    return
  }
  if (dirty(l, local) || l.conflict) {
    l.conflict = record
    return
  }
  useGoogle(s, b, l, record)
}
export function applyChanges(s, b, items) {
  const byRemote = new Map(b.links.filter((l) => l.remote).map((l) => [l.remote, l]))
  const unsupported = new Set(b.unsupported)
  const pending = new Map()
  for (const l of b.links)
    if (l.pending && !l.parent && !l.deleted) {
      const e = find(s, l.local)
      if (!e) continue
      const key = fingerprint(e)
      if (!pending.has(key)) pending.set(key, [])
      pending.get(key).push(l)
    }
  // 親のデータを先に処理し、時刻を移動した例外は元の日付にひも付ける。
  const sorted = items.slice().sort((a, b) => Number(!!a.recurringEventId) - Number(!!b.recurringEventId))
  for (const raw of sorted) {
    if (!raw.id) throw Error('Google の予定 ID がありません。')
    if (raw.eventType && raw.eventType !== 'default') continue
    const cancelled = raw.status === 'cancelled'
    let l = byRemote.get(raw.id)
    const parent = raw.recurringEventId && byRemote.get(raw.recurringEventId)
    let original, value
    // 読めない日時・繰り返しで他の予定の同期を止めない。該当 ID は送信も保留する。
    try {
      value = cancelled ? null : fromGoogle(raw)
      if (raw.recurringEventId && !l && parent) original = when(raw.originalStartTime).slice(0, 10)
    } catch {
      unsupported.add(raw.id)
      continue
    }
    unsupported.delete(raw.id)
    if (raw.recurringEventId && !l) {
      if (!parent || !b.links.includes(parent)) {
        if (cancelled) continue
        unsupported.add(raw.id)
        continue
      }
      l = b.links.find((x) => x.parent === parent.local && x.original === original)
      if (l) l.remote = raw.id
      if (!l && cancelled) {
        skip(s, { parent: parent.local, original })
        continue
      }
    }
    if (!l && !cancelled && !parent) {
      const candidates = pending.get(fingerprint(value))
      l = candidates?.find((x) => x.pending && !x.conflict && !x.attempted)
      if (l) {
        byRemote.delete(l.remote)
        l.remote = raw.id
      }
    }
    if (l) {
      if (!b.links.includes(l)) continue
      incoming(s, b, l, raw, value)
    } else if (!cancelled) {
      l = { local: uid(), remote: raw.id, ...(parent ? { parent: parent.local, original } : {}) }
      b.links.push(l)
      useGoogle(s, b, l, { value, etag: raw.etag }, true)
    }
    if (l) byRemote.set(raw.id, l)
  }
  b.unsupported = [...unsupported]
}
export function pendingIds(s, b) {
  const events = new Map(s.events.map((e) => [e.id, e]))
  return b.links
    .filter((l) => !l.conflict && (events.has(l.local) || l.deleted) && dirty(l, events.get(l.local)))
    .sort((a, b) => Number(!!a.parent) - Number(!!b.parent))
    .map((l) => l.local)
}
export async function synchronize(api, read, commit, guard, key = read().google.key) {
  const book = () => activeBook(read(), key)
  async function pull(full = false) {
    guard()
    const cursor = full ? '' : book().cursor
    let page
    try {
      page = await api.changes(cursor)
    } catch (e) {
      if (e.status !== 410 || !cursor) throw e
      return pull(true)
    }
    guard()
    await commit((s, b) => {
      applyChanges(s, b, page.items)
      b.cursor = page.cursor
    })
  }
  async function send(id) {
    guard()
    let l = mapping(book(), id)
    if (!l || l.conflict) return
    const blocked = book().unsupported || []
    if (blocked.includes(l.remote) || (l.parent && blocked.includes(mapping(book(), l.parent)?.remote)))
      return
    if (l.parent && !l.remote) {
      const p = mapping(book(), l.parent)
      const master = find(read(), l.parent)
      if (p?.conflict) return
      if (!master || !p || p.pending) throw Error('繰り返し元を先に同期してください。')
      const time = master.all ? '00:00' : master.start
      const raw = await api.instance(p.remote, l.original + 'T' + time + ':00+09:00')
      if (!raw.id || !raw.etag || when(raw.originalStartTime).slice(0, 10) !== l.original)
        throw Error('繰り返しの日付を確認できません。')
      await commit((s, b) => {
        const link = mapping(b, id)
        link.remote = raw.id
        if (raw.status === 'cancelled') return incoming(s, b, link, raw)
        const value = fromGoogle(raw)
        if (
          fingerprint(value) !==
          fingerprint({ ...master, date: link.original, repeat: 'none', until: '', rules: [] })
        ) {
          incoming(s, b, link, raw)
          return
        }
        link.etag = raw.etag
        link.server = link.base = fingerprint(value)
        link.pending = false
      })
      l = mapping(book(), id)
      if (!l || l.conflict) return
    }
    if (l.deleted && l.pending && !l.attempted) {
      await commit((s, b) => drop(s, b, mapping(b, id)))
      return
    }
    const e = find(read(), id)
    if (!dirty(l, e)) return
    const sent = fingerprint(e),
      rid = l.remote
    if (!rid || (!l.pending && !l.etag)) throw Error('Google の予定の情報が不完全です。')
    if (l.deleted) {
      if (l.pending) {
        const raw = await api.get(rid)
        await commit((s, b) => incoming(s, b, mapping(b, id), raw))
        return
      }
      await api.remove(rid, l.etag)
      await commit((s, b) => drop(s, b, mapping(b, id)))
      return
    }
    if (!e) return
    const body = googleBody(e, l)
    await commit((s, b) => {
      const link = mapping(b, id)
      link.attempted = true
      link.sent = sent
    })
    guard()
    let raw
    try {
      raw = l.pending ? await api.insert(rid, body) : await api.update(rid, body, l.etag)
    } catch (err) {
      if (err.status !== 409 || !l.pending) throw err
      guard()
      raw = await api.get(rid)
      await commit((s, b) => incoming(s, b, mapping(b, id), raw))
      return
    }
    if (!raw || raw.id !== rid) throw Error('Google への保存結果を確認できませんでした。')
    const remote = fromGoogle(raw)
    await commit((s, b) => {
      const current = mapping(b, id)
      const deleted = current.deleted
      activeFields(current, e, raw.etag, remote)
      current.deleted = deleted
      delete current.sent
    })
  }
  await pull()
  for (const id of pendingIds(read(), book())) {
    try {
      await send(id)
    } catch (e) {
      if (e.status !== 412) throw e
      // If-Match に失敗した場合は強制上書きしない。
      const link = mapping(book(), id)
      guard()
      const fresh = await api.get(link.remote)
      await commit((s, b) => incoming(s, b, mapping(b, id), fresh))
    }
  }
  guard()
  await commit((s, b) => {
    b.last = Date.now()
  })
}
