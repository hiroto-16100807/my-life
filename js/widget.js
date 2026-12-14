import { data } from './storage.js'
import { today, jst } from './dates.js'
import { $, actions, btn, sheet, esc, external } from './ui.js'

// ウィジェットに必要な項目だけを渡す。メモ本文・予定・画像・過去の達成履歴は含めない。
export function widgetData(state, d) {
  const base = (x) => ({ title: Array.from(x.title).slice(0, 34).join(''), date: x.date, time: x.time })
  return {
    v: 1,
    stamp: jst(),
    tasks: state.tasks.filter((t) => !t.completed).map(base),
    routines: state.routines
      .filter((r) => !r.deleted)
      .map((r) => ({
        ...base(r),
        kind: r.kind,
        nth: r.nth,
        days: r.days,
        done: r.done.includes(d) ? d : '',
      })),
  }
}
export function widgetGuide() {
  return `<p class="copy">iPhoneのホーム画面に、今日のやることとルーティンを表示できます。無料のScriptableを使います。</p>
 <div class="wrap">${btn('widgetSetup', '設定方法を見る', 'smartphone')}${btn('widgetPush', 'リストを反映', 'refresh-cw', '', 'primary')}</div>
 <small>変更後は「リストを反映」を押してください。表示をタップするとWeb版のホームが開きます。</small>`
}
let code = ''
actions.widgetSetup = async () => {
  sheet(
    'ウィジェットの設定',
    `<ol class="steps"><li>iPhoneに ${external('https://apps.apple.com/app/scriptable/id1405459188', 'Scriptable')} をインストールします。</li>
 <li>下の「コードをコピー」を押し、Scriptableの「＋」から貼り付けます。スクリプト名を <b>MyLife</b>（空白なし）にして保存します。</li>
 <li>My Lifeの設定に戻り「リストを反映」を押します。Scriptableに切り替わり、見本が表示されます。</li>
 <li>ホーム画面の空白を長押しし「編集」→「ウィジェットを追加」→ Scriptable の中または大サイズを追加します。</li>
 <li>追加したウィジェットを長押しし「ウィジェットを編集」→「Script」で <b>MyLife</b> を選びます。</li></ol>
 <div id="widgetSource">コードを準備中…</div>
 <p class="sub">更新タイミングはiOSが決めます。日付は日本時間で切り替わります。ホーム画面とSafariで保存領域が異なる場合があります。</p>
 ${btn('widgetClear', 'Scriptable側のリストを消去', 'trash-2', '', 'red')}`,
  )
  const box = $('#widgetSource')
  try {
    const res = await fetch('./widget/MyLife.js')
    if (!res.ok) throw Error()
    code = await res.text()
    box.innerHTML =
      btn('widgetCopy', 'コードをコピー', 'copy', '', 'primary wide') +
      `<details><summary>コードを表示</summary><textarea readonly rows="5" aria-label="Scriptable用コード">${esc(code)}</textarea></details>`
  } catch {
    box.textContent = 'コードの読み込みに失敗しました。オンラインで開き直してください。'
  }
}
actions.widgetCopy = async (_, button) => {
  try {
    await navigator.clipboard.writeText(code)
    button.textContent = 'コピーしました'
  } catch {
    const t = $('#widgetSource textarea')
    t.parentElement.open = true
    t.focus()
    t.select()
    button.textContent = '下のコードをコピーしてください'
  }
}
const scheme = 'scriptable:///run/MyLife?'
actions.widgetPush = () => {
  const payload = JSON.stringify(widgetData(data, today()))
  const url = scheme + 'ml=' + encodeURIComponent(payload),
    long = url.length > 7500
  sheet(
    'ウィジェットに反映',
    `<p class="copy">未完了のタスクと登録中のルーティンの名前・期限・繰り返し・本日の達成状況を、このiPhoneのScriptableに渡します。メモや過去の履歴は含みません。</p>
 <p class="sub">リストはホーム画面から見えるようになります。変更したらもう一度反映してください。My Lifeから削除した後も、再反映するまでScriptableのコピーは残ります。</p>
 ${long ? '<p class="warning">件数が多いためクリップボードを使います。ほかのApple端末に共有される場合があります。Scriptableでペーストを許可してください。</p>' : ''}
 <button id="sendWidget" class="primary">${long ? 'コピーしてScriptableを開く' : 'Scriptableを開いて反映'}</button>
 ${btn('widgetSetup', '初回の設定方法', '', '', 'plain')}`,
  )
  $('#sendWidget').onclick = async () => {
    if (!long) {
      location.href = url
      return
    }
    try {
      await navigator.clipboard.writeText(payload)
      location.href = scheme + 'clip=1'
    } catch {
      $('#sendWidget').textContent = 'コピーできませんでした。権限を確認してください。'
    }
  }
}
actions.widgetClear = () => {
  sheet(
    'ウィジェットのデータを消去',
    `<p>Scriptableに送ったリストだけを消します。My Lifeの記録はそのまま残ります。</p>${btn('confirmWidgetClear', 'Scriptableを開いて消去', 'trash-2', '', 'danger')}`,
  )
}
actions.confirmWidgetClear = () => {
  location.href = scheme + 'reset=1'
}
