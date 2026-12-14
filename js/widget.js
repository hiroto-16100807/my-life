import { data, save } from './storage.js'
import { today, jst } from './dates.js'
import { $, actions, btn, sheet, external, close, check } from './ui.js'
import { colorFor } from './genres.js'
import { agendaFor } from './agenda.js'
import { installPanel } from '../widget/safari-setup.js'
import { makeGlyphs } from '../widget/bitmap.js'
import { preview } from '../widget/preview.js'

// 当日以降に必要な情報だけを反映する。時刻判定は日本時間で行う。
export function widgetData(state, d, theme = 'light') {
  const base = (x) => ({ title: Array.from(x.title).slice(0, 34).join(''), date: x.date })
  const snap = {
    v: 2,
    stamp: jst(),
    theme,
    glyphs: '',
    events: state.events
      .filter((e) => e.date >= d || (e.repeat !== 'none' && (!e.until || e.until >= d)))
      .map((e) => ({
        ...base(e),
        start: e.start,
        color: colorFor(e.color),
        repeat: e.repeat,
        until: e.until,
        skip: e.skip.filter((s) => s >= d),
      })),
    tasks: state.tasks
      .filter((t) => !t.completed || t.date >= d || jst(t.completed).startsWith(d))
      .map((t) => ({
        ...base(t),
        time: t.time,
        completed: t.completed ? Date.parse(jst(t.completed).slice(0, 10) + 'T00:00:00+09:00') : 0,
      })),
    routines: state.routines
      .filter((r) => !r.deleted)
      .map((r) => ({
        ...base(r),
        time: r.time,
        kind: r.kind,
        nth: r.nth,
        days: r.days,
        done: r.done.filter((day) => day >= d),
      })),
  }
  try {
    const rows = agendaFor(snap, d, d)
    snap.glyphs = makeGlyphs(
      [...rows.slice(0, 4).map((r) => r.x), ...snap.events, ...snap.tasks, ...snap.routines].map((x) =>
        Array.from(x.title).slice(0, 14).join(''),
      ),
      64,
    )
  } catch {}
  return snap
}
export function widgetGuide() {
  return `<p class="copy">ホームの「今日の予定」を、日付と一緒に表示します。予定を変更したら、もう一度反映してください。</p>
 <div class="wrap">${btn('widgetSetup', '設定・更新', 'smartphone')}${btn('widgetPush', '今日の予定を反映', 'refresh-cw', '', 'primary')}</div>
 <small>タップするとSafariなどの標準ブラウザでホームが開きます。ショートカットの設定は不要です。</small>`
}

actions.widgetSetup = async () => {
  sheet(
    'ウィジェットの設定',
    `
  <h2>1　Scriptableのコードを更新</h2>
  <p class="copy">コードをコピーし、Scriptable の MyLife の「…」から、今のコードをすべて貼り替えて保存します。</p>
  <div id="widgetSource"></div>
  <h2>2　今日の予定を反映</h2>
  <p class="copy">この画面を閉じて「今日の予定を反映」を押します。横長の中サイズがおすすめです。</p>
  <p class="copy">タップすると標準ブラウザでホームが開きます。Safariとホーム画面版で記録が分かれることがあります。入力や反映はいつものアイコンから行ってください。</p>
  <details><summary>初めて追加する場合</summary><p class="copy">${external('https://apps.apple.com/app/scriptable/id1405459188', 'Scriptable')} の「＋」からコードを貼り付け、名前を MyLife にします。ホーム画面を長押しして「編集」→「ウィジェットを追加」→「Scriptable」で横長サイズを追加します。ウィジェットを長押しして「ウィジェットを編集」→「Script」で MyLife を選びます。</p></details>
  <small>更新のタイミングはiOSが決めます。表示が変わらないときは「ウィジェットを編集」→「Script」で MyLife を選び直してください。</small>
  ${btn('widgetClear', 'Scriptable側の予定を消去', 'trash-2', '', 'red')}`,
  )
  await installPanel($('#widgetSource'))
}
const scheme = 'scriptable:///run/MyLife?'
actions.widgetPush = async () => {
  sheet('今日の予定を反映', '<p id="widgetLoading">表示を準備しています…</p>')
  const loading = $('#widgetLoading')
  try {
    await document.fonts.load('16px DotGothic16', '曜日')
  } catch {}
  if (!loading.isConnected) return
  const d = today()
  const snap = widgetData(data, d, document.documentElement.dataset.theme)
  const payload = JSON.stringify(snap)
  const url = scheme + 'ml=' + encodeURIComponent(payload),
    long = url.length > 7500
  const first = data.settings.homeOnResume === undefined
  sheet(
    '今日の予定を反映',
    `
    <canvas class="agendaPreview" role="img" width="1032" height="480"></canvas>
    <p class="copy">今日以降の表示に必要な予定・タスク・日課の名前、日時、色、繰り返し、完了状態をScriptableに渡します。メモや画像は含みません。</p>
    ${first ? '<small>旧版をお使いの場合は、先に「設定・更新」でコードを貼り替えてください。</small>' : ''}
    ${check('再表示したらホームに戻る', 'homeOnResume', data.settings.homeOnResume !== false)}
    <small>ホーム画面版を開き直すたびに先頭に戻ります。メモ編集中や入力画面はそのまま残します。</small>
    ${long ? '<p class="warning">件数が多いためクリップボードを使います。ほかのApple端末に共有される場合があります。Scriptableでペーストを許可してください。</p>' : ''}
    <button id="sendWidget" class="primary">${long ? 'コピーしてScriptableを開く' : 'Scriptableを開いて反映'}</button>
    ${btn('widgetSetup', '設定・更新', '', '', 'plain')}`,
  )
  preview($('.agendaPreview'), snap, d)
  const button = $('#sendWidget')
  button.onclick = async () => {
    button.disabled = true
    const homeOnResume = $('[name=homeOnResume]').checked
    try {
      const copy = long ? navigator.clipboard.writeText(payload) : Promise.resolve()
      await Promise.all([
        copy,
        save((s) => {
          s.settings.homeOnResume = homeOnResume
        }),
      ])
      if (!button.isConnected) return
      close()
      location.href = long ? scheme + 'clip=1' : url
    } catch {
      button.textContent = '準備できませんでした。空き容量や権限を確認してください。'
      button.disabled = false
    }
  }
}
actions.widgetClear = () => {
  sheet(
    'ウィジェットのデータを消去',
    `<p>Scriptableに送った予定だけを消します。My Lifeの記録はそのまま残ります。</p>${btn('confirmWidgetClear', 'Scriptableを開いて消去', 'trash-2', '', 'danger')}`,
  )
}
actions.confirmWidgetClear = () => {
  location.href = scheme + 'reset=1'
}
