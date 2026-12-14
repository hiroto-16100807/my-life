import { agendaFor, occurs, routineDay } from '../js/agenda.js'
import { paintAgenda } from './card.js'
import { readGlyphs, makeGlyphs, labels } from './bitmap.js'
import { runWidget } from './scriptable.js'

// ブラウザと Scriptable の両方で同じ判定・描画関数を使う。個人データはコードに入れない。
export async function widgetSource() {
  let fixed = ''
  try {
    await document.fonts.load('16px DotGothic16', '曜日')
    fixed = makeGlyphs([labels])
  } catch {}
  return [
    '// My Life for Scriptable 1.2.1 • 保存名 MyLife',
    '// タップで My Life のホームを標準ブラウザで開きます。',
    '// DotGothic16 • SIL Open Font License 1.1 • https://github.com/fontworks-fonts/DotGothic16',
    routineDay,
    occurs,
    agendaFor,
    readGlyphs,
    paintAgenda,
    runWidget,
    'await runWidget(' + JSON.stringify(fixed) + ')',
  ].join('\n\n')
}
export async function installPanel(box) {
  box.innerHTML = `
   <div class="stack">
     <button id="widgetCopy" type="button" class="primary wide" disabled>コードを準備中…</button>
     <span role="status" id="copyStatus"></span>
     <a class="soft wide" href="scriptable:///open/MyLife">Scriptable で MyLife を開く</a>
     <details><summary>コードを表示</summary><textarea aria-label="Scriptable用コード" rows="5" readonly></textarea></details>
   </div>`
  const copy = box.querySelector('#widgetCopy'),
    area = box.querySelector('textarea'),
    status = box.querySelector('#copyStatus')
  const code = await widgetSource()
  area.value = code
  copy.textContent = 'コードをコピー'
  copy.disabled = false
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code)
      status.textContent = 'コピーしました。次に MyLife のコードを貼り替えます。'
    } catch {
      area.parentElement.open = true
      area.focus()
      area.select()
      status.textContent = '下のコードをすべて選択してコピーしてください。'
    }
  }
}
