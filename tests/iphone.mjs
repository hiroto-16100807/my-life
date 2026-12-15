import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, put } from '../js/storage.js'
import { iphoneOn, shortcutURL } from '../js/iphone-event.js'
import { chooseBook, trackEvents, booksInUse, owner, targets, activeBook } from '../js/google-state.js'
import { applyChanges, synchronize, resolveConflict } from '../js/google-sync.js'
import { googleBody } from '../js/google-events.js'

const example = {
  title: '講義＋演習 & 旅行?',
  date: '2026-12-15',
  start: '23:30',
  end: '',
  all: false,
  location: '名古屋駅 #1',
  memo: '秘密',
  genreId: 'math',
  cat: '授業',
  color: '#a01030',
  repeat: 'none',
  until: '',
  skip: [],
}
const math = { genreId: 'math', key: 'second', id: 'school', name: '大学' }
const setup = () => ({
  ...initial(),
  genres: [{ id: 'math', title: '授業', color: '#a01030' }],
  iphone: { enabled: true, name: 'Life 123', routes: [{ genreId: 'math', name: '大学 & #1' }] },
})
function parse(s, e, date = e.date) {
  const url = new URL(shortcutURL(s, e.id, date))
  assert.equal(url.protocol, 'shortcuts:')
  assert.equal(url.hostname, 'run-shortcut')
  assert.equal(url.searchParams.get('input'), 'text')
  return [url.searchParams.get('name'), JSON.parse(url.searchParams.get('text'))]
}

test('iPhone は保存済み通常予定だけ。時差・文字・別名、日付またぎ、メモを渡さない', () => {
  const s = setup()
  put(s, 'events', example)
  put(s, 'tasks', { title: 'タスク' })
  put(s, 'routines', { title: 'ルーティン' })
  const e = s.events[0]
  assert.deepEqual(parse(s, e), [
    '大学 & #1',
    {
      title: e.title,
      start: '2026-12-15T23:30:00+09:00',
      end: '2026-12-16T00:30:00+09:00',
      location: e.location,
      allDay: false,
    },
  ])
  for (const o of [s.tasks[0], s.routines[0]]) assert.equal(shortcutURL(s, o.id, e.date), null)
  assert.equal(shortcutURL(s, e.id, '2026-12-16'), null)
  s.iphone.enabled = false
  assert.equal(shortcutURL(s, e.id, e.date), null)
})
test('未指定は基本の保存先。終日・複数日・週次の対象回、除外日', () => {
  const s = setup()
  put(s, 'events', {
    ...example,
    genreId: '',
    all: true,
    start: '',
    span: 1,
    repeat: 'weekly',
    skip: ['2026-12-22'],
  })
  const e = s.events[0]
  assert.equal(shortcutURL(s, e.id, '2026-12-22'), null)
  assert.deepEqual(parse(s, e, '2026-12-29'), [
    'Life 123',
    {
      title: e.title,
      start: '2026-12-29T00:00:00+09:00',
      end: '2026-12-31T00:00:00+09:00',
      location: e.location,
      allDay: true,
    },
  ])
})
test('Google 同期に切り替えるとショートカットを止める。解除しても自動再開しない', () => {
  const s = setup()
  put(s, 'events', example)
  s.google = { books: [] }
  chooseBook(s, 'a', 'main', '標準', true, [math])
  assert.equal(iphoneOn(s), false)
  assert.equal(s.iphone.enabled, false)
  assert.equal(owner(s, s.events[0].id).key, 'second')
  delete s.google.key
  assert.equal(iphoneOn(s), false)
  s.iphone.enabled = true
  assert.equal(shortcutURL(s, s.events[0].id, example.date), null)
})
test('ジャンル別の往復、別の保存先で同じ予定ID、色と名前を維持、未送信の競合を解決', async () => {
  const s = setup()
  s.google = { books: [] }
  chooseBook(s, 'a', 'main', '標準', false, [math])
  const before = structuredClone(s)
  put(s, 'events', example)
  const local = s.events[0]
  put(s, 'events', { ...example, genreId: '', title: '標準の予定' })
  trackEvents(before, s)
  const [a, b] = booksInUse(s)
  const writes = []
  async function sync(book) {
    const api = {
      async changes(cursor) {
        const remote = { ...googleBody({ ...example, title: '外部' + book.key }), id: 'same', etag: '1' }
        return { items: cursor ? [] : [remote], cursor: 'cursor' + book.key }
      },
      async insert(id, body) {
        writes.push([book.key, body.summary])
        return { ...body, id, etag: 'etag' }
      },
    }
    return synchronize(
      api,
      () => s,
      async (fn) => fn(s, book),
      () => {},
      book.key,
    )
  }
  for (const t of [...targets(s), ...targets(s)]) await sync(activeBook(s, t.key))
  assert.deepEqual(writes, [
    ['a', '標準の予定'],
    ['second', example.title],
  ])
  assert.equal(s.events.length, 4)
  assert.equal(a.cursor, 'cursora')
  assert.equal(b.cursor, 'cursorsecond')
  assert.equal(s.events.find((e) => e.title === '外部a').genreId, '')
  const fromSchool = s.events.find((e) => e.title === '外部second')
  assert.equal(fromSchool.genreId, 'math')
  assert.equal(fromSchool.color, example.color)
  assert.equal(fromSchool.cat, '授業')
  fromSchool.title = 'ローカル'
  applyChanges(s, b, [{ ...googleBody({ ...example, title: '外部での変更' }), id: 'same', etag: '2' }])
  assert.equal(fromSchool.title, 'ローカル')
  resolveConflict(s, fromSchool.id, true)
  assert.equal(fromSchool.title, '外部での変更')
  assert.equal(fromSchool.genreId, 'math')
  applyChanges(s, b, [{ id: 'same', status: 'cancelled' }])
  assert.ok(!s.events.includes(fromSchool))
  assert.ok(s.events.some((e) => e.title === '外部a'))
  chooseBook(s, 'a', 'main', '標準', true, [])
  assert.equal(owner(s, local.id), b)
  assert.deepEqual(booksInUse(s), [a])
})
test('同じ受信先の二重登録を防止し、基本の同期先も明示的に対応付けられる', () => {
  const s = setup()
  s.google = { books: [] }
  assert.throws(
    () => chooseBook(s, 'a', 'main', '標準', false, [math, { ...math, genreId: 'other' }]),
    /指定/,
  )
  chooseBook(s, math.key, math.id, math.name, false, [math])
  assert.equal(targets(s).length, 1)
  applyChanges(s, activeBook(s), [{ ...googleBody(example), id: 'x', etag: '1' }])
  assert.equal(s.events[0].genreId, 'math')
})
