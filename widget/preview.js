import { agendaFor } from '../js/agenda.js'
import { paintAgenda } from './card.js'
import { readGlyphs, makeGlyphs, labels } from './bitmap.js'

export function preview(canvas, snapshot, date) {
  const ctx = canvas.getContext('2d')
  const pen = {
    start(w, h, c) {
      canvas.width = w * 3
      canvas.height = h * 3
      ctx.scale(3, 3)
      ctx.fillStyle = c
      ctx.fillRect(0, 0, w, h)
    },
    fill(rects, c) {
      ctx.fillStyle = c
      ctx.beginPath()
      for (const r of rects) ctx.rect(...r)
      ctx.fill()
    },
    line(pts, width, c) {
      ctx.beginPath()
      ctx.moveTo(...pts[0])
      for (const pt of pts.slice(1)) ctx.lineTo(...pt)
      ctx.lineWidth = width
      ctx.strokeStyle = c
      ctx.stroke()
    },
    dot(x, y, r, c) {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    },
    native(t, x, y, size, c, bold, max) {
      ctx.fillStyle = c
      ctx.textBaseline = 'middle'
      ctx.font = (bold ? 'bold ' : '') + size + 'px sans-serif'
      ctx.fillText(t, x, y, max)
    },
  }
  const glyphs = new Map()
  for (const encoded of [makeGlyphs([labels]), snapshot.glyphs]) {
    if (encoded)
      readGlyphs(
        Uint8Array.from(atob(encoded), (b) => b.charCodeAt(0)),
        glyphs,
      )
  }
  const rows = agendaFor(snapshot, date, date)
  paintAgenda(pen, { ...snapshot, synced: true }, date, 'medium', rows, glyphs)
  canvas.setAttribute(
    'aria-label',
    '今日の予定　' +
      (rows
        .slice(0, 4)
        .map((r) => r.caption + ' ' + r.x.title)
        .join('、') || '今日の予定はありません'),
  )
}
