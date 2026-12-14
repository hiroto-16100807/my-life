// ホームの日付カードと同じ情報を、中サイズでは 344 × 160 pt の領域に描く。
// アプリ内のプレビューと、Scriptable の DrawContext が同じ座標を使う。
export function paintAgenda(p, snapshot, date, family, rows, glyphs) {
  const small = family === 'small',
    large = family === 'large'
  const w = small ? 160 : 344,
    h = large ? 360 : 160
  const dark = snapshot.theme === 'dark'
  const bg = dark ? '#303037' : '#ebebee',
    ink = dark ? '#f3f3f5' : '#303035'
  const sub = dark ? '#dbdbe0' : '#505058',
    muted = dark ? '#bebec6' : '#62626c'
  const rule = dark ? '#505059' : '#ceced4'
  const teal = dark ? '#91d4c9' : '#18716c',
    violet = dark ? '#d0abe7' : '#775795'
  const weekday = '日月火水木金土'[new Date(date).getUTCDay()] + '曜日'
  const month = String(Number(date.slice(5, 7))),
    day = String(Number(date.slice(-2)))
  p.start(w, h, bg)
  function text(value, x, y, size, color, max = 400, bold = false) {
    const units = (ch) => glyphs.get(ch)?.width || (/^[ -~]$/.test(ch) ? 8 : 16)
    const chars = Array.from(value)
    const scale = size / 16
    let length = 0,
      end = 0
    for (const ch of chars) {
      if (length + units(ch) * scale > max) break
      length += units(ch) * scale
      end++
    }
    if (end < chars.length) {
      while (end && length + size > max) length -= units(chars[--end]) * scale
      chars.splice(end, Infinity, '…')
    }
    if (chars.some((c) => !glyphs.has(c))) {
      p.native(chars.join(''), x, y, size, color, bold, max)
      return x + length
    }
    const rects = []
    const weight = bold ? 0.34 : 0.06
    for (const c of chars) {
      const g = glyphs.get(c)
      for (const [left, top, width] of g.lines)
        rects.push([x + scale * left, y + scale * (top - 8), scale * width + weight, scale + weight])
      x += g.width * scale
    }
    if (rects.length) p.fill(rects, color)
    return x
  }
  function line(color, pts, thickness = 1.25) {
    p.line(pts, thickness, color)
  }
  function symbol(type, x, y, color) {
    function path(...points) {
      line(
        color,
        points.map(([a, b]) => [x + a, y + b]),
      )
    }
    if (type === 'event') p.dot(x, y, 4.6, color)
    if (type === 'task') {
      for (const dy of [-3.1, 3.1]) {
        path([-6, dy], [-4.7, dy + 1.3], [-2, dy - 1.5])
        path([0, dy], [5.5, dy])
      }
    }
    if (type === 'routine') {
      path([-6, 0], [-6, -2], [-4.5, -3.5], [3, -3.5])
      path([1, -5.5], [3, -3.5], [1, -1.5])
      path([6, 0], [6, 2], [4.5, 3.5], [-3, 3.5])
      path([-1, 1.5], [-3, 3.5], [-1, 5.5])
    }
    if (type === 'calendar') {
      path([-6, -5], [6, -5], [6, 6], [-6, 6], [-6, -5])
      path([-6, -1.5], [6, -1.5])
      for (const dx of [-3, 3]) path([dx, -7], [dx, -3.7])
      for (const dx of [-3, 0, 3]) for (const dy of [1, 3.5]) p.dot(x + dx, y + dy, 0.55, color)
    }
  }
  const split = small ? 0 : 116,
    x = small ? 14 : split + 13
  const mid = h / 2,
    n = rows.length,
    count = Math.min(4, n)
  const pitch = small ? 20 : large ? 36 : 24
  const more = n > count
  const headerY = small ? 49 : mid - (count ? count * pitch + (more ? 17 : 0) : 26) / 2
  if (small) {
    text(month + '月' + day + '日', 14, 22, 17, ink, 75, true)
    text(weekday, 90, 23, 12, sub)
    line(
      rule,
      [
        [14, 35],
        [w - 14, 35],
      ],
      1,
    )
  } else {
    const dateWidth = (month.length + day.length) * 12.5 + 34
    let at = text(month, (split - dateWidth) / 2, mid - 12, 25, ink, 100, true)
    at = text('月', at, mid - 9, 17, ink, 30, true)
    at = text(day, at, mid - 12, 25, ink, 100, true)
    text('日', at, mid - 9, 17, ink, 30, true)
    text(weekday, (split - dateWidth) / 2, mid + 17, 15, sub)
    const reach = Math.max(50, mid - headerY + 14)
    line(
      rule,
      [
        [split, mid - reach],
        [split, mid + reach],
      ],
      1,
    )
    line(
      muted,
      [
        [w - 21, mid - 4],
        [w - 17, mid],
        [w - 21, mid + 4],
      ],
      1.4,
    )
  }
  symbol('calendar', x + 6, headerY, ink)
  text('今日の予定', x + 19, headerY, small ? 13 : 15, ink, 115, true)
  if (!n)
    text(
      snapshot.synced ? '今日の予定はありません' : 'My Life で予定を反映',
      x,
      headerY + pitch,
      small ? 11 : 12,
      muted,
      small ? 135 : 187,
    )
  for (let i = 0; i < count; i++) {
    const row = rows[i],
      y = headerY + (i + 1) * pitch
    const color = row.type === 'event' ? row.color : row.type === 'task' ? teal : violet
    symbol(row.type, x + 6, y, color)
    text(row.caption, x + 17, y, small ? 11 : 12, sub, 34)
    const tx = x + (small ? 49 : 53)
    const end = text(
      row.x.title,
      tx,
      y,
      small ? 12 : 14,
      row.done ? muted : ink,
      w - tx - (small ? 12 : 30),
    )
    if (row.done)
      line(
        muted,
        [
          [tx, y],
          [end, y],
        ],
        1,
      )
  }
  if (more)
    text('ほか ' + (n - count) + ' 件', x, headerY + count * pitch + (small ? 15 : 18), 11, muted, 125)
}
