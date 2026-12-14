import { agendaFor, occurs, routineDay } from '../js/agenda.js'
import { paintAgenda } from './card.js'
import { readGlyphs, makeGlyphs, labels } from './bitmap.js'
import { runWidget } from './runtime.js'

// ブラウザと Scriptable の両方で同じ判定・描画関数を使う。個人データはコードに入れない。
export async function widgetSource() {
  let fixed = ''
  try {
    await document.fonts.load('16px DotGothic16', '曜日')
    fixed = makeGlyphs([labels])
  } catch {}
  return [
    '// My Life for Scriptable 1.2 • 保存名 MyLife',
    '// タップ時にショートカット MyLifeOpen を実行します。',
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
export const shortcutSteps = `
  <ol class="steps">
    <li>iPhoneの「ショートカット」で「＋」→「アプリを開く」を追加します。</li>
    <li>青い「アプリ」を押して <b>My Life</b> を探します。候補にあれば選んでください。「URLを開く」は使いません。</li>
    <li>名前を <b>MyLifeOpen</b> にして保存し、実行していつもの記録が開くことを確認します。</li>
  </ol>
  <p class="copy"><b>候補に出ない場合</b>　このiPhoneではウィジェットから直接起動できません。予定の表示は使えます。ショートカットを作成できない場合、タップするとショートカットが見つからない旨の表示が出ることがあります。</p>`
