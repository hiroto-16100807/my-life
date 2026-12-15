// 認証トークンを含まない同期情報。各カレンダーごとに対応表と最後の同期点を管理。
import { fingerprint } from './google-events.js'
export const activeBook = (s) => s.google?.books.find((b) => b.key === s.google.key)
export const links = (s) => s.google?.books.flatMap((b) => b.links) || []
export const unlinked = (s) => {
  const assigned = new Set(links(s).map((l) => l.local))
  return s.events.filter((e) => !assigned.has(e.id))
}
export const newLink = (e) => ({ local: e.id, remote: 'ml' + e.id, exdates: [...e.skip], pending: true })
export function chooseBook(s, key, id, name, include) {
  const g = s.google
  let b = g.books.find((item) => item.key === key)
  if (!b) {
    b = { key, links: [], last: 0, cursor: '' }
    g.books.push(b)
  }
  if (include) for (const e of unlinked(s)) b.links.push(newLink(e))
  Object.assign(g, { key, id, name, enabled: true })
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
  const current = activeBook(s)
  let changed = false
  for (const e of s.events) {
    const old = prev.get(e.id)
    if (!old && !e.localOnly && !represented.has(e.id) && current) current.links.push(newLink(e))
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
