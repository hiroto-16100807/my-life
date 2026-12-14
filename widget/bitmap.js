// 端末間でフォントを取得しないよう、表示に使う文字だけを 16 ドットの字形にする。
export function makeGlyphs(strings, limit = 72) {
  if (!document.fonts?.check('16px DotGothic16', '曜日')) return ''
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.font = '16px DotGothic16'
  ctx.textBaseline = 'middle'
  let bytes = '',
    count = 0
  for (const ch of new Set(strings.join(''))) {
    if (count >= limit) break
    const code = ch.codePointAt(0)
    if (code > 65535 || code < 32 || code === 0xfe0f) continue
    ctx.clearRect(0, 0, 16, 16)
    ctx.fillText(ch, 0, 8)
    const width = ctx.measureText(ch).width <= 9 ? 8 : 16
    const pixels = ctx.getImageData(0, 0, 16, 16).data
    let bits = ''
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < width; x += 8) {
        let byte = 0
        for (let dx = 0; dx < 8; dx++) byte = byte * 2 + Number(pixels[(y * 16 + x + dx) * 4 + 3] >= 100)
        bits += String.fromCharCode(byte)
      }
    if (ch !== ' ' && !bits.replace(/\x00/g, '')) continue
    bytes += String.fromCharCode(code >> 8, code & 255, width) + bits
    count++
  }
  return btoa(bytes)
}

export function readGlyphs(bytes, map) {
  let k = 0
  while (k + 3 <= bytes.length) {
    const ch = String.fromCharCode((bytes[k++] & 255) * 256 + (bytes[k++] & 255)),
      width = bytes[k++]
    if ((width !== 8 && width !== 16) || k + 2 * width > bytes.length) break
    const lines = []
    for (let y = 0; y < 16; y++) {
      let start = -1
      for (let x = 0; x <= width; x++) {
        const on = x < width && bytes[k + (x >> 3)] & (128 >> (x % 8))
        if (on && start === -1) start = x
        else if (!on && start !== -1) {
          lines.push([start, y, x - start])
          start = -1
        }
      }
      k += width / 8
    }
    map.set(ch, { width, lines })
  }
}
export const labels = '0123456789: 月火水木金土日曜日今日の予定終日超過未定期限日課はありませんほか件…'
