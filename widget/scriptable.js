// Scriptable 用。受信データを URL や外部のサーバーに転送しない。
export async function runWidget(fixedGlyphs) {
  const files = FileManager.local()
  const store = files.joinPath(files.libraryDirectory(), 'my-life-widget-v1.json')
  const params = args.queryParameters || {}
  const day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)
  const family = config.widgetFamily || 'medium'
  const widget = new ListWidget()
  function valid(s) {
    const date = (x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x)
    const hasTitle = (x) => x && typeof x.title === 'string' && x.title.length <= 180
    const time = (x) => typeof x === 'string' && (x === '' || /^\d\d:\d\d$/.test(x))
    return (
      s &&
      s.v === 2 &&
      typeof s.glyphs === 'string' &&
      s.glyphs.length < 6000 &&
      /^[A-Za-z0-9+/]*={0,2}$/.test(s.glyphs) &&
      Array.isArray(s.events) &&
      Array.isArray(s.tasks) &&
      Array.isArray(s.routines) &&
      s.events.every(
        (e) =>
          hasTitle(e) &&
          date(e.date) &&
          time(e.start) &&
          /^#[a-f0-9]{6}$/i.test(e.color) &&
          Array.isArray(e.skip) &&
          e.skip.every(date),
      ) &&
      s.tasks.every(
        (x) =>
          hasTitle(x) &&
          (x.date === '' || date(x.date)) &&
          time(x.time) &&
          Number.isSafeInteger(x.completed) &&
          x.completed >= 0 &&
          x.completed < 253402214400000,
      ) &&
      s.routines.every(
        (r) =>
          hasTitle(r) &&
          date(r.date) &&
          time(r.time) &&
          Array.isArray(r.days) &&
          Array.isArray(r.done) &&
          r.done.every(date),
      )
    )
  }
  if (!config.runsInWidget) {
    if (params.reset === '1') {
      if (files.fileExists(store)) files.remove(store)
    } else if (params.ml || params.clip === '1') {
      const raw = params.ml || Pasteboard.pasteString()
      if (!valid(JSON.parse(raw)))
        throw Error('ホーム画面の My Life を更新してから「今日の予定を反映」を押してください。')
      files.writeString(store, raw)
    }
  }
  let snapshot = { v: 2, synced: false, theme: 'light', tasks: [], events: [], routines: [], glyphs: '' }
  if (files.fileExists(store)) {
    const s = JSON.parse(files.readString(store))
    if (valid(s)) snapshot = { ...s, synced: true }
  }
  const map = new Map()
  for (const encoded of [fixedGlyphs, snapshot.glyphs]) {
    if (encoded) readGlyphs(Data.fromBase64String(encoded).getBytes(), map)
  }
  const dc = new DrawContext()
  const pen = {
    start(w, h, bg) {
      dc.size = new Size(w, h)
      dc.opaque = true
      dc.respectScreenScale = true
      dc.setFillColor(new Color(bg))
      dc.fillRect(new Rect(0, 0, w, h))
    },
    fill(rects, c) {
      const path = new Path()
      path.addRects(rects.map((a) => new Rect(...a)))
      dc.setFillColor(new Color(c))
      dc.addPath(path)
      dc.fillPath()
    },
    line(points, width, c) {
      const path = new Path()
      path.move(new Point(...points[0]))
      for (const pt of points.slice(1)) path.addLine(new Point(...pt))
      dc.setLineWidth(width)
      dc.setStrokeColor(new Color(c))
      dc.addPath(path)
      dc.strokePath()
    },
    dot(x, y, r, c) {
      dc.setFillColor(new Color(c))
      dc.fillEllipse(new Rect(x - r, y - r, r * 2, r * 2))
    },
    native(value, x, y, size, c, bold, max) {
      dc.setTextColor(new Color(c))
      dc.setFont(bold ? Font.boldSystemFont(size) : Font.systemFont(size))
      dc.drawTextInRect(value, new Rect(x, y - size * 0.64, max, size * 1.35))
    },
  }
  paintAgenda(pen, snapshot, day, family, agendaFor(snapshot, day, day), map)
  widget.backgroundImage = dc.getImage()
  widget.setPadding(0, 0, 0, 0)
  widget.addSpacer()
  widget.url = 'https://hiroto-16100807.github.io/my-life/'
  widget.refreshAfterDate = new Date(
    Math.min(Date.now() + 30 * 60000, Date.parse(day + 'T15:00:00Z') + 5000),
  )
  Script.setWidget(widget)
  if (!config.runsInWidget) await widget.presentMedium()
  Script.complete()
}
