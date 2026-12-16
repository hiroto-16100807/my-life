import test from 'node:test'
import assert from 'node:assert/strict'
import { agendaFor, routineDay } from '../js/agenda.js'
import { initial, migrate } from '../js/storage.js'

const now = '2026-12-16'
const rows = (s, d = now) => agendaFor(s, d, now)
const names = (s, d) => rows(s, d).map((row) => row.x.title)
const daily = { kind: 'daily', date: now, done: [now], title: '運動' }

test('カレンダーはやることとルーティンだけを表示し、完了と時刻で並べる', () => {
  const s = initial()
  s.events.push({ title: '旧予定', date: now })
  s.routines.push(daily, { ...daily, title: '朝食', time: '07:00', done: [] })
  s.tasks.push({ title: '午後', date: now, time: '15:00' }, { title: '未定', date: now })
  assert.deepEqual(names(s), ['朝食', '午後', '未定', '運動'])
  assert.deepEqual(names(s, '2026-12-17'), ['朝食', '運動'])
  assert.equal(rows(s).at(-1).done, true)
  assert.equal(rows(s, '2026-12-17').at(-1).done, false)
})

test('未完了の期限超過分と期限なしを今日に表示し、元の期限も残す', () => {
  const s = initial()
  const old = '2026-12-15'
  s.tasks.push(
    { title: '期限なし', date: '' },
    { title: '遅れ', date: old },
    { title: '明日', date: '2026-12-17' },
  )
  assert.deepEqual(names(s, old), ['遅れ'])
  assert.deepEqual(names(s), ['遅れ', '期限なし'])
  assert.ok(rows(s)[0].late)
  assert.deepEqual(names(s, '2026-12-17'), ['明日'])
  s.tasks[0].completed = Date.parse('2026-12-15T15:00:00Z')
  s.tasks[1].completed = Date.parse('2026-12-15T14:59:59Z')
  assert.deepEqual(names(s), ['期限なし'])
  assert.equal(rows(s)[0].done, true)
  assert.deepEqual(names(s, old), ['遅れ'])
})

test('曜日・開始日・月末・削除を反映する', () => {
  const weekly = { ...daily, kind: 'weekly', days: [3, 5] }
  assert.equal(routineDay(weekly, '2026-12-09'), false)
  assert.equal(routineDay(weekly, now), true)
  assert.equal(routineDay(weekly, '2026-12-17'), false)
  assert.equal(routineDay(weekly, '2026-12-18'), true)
  assert.equal(routineDay({ ...daily, kind: 'monthly', nth: 31 }, '2027-02-28'), false)
  assert.equal(routineDay({ ...daily, kind: 'monthly', nth: 31 }, '2027-03-31'), true)
  assert.equal(routineDay({ ...daily, kind: 'weekday' }, '2026-12-19'), false)
  assert.equal(routineDay({ ...daily, kind: 'weekend' }, '2026-12-19'), true)
  assert.equal(routineDay({ ...daily, deleted: true }, now), false)
})

test('移行で連携情報を除き、過去の予定と既存の記録を保持する', () => {
  const old = { ...initial(), schema: 2, google: { enabled: true }, iphone: { enabled: true } }
  old.settings.homeOnResume = true
  old.tasks.push({ title: '課題', date: now })
  old.routines.push(daily)
  old.events.push({ title: '旧予定', date: now, iphoneRequested: true, googleDraftFor: 'abc' })
  const s = migrate(old)
  assert.equal(s.schema, 3)
  assert.ok(!('google' in s || 'iphone' in s || 'homeOnResume' in s.settings))
  assert.deepEqual(s.events, [{ title: '旧予定', date: now }])
  assert.deepEqual(names(s), ['課題', '運動'])
  assert.deepEqual(s.routines[0].done, [now])
  assert.deepEqual(migrate(structuredClone(s)), s)
})
