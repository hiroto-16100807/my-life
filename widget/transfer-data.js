// この関数はブラウザと Scriptable の両方で実行する。読み込む項目を明示し、
// アプリ本体の記録やクリップボードにあった別の情報を取り込まない。
export function readTransfer(raw, ticket = '') {
  if (typeof raw !== 'string' || raw.length > 2000000) return null
  try {
    const s = JSON.parse(raw)
    function require(ok) {
      if (!ok) throw Error('予定の形式を確認してください')
    }
    function date(v) {
      return (
        typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && new Date(v).toISOString().slice(0, 10) === v
      )
    }
    function time(v) {
      return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
    }
    function entry(x, task = false) {
      require(
        typeof x.title === 'string' && x.title.length <= 180 && (date(x.date) || (task && x.date === '')),
      )
      return { title: x.title, date: x.date }
    }
    function list(arr, parse) {
      require(Array.isArray(arr))
      return arr.map((x) => parse(x))
    }
    function dates(arr) {
      require(Array.isArray(arr) && arr.every(date))
      return arr
    }
    require(s && s.v === 2 && ['dark', 'light'].includes(s.theme))
    require(
      typeof s.stamp === 'string' &&
        s.stamp.length === 16 &&
        date(s.stamp.slice(0, 10)) &&
        s.stamp[10] === 'T' &&
        time(s.stamp.slice(11)),
    )
    require(
      typeof s.glyphs === 'string' &&
        s.glyphs.length < 6000 &&
        s.glyphs.length % 4 === 0 &&
        /^[A-Za-z0-9+/]*={0,2}$/.test(s.glyphs),
    )
    const id = s.ticket ?? ''
    require(
      typeof id === 'string' && (id === '' || /^[0-9a-f]{32}$/.test(id)) && (!ticket || id === ticket),
    )
    const sent = s.sent ?? Date.parse(s.stamp + ':00+09:00')
    require(
      Number.isSafeInteger(sent) &&
        sent >= 0 &&
        sent <= 253402214400000 &&
        new Date(sent + 9 * 3600000).toISOString().slice(0, 16) === s.stamp,
    )
    return {
      v: 2,
      ticket: id,
      sent,
      stamp: s.stamp,
      theme: s.theme,
      glyphs: s.glyphs,
      events: list(s.events, (e) => {
        require(
          (e.start === '' || time(e.start)) &&
            typeof e.color === 'string' &&
            /^#[a-f0-9]{6}$/i.test(e.color) &&
            ['none', 'daily', 'weekly', 'monthly'].includes(e.repeat) &&
            (e.until === '' || date(e.until)),
        )
        return {
          ...entry(e),
          start: e.start,
          color: e.color,
          repeat: e.repeat,
          until: e.until,
          skip: dates(e.skip),
        }
      }),
      tasks: list(s.tasks, (t) => {
        require(
          (t.time === '' || time(t.time)) &&
            Number.isSafeInteger(t.completed) &&
            t.completed >= 0 &&
            t.completed < 253402214400000,
        )
        return { ...entry(t, true), time: t.time, completed: t.completed }
      }),
      routines: list(s.routines, (r) => {
        require(
          (r.time === '' || time(r.time)) &&
            ['daily', 'weekly', 'monthly', 'weekday', 'weekend'].includes(r.kind) &&
            Number.isInteger(r.nth) &&
            r.nth >= 1 &&
            r.nth <= 31 &&
            Array.isArray(r.days) &&
            r.days.every((n) => Number.isInteger(n) && n >= 0 && n < 7),
        )
        return { ...entry(r), time: r.time, kind: r.kind, nth: r.nth, days: r.days, done: dates(r.done) }
      }),
    }
  } catch {
    return null
  }
}
