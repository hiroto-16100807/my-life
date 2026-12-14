import { installPanel, shortcutSteps } from './installer.js'
import { preview } from './preview.js'
import { makeGlyphs } from './bitmap.js'
import { today } from '../js/dates.js'
const d = today()
document.querySelector('#shortcutGuide').innerHTML = shortcutSteps
installPanel(document.querySelector('#widgetUpdate')).then(() => {
  // 更新手順ページの表示見本。利用者のデータベースには接続しない。
  preview(
    document.querySelector('#example'),
    {
      events: [{ title: '朝のミーティング', date: d, start: '09:00', color: '#cc5042', skip: [] }],
      tasks: [{ title: '本を返す', date: '', time: '' }],
      routines: [{ title: 'ストレッチ', kind: 'daily', date: d, time: '', done: [] }],
      glyphs: makeGlyphs(['朝のミーティング本を返すストレッチ']),
    },
    d,
  )
})
