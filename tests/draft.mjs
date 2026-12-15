import { test } from 'node:test'
import assert from 'node:assert/strict'
import { googleDraft, draftScope, calendarFile, exportable } from '../js/google-draft.js'
const e = {
  id: 'a'.repeat(32),
  date: '2026-12-31',
  start: '23:30',
  end: '',
  all: false,
  title: '大学 & + # = ? テスト',
  memo: 'PRIVATE',
  location: 'A + 2 & B',
  repeat: 'none',
  until: '',
  skip: [],
}
const params = (x) => new URL(googleDraft(x)).searchParams
test('入力画面に通常予定の項目だけを渡す。日をまたぐ場合も日本時間', () => {
  const url = new URL(googleDraft(e))
  assert.equal(url.origin, 'https://calendar.google.com')
  assert.equal(url.pathname, '/calendar/render')
  const q = url.searchParams
  assert.equal(q.get('action'), 'TEMPLATE')
  assert.equal(q.get('text'), e.title)
  assert.equal(q.get('location'), e.location)
  assert.equal(q.get('ctz'), 'Asia/Tokyo')
  assert.equal(q.get('dates'), '20261231T143000Z/20261231T153000Z')
  assert.ok(!url.href.includes('PRIVATE'))
  assert.ok(!q.has('details'))
  assert.ok(!q.has('recur'))
  assert.equal(params({ ...e, end: '02:00', span: 1 }).get('dates'), '20261231T143000Z/20261231T170000Z')
})
test('終日最終日の翌日を指定し、週次予定の終了日を渡す', () => {
  const q = params({ ...e, all: true, start: '', span: 2, repeat: 'weekly', until: '2027-04-01' })
  assert.equal(q.get('dates'), '20261231/20270103')
  assert.equal(q.get('recur'), 'RRULE:FREQ=WEEKLY;UNTIL=20270401')
  assert.equal(
    params({ ...e, repeat: 'daily', until: '2027-02-08' }).get('recur'),
    'RRULE:FREQ=DAILY;UNTIL=20270208T145959Z',
  )
})
test('例外付きは選択回のみ。同期先を持つ予定は対象外', () => {
  const v = { ...e, repeat: 'weekly', skip: ['2027-01-07'] }
  const q = new URL(googleDraft(v, '2027-01-14')).searchParams
  assert.equal(draftScope(v), 'instance')
  assert.equal(q.get('dates'), '20270114T143000Z/20270114T153000Z')
  assert.ok(!q.has('recur'))
  const s = { events: [e], google: { books: [{ links: [{ local: e.id }] }] } }
  assert.deepEqual(exportable(s), [])
  assert.deepEqual(exportable({ events: [e], google: { key: 'test', books: [] } }), [])
})
test('まとめて書き出すときも予定のみ。改行の混入と日本語の折り返しを処理する', () => {
  const title = '🎵旅行'.repeat(19) + ';,\r\nEND:VEVENT'
  const v = { ...e, repeat: 'weekly', skip: ['2027-01-07'], title }
  const s = {
    events: [v, { ...e, id: 'b'.repeat(32), all: true, start: '', span: 2 }],
    tasks: [{ title: 'TASK' }],
    routines: [{ title: 'ROUTINE' }],
    files: [{ title: 'NOTE' }],
  }
  const result = calendarFile(s, Date.parse('2026-01-01T00:00:00Z'))
  assert.ok(result.endsWith('END:VCALENDAR\r\n'))
  assert.equal(result.split('\r\nEND:VEVENT\r\n').length, 3)
  assert.ok(result.includes('DTSTART;TZID=Asia/Tokyo:20261231T233000'))
  assert.ok(result.includes('DTEND;TZID=Asia/Tokyo:20270101T003000'))
  assert.ok(result.includes('DTEND;VALUE=DATE:20270103'))
  assert.ok(result.includes('EXDATE;TZID=Asia/Tokyo:20270107T233000'))
  assert.ok(result.split('\r\n').every((line) => Buffer.byteLength(line) <= 75))
  assert.ok(result.replaceAll('\r\n ', '').includes('🎵旅行'.repeat(19) + '\\;\\,\\nEND:VEVENT'))
  assert.ok(!/PRIVATE|TASK|ROUTINE|NOTE/.test(result))
})
