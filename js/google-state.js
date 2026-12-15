// 認証トークンを含まない同期情報。各カレンダーごとに対応表と最後の同期点を管理。
import { fingerprint } from './google-events.js'
export const activeBook = (s, key = s.google?.key) => s.google?.books.find((b) => b.key === key)
// 標準と、明示的に割り当てた同期先だけを対象にする。同じカレンダーを二度取得しない。
export function targets(s) {
  const g = s.google
  if (!g?.key) return []
  return [{ key: g.key, id: g.id, name: g.name }, ...(g.routes || []).filter((r) => r.key !== g.key)]
}
export function destination(s, genreId) {
  const g = s.google
  return g?.routes?.find((r) => r.genreId === genreId) || g
}
export const booksInUse = (s) => targets(s).map((t) => activeBook(s, t.key))
export function incomingGenre(s, book) {
  const route = s.google?.routes?.find((r) => r.key === book.key)
  return route && s.genres.find((g) => g.id === route.genreId)
}
export const links = (s) => s.google?.books.flatMap((b) => b.links) || []
export const unlinked = (s) => {
  const assigned = new Set(links(s).map((l) => l.local))
  return s.events.filter((e) => !assigned.has(e.id))
}
export const newLink = (e) => ({ local: e.id, remote: 'ml' + e.id, exdates: [...e.skip], pending: true })
function bookForNewEvent(s, e) {
  return activeBook(s, destination(s, e.genreId)?.key)
}
export function chooseBook(s, key, id, name, include, routes = []) {
  const g = s.google
  if (
    new Set(routes.map((r) => r.key)).size !== routes.length ||
    new Set(routes.map((r) => r.genreId)).size !== routes.length
  )
    throw Error('同じカレンダーへのジャンル指定は1つまでです。')
  Object.assign(g, { key, id, name, routes, enabled: true })
  // 自動追加と自動同期を同時に実行しない。解除後も明示的に設定し直す。
  if (s.iphone) s.iphone.enabled = false
  for (const t of targets(s)) {
    if (!activeBook(s, t.key)) g.books.push({ key: t.key, links: [], last: 0, cursor: '' })
  }
  if (include) for (const e of unlinked(s)) bookForNewEvent(s, e).links.push(newLink(e))
}
export function owner(s, id) {
  return s.google?.books.find((b) => b.links.some((l) => l.local === id))
}
export function recordException(s, parent, original, child, random) {
  const b = owner(s, parent)
  if (!b) {
    if (child) child.localOnly = true
    return
  }
  b.links.push({ local: child?.id || random, parent, original, remote: '', pending: true, deleted: !child })
}
export function recordSplit(s, parent, child) {
  const b = owner(s, parent)
  if (b) b.links.push(newLink(child))
  else child.localOnly = true
}
// 削除は保存時に明示されたものだけを記録。初回取得や通信失敗での欠落は削除ではない。
export function trackEvents(before, s) {
  if (!s.google?.books.length) return false
  const prev = new Map(before.events.map((e) => [e.id, e]))
  const represented = new Map(links(s).map((l) => [l.local, l]))
  let changed = false
  for (const e of s.events) {
    const old = prev.get(e.id)
    if (!old && !e.localOnly && !represented.has(e.id)) bookForNewEvent(s, e)?.links.push(newLink(e))
    if (!old || old.updated !== e.updated || fingerprint(old) !== fingerprint(e)) changed = true
    prev.delete(e.id)
  }
  for (const [id] of prev) {
    const l = represented.get(id)
    if (l) {
      l.deleted = true
      changed = true
    }
  }
  return changed
}
