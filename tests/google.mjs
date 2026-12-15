// node --test tests/google.mjs  (Node 22+). Google には接続せずメモリ上で API の変更を再現する。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { uid, initial, put } from '../js/storage.js'
import { googleBody, fromGoogle, futureRules, cutRules } from '../js/google-events.js'
import { chooseBook, trackEvents, recordException, activeBook } from '../js/google-state.js'
import { synchronize, resolveConflict, pendingIds } from '../js/google-sync.js'
import { agendaFor, occurs } from '../js/agenda.js'

const sample = {
  title: '会議',
  date: '2026-04-10',
  start: '09:00',
  end: '10:00',
  all: false,
  repeat: 'none',
  until: '',
  skip: [],
  memo: '資料',
  location: '本館',
  color: 'blue',
  genreId: '',
  cat: '',
}
function calendar() {
  let s = initial(),
    seq = 0
  s.google = { books: [], enabled: true }
  const remote = new Map(),
    writes = []
  const change = (id, fields) => {
    const e = { ...remote.get(id), ...fields, id, etag: '"' + ++seq + '"' }
    remote.set(id, e)
    return e
  }
  const api = {
    async changes(c) {
      return {
        items: Array.from(remote.values()).filter((x) => +x.etag.replaceAll('"', '') > +c),
        cursor: String(seq),
      }
    },
    async insert(id, body) {
      writes.push(['post', id, body])
      if (remote.has(id)) throw Object.assign(Error(), { status: 409 })
      return change(id, body)
    },
    async update(id, body, tag) {
      assert.equal(remote.get(id).etag, tag)
      writes.push(['patch', id, body])
      return change(id, body)
    },
    async remove(id, tag) {
      assert.equal(remote.get(id).etag, tag)
      writes.push(['delete', id])
      change(id, { status: 'cancelled' })
    },
    async get(id) {
      return remote.get(id)
    },
    async instance(id, originalStart) {
      const originalStartTime = { dateTime: originalStart }
      return change('ins_' + originalStart.slice(0, 10), {
        ...remote.get(id),
        recurrence: undefined,
        recurringEventId: id,
        originalStartTime,
        start: originalStartTime,
        end: { dateTime: originalStart.slice(0, 10) + 'T10:00:00+09:00' },
      })
    },
  }
  function local(fn) {
    const prior = structuredClone(s)
    fn(s)
    trackEvents(prior, s)
  }
  function create(e = {}) {
    local((x) => put(x, 'events', { ...sample, skip: [], ...e }))
    return s.events.at(-1)
  }
  const sync = () =>
    synchronize(
      api,
      () => s,
      async (fn) => {
        const next = structuredClone(s)
        fn(next, activeBook(next))
        s = next
      },
      () => {},
    )
  const choose = (key = 'A') => chooseBook(s, key, key, key, true)
  return {
    get s() {
      return s
    },
    get b() {
      return activeBook(s)
    },
    change,
    remote,
    api,
    local,
    create,
    choose,
    sync,
    writes,
  }
}
test('初回の取り込み、重複防止、通常予定だけを送る', async () => {
  const c = calendar()
  c.create()
  c.change('g1', googleBody(sample))
  c.change('g2', googleBody({ ...sample, title: 'Google 追加' }))
  c.change('b', { eventType: 'birthday' })
  c.s.tasks.push({ title: '秘密のタスク', date: sample.date, time: '07:00' })
  c.s.routines.push({ title: '秘密の日課', kind: 'daily' })
  c.s.files.push({ title: '秘密のメモ' })
  c.choose()
  c.create({ title: '端末追加' })
  await c.sync()
  await c.sync()
  assert.equal(c.s.events.length, 3)
  assert.equal(c.writes.length, 1)
  assert.ok(!JSON.stringify(c.writes).includes('秘密'))
  assert.deepEqual(Object.keys(c.writes[0][2]).sort(), [
    'description',
    'end',
    'location',
    'recurrence',
    'start',
    'summary',
  ])
  assert.equal(c.writes[0][2].start.timeZone, 'Asia/Tokyo')
  assert.equal(c.b.links.length, 3)
})
test('双方の編集と削除。通信エラーと期限切れは削除にしない', async () => {
  const c = calendar()
  c.choose()
  c.create()
  c.change('g', googleBody({ ...sample, title: '外出' }))
  await c.sync()
  const id = c.writes[0][1]
  c.change(id, { summary: 'Google 変更' })
  c.local((s) => (s.events.find((e) => e.title === '外出').location = '変更場所'))
  await c.sync()
  assert.equal(c.remote.get('g').location, '変更場所')
  assert.equal(c.s.events[0].title, 'Google 変更')
  const changes = c.api.changes
  c.api.changes = async () => {
    throw Object.assign(new Error('拒否'), { status: 401 })
  }
  await assert.rejects(c.sync(), /拒否/)
  assert.equal(c.s.events.length, 2)
  c.api.changes = async (token) => {
    if (token) throw Object.assign(Error(), { status: 410 })
    return { items: [], cursor: '1' }
  }
  await c.sync()
  assert.equal(c.s.events.length, 2)
  c.api.changes = changes
  c.change('g', { status: 'cancelled' })
  c.local((s) => s.events.shift())
  await c.sync()
  assert.equal(c.s.events.length, 0)
  assert.equal(c.remote.get(id).status, 'cancelled')
})
test('オフライン編集と競合を選択、別カレンダーを変更しない', async () => {
  const c = calendar()
  c.choose()
  c.create()
  await c.sync()
  const id = c.writes[0][1]
  c.local((s) => (s.events[0].title = '端末'))
  c.change(id, { summary: 'Google' })
  await c.sync()
  assert.equal(c.b.links[0].conflict.value.title, 'Google')
  assert.equal(c.s.events[0].title, '端末')
  assert.equal(c.writes.length, 1)
  resolveConflict(c.s, c.s.events[0].id, false)
  await c.sync()
  assert.equal(c.remote.get(id).summary, '端末')
  c.choose('B')
  assert.equal(c.b.links.length, 0)
  c.local((s) => (s.events[0].memo = '別の編集'))
  assert.equal(pendingIds(c.s, c.b).length, 0)
  c.choose()
  c.change(id, { status: 'cancelled' })
  await c.sync()
  assert.ok(c.b.links[0].conflict)
  resolveConflict(c.s, c.s.events[0].id, true)
  assert.equal(c.s.events.length, 0)
})
test('登録後に応答が消えても同じ ID で復旧', async () => {
  const c = calendar()
  c.choose()
  c.create()
  const insert = c.api.insert
  c.api.insert = async (...params) => {
    await insert(...params)
    throw Error('切断')
  }
  await assert.rejects(c.sync())
  c.api.insert = insert
  await c.sync()
  await c.sync()
  assert.equal(c.writes.length, 1)
  assert.equal(c.remote.size, 1)
  assert.equal(c.b.links.length, 1)
})
test('繰り返しの一日を変更・削除、Google 側で時刻移動、シリーズ全体の編集', async () => {
  const c = calendar()
  c.choose()
  const series = c.create({ repeat: 'weekly' }).id
  await c.sync()
  const rid = c.writes[0][1]
  const modify = (date, del = false) =>
    c.local((s) => {
      const e = s.events[0]
      e.skip.push(date)
      if (!del) put(s, 'events', { ...sample, date, title: '一度だけ' })
      recordException(s, series, date, del ? null : s.events.at(-1), uid())
    })
  modify('2026-04-17')
  modify('2026-04-24', true)
  await c.sync()
  await c.sync()
  assert.equal(c.remote.get('ins_2026-04-17').summary, '一度だけ')
  assert.equal(c.remote.get('ins_2026-04-24').status, 'cancelled')
  assert.equal(c.remote.get(rid).summary, sample.title)
  assert.equal(c.b.links.filter((l) => l.conflict).length, 0)
  c.change('modified', {
    ...googleBody({ ...sample, date: '2026-05-02' }),
    recurringEventId: rid,
    originalStartTime: { dateTime: '2026-05-01T09:00:00+09:00' },
  })
  c.change('removed', {
    status: 'cancelled',
    recurringEventId: rid,
    originalStartTime: { dateTime: '2026-05-08T09:00:00+09:00' },
  })
  await c.sync()
  const day = (d) => agendaFor(c.s, d, d)
  assert.equal(day('2026-05-01').length, 0)
  assert.equal(day('2026-05-02').length, 1)
  assert.equal(day('2026-05-08').length, 0)
  assert.equal(day('2026-04-17').length, 1)
  c.local((s) => (s.events[0].title = '全体'))
  await c.sync()
  assert.equal(c.remote.get(rid).summary, '全体')
})
test('日本時間、終日・複数日、曜日・回数・除外日付きの繰り返し', () => {
  const from = (x) => fromGoogle({ ...x, id: 'event', etag: 'version' })
  const dates = { start: { date: '2026-06-01' }, end: { date: '2026-06-04' } }
  const all = from(dates)
  assert.equal(all.span, 2)
  assert.deepEqual(googleBody(all).end, dates.end)
  const e = from({
    start: { dateTime: '2026-06-01T23:00:00Z' },
    end: { dateTime: '2026-06-02T01:00:00Z' },
    recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=TU,WE;COUNT=4', 'EXDATE;TZID=Asia/Tokyo:20260603T080000'],
  })
  assert.equal(e.start, '08:00')
  assert.equal(e.date, '2026-06-02')
  assert.ok(occurs(e, '2026-06-02'))
  assert.ok(!occurs(e, '2026-06-03'))
  assert.ok(occurs(e, '2026-06-10'))
  assert.ok(!occurs(e, '2026-06-16'))
  assert.deepEqual(googleBody(e).recurrence, e.rules)
  assert.deepEqual(futureRules(e, '2026-06-09'), ['RRULE:FREQ=WEEKLY;BYDAY=TU,WE;COUNT=2'])
  assert.deepEqual(cutRules(e, '2026-06-08'), [
    'RRULE:FREQ=WEEKLY;BYDAY=TU,WE;UNTIL=20260608T145959Z',
    e.rules[1],
  ])
})
test('新規登録の応答が届かず、端末で削除したときにも削除を送る', async () => {
  const c = calendar()
  c.choose()
  c.create()
  const insert = c.api.insert
  c.api.insert = async (...params) => {
    await insert(...params)
    throw Error('切断')
  }
  await assert.rejects(c.sync())
  c.local((s) => s.events.pop())
  await c.sync()
  await c.sync()
  assert.deepEqual(
    c.writes.map(([method]) => method),
    ['post', 'delete'],
  )
  assert.equal(c.b.links.length, 0)
  assert.equal(c.s.events.length, 0)
})
test('取得後に相手が編集した場合、412 で上書きを止めて内容を選択できる', async () => {
  const c = calendar()
  c.choose()
  const id = c.create().id
  await c.sync()
  c.local((s) => (s.events[0].location = 'ローカル変更'))
  c.api.update = async (rid) => {
    c.change(rid, { location: '直前の変更' })
    throw Object.assign(Error(), { status: 412 })
  }
  await c.sync()
  assert.equal(c.b.links[0].conflict.value.location, '直前の変更')
  assert.equal(c.s.events[0].location, 'ローカル変更')
  resolveConflict(c.s, id, true)
  await c.sync()
  assert.equal(c.s.events[0].location, '直前の変更')
})
test('未対応の繰り返しを上書きせず、他の予定の同期は続ける', async () => {
  const c = calendar()
  c.choose()
  c.change('g', googleBody(sample))
  await c.sync()
  c.local((s) => (s.events[0].title = '未送信'))
  c.change('g', { recurrence: ['RRULE:FREQ=HOURLY'] })
  c.change('new', googleBody({ ...sample, title: '新しい予定' }))
  await c.sync()
  assert.equal(c.s.events.length, 2)
  assert.deepEqual(c.b.unsupported, ['g'])
  assert.equal(c.writes.length, 0)
  c.change('g', { recurrence: [] })
  await c.sync()
  assert.deepEqual(c.b.unsupported, [])
  assert.equal(c.remote.get('g').summary, '未送信')
})
test('初回に除外した端末の繰り返しは、一日だけ変更しても送らない', async () => {
  const c = calendar()
  const parent = c.create({ repeat: 'weekly' }).id
  chooseBook(c.s, 'A', 'A', 'A', false)
  c.local((s) => {
    s.events[0].skip.push(sample.date)
    put(s, 'events', { ...sample, title: '送らない' })
    recordException(s, parent, sample.date, s.events.at(-1), uid())
  })
  await c.sync()
  assert.equal(c.writes.length, 0)
})
