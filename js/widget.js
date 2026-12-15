import { data, save, uid } from './storage.js'
import { today, jst, add } from './dates.js'
import { $, actions, btn, sheet, external, check, esc } from './ui.js'
import { colorFor } from './genres.js'
import { agendaFor, occurs } from './agenda.js'
import { installPanel } from '../widget/transfer-setup.js'
import { makeGlyphs } from '../widget/bitmap.js'
import { readTransfer } from '../widget/transfer-data.js'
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
      .flatMap((e) => {
        const event = {
          ...base(e),
          start: e.start,
          color: colorFor(e.color),
          repeat: e.repeat,
          until: e.until,
          skip: e.skip.filter((s) => s >= d),
        }
        // 旧ウィジェットの形式にない Google の詳細規則は、次の 1 年分を日付に展開する。
        if (!e.rules?.length) return event
        const dates = []
        for (let n = 0; n <= 365; n++) {
          const date = add(d, n)
          if (occurs(e, date)) dates.push({ ...event, date, repeat: 'none', until: '', skip: [] })
        }
        return dates
      }),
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
const scheme = 'scriptable:///run/MyLife?'
const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches
export function widgetGuide() {
  return `<p class="copy">予定を入力したホーム画面のアイコンから反映してください。変更後はもう一度反映します。</p>
 <div class="wrap">${btn('widgetSetup', '設定・更新', 'smartphone')}${btn('widgetPush', '今日の予定を反映', 'refresh-cw', '', 'primary')}</div>
 <small>Safariには表示用のコピーを渡します。Safariでの変更はホーム画面版には戻りません。</small>`
}
actions.widgetSetup = async () => {
  sheet(
    'ウィジェットの設定',
    `
  <h2>1　Scriptable を更新する</h2>
  <p class="copy">コードをコピーし、Scriptable の MyLife の「…」でコードをすべて貼り替えて保存します。名前は MyLife のままです。</p>
  <div id="widgetSource"></div>
  <h2>2　予定のある画面から反映する</h2>
  <p class="copy">ホーム画面の lifestyle で「今日の予定を反映」→「コピーしてScriptableを開く」を押します。Safariが開いたら「予定を受け取る」を押し、ペーストを許可します。</p>
  <details><summary>初めて追加する場合</summary><p class="copy">${external('https://apps.apple.com/app/scriptable/id1405459188', 'Scriptable')} の「＋」からコードを貼り付け、名前を MyLife にします。ホーム画面を長押しして「編集」→「ウィジェットを追加」→「Scriptable」で横長サイズを追加します。ウィジェットを長押しして「ウィジェットを編集」→「Script」で MyLife を選びます。</p></details>
  <details><summary>ウィジェットが変わらない場合</summary><p class="copy">iOSの更新には時間がかかることがあります。「ウィジェットを編集」→「Script」で MyLife を選び直してください。それでも変わらない場合は「今日の予定を反映」の「うまくいかない場合」を開いてください。</p></details>
  ${check('再表示したらホームに戻る', 'homeOnResume', data.settings.homeOnResume === true)}
  <small>ホーム画面版を開き直したときに先頭に戻ります。メモやフォームの編集中は移動しません。</small>
  ${btn('widgetClear', 'Scriptable側の予定を消去', 'trash-2', '', 'red')}`,
  )
  const pref = $('[name=homeOnResume]')
  pref.onchange = async () => {
    pref.disabled = true
    try {
      await save((s) => {
        s.settings.homeOnResume = pref.checked
      })
    } catch {
      pref.checked = !pref.checked
      pref.parentNode.after('設定を保存できませんでした。')
    } finally {
      pref.disabled = false
    }
  }
  await installPanel($('#widgetSource'))
}
actions.widgetPush = async () => {
  sheet('今日の予定を反映', '<p id="widgetLoading">表示を準備しています…</p>')
  const loading = $('#widgetLoading')
  try {
    await document.fonts.load('16px DotGothic16', '曜日')
  } catch {}
  if (!loading.isConnected) return
  const sent = Date.now(),
    d = today()
  const snap = {
    ...widgetData(data, d, document.documentElement.dataset.theme),
    ticket: uid(),
    sent,
    stamp: jst(sent),
  }
  const payload = JSON.stringify(snap)
  if (!readTransfer(payload)) {
    sheet(
      '予定を準備できませんでした',
      '<p>予定の形式や件数をご確認ください。前の表示は変更していません。</p>',
    )
    return
  }
  const rows = agendaFor(snap, d, d)
  const empty = !snap.events.length && !snap.tasks.length && !snap.routines.length
  const url = scheme + 'clip=1&safari=1&ticket=' + snap.ticket
  const direct = scheme + 'ml=' + encodeURIComponent(payload)
  const count = (type) => rows.filter((r) => r.type === type).length
  sheet(
    '今日の予定を反映',
    `
    <canvas class="agendaPreview" role="img" width="1032" height="480"></canvas>
    <b>予定 ${count('event')}件　タスク ${count('task')}件　日課 ${count('routine')}件</b>
    ${!standalone() ? '<p class="warning">ブラウザ側の予定です。いつもの予定が見えない場合は、ホーム画面の lifestyle から反映してください。</p>' : ''}
    ${empty ? check('空の内容でウィジェットの表示を置き換える', 'sendEmpty', false) : ''}
    <p class="copy">Scriptable でペーストを許可します。Safariが開いたら「予定を受け取る」を押してください。</p>
    <button id="sendWidget" class="primary wide">コピーしてScriptableを開く</button>
    <div id="sendResult" role="status" class="stack" hidden></div>
    <small>今日以降に必要な予定・タスク・日課の名前、日時、色、繰り返し、完了情報をコピーします。ほかのApple端末のクリップボードにも共有される場合があります。メモや画像は含みません。</small>
    <details id="widgetHelp"><summary>うまくいかない場合</summary><div class="stack">
    <p>Scriptable が開かないときは、ここで予定をコピーしてから Scriptable で MyLife を実行し「コピーした予定を読み込む」を押します。</p>
    <button type="button" id="copySchedule" class="soft">予定だけをコピー</button>
    <div id="copyInfo" role="status"></div>
    <p>ウィジェットだけ表示が変わらないときは、上のボタンで予定をコピーし、ウィジェットを長押し →「ウィジェットを編集」→「Parameter」にペーストします。後で解除するにはこの欄を空にしてください。</p>
    ${direct.length <= 1900 ? '<button type="button" class="soft" id="onlyWidget">コピーせずウィジェットだけ更新</button>' : ''}
    ${btn('widgetSetup', 'Scriptable のコードを更新', '', '', 'plain')}</div></details>`,
  )
  preview($('.agendaPreview'), snap, d)
  const send = $('#sendWidget'),
    result = $('#sendResult'),
    copyInfo = $('#copyInfo'),
    help = $('#widgetHelp')
  const toggle = () => {
    for (const b of [send, $('#copySchedule'), $('#onlyWidget')])
      if (b) b.disabled = empty && !$('[name=sendEmpty]').checked
  }
  if (empty) $('[name=sendEmpty]').onchange = toggle
  toggle()
  if ($('#onlyWidget'))
    $('#onlyWidget').onclick = () => {
      location.href = direct
    }
  async function copy(launch) {
    try {
      await navigator.clipboard.writeText(payload)
    } catch {
      help.open = true
      copyInfo.innerHTML =
        '<p>下の内容をすべて選択し、コピーしてください。</p><textarea readonly aria-label="予定の転送データ" rows="3"></textarea>'
      const field = $('textarea', copyInfo)
      field.value = payload
      field.focus()
      field.select()
      return
    }
    if (!send.isConnected) return
    if (!launch) {
      copyInfo.textContent = 'コピーしました。Scriptable の MyLife を実行してください。'
      return
    }
    result.hidden = false
    result.innerHTML = `<small>コピーしました。Scriptable が開かなければ、下を押してください。</small><a class="soft wide" href="${esc(url)}">Scriptable を開く</a>`
    result.querySelector('a').click()
  }
  send.onclick = () => copy(true)
  $('#copySchedule').onclick = () => copy(false)
}
actions.widgetClear = () => {
  sheet(
    'ウィジェットのデータを消去',
    `<p>Scriptableに送った予定を消します。アプリの記録は残ります。Safariの表示用コピーは、ウィジェットから開いて「反映の詳細」から消せます。</p>${btn('confirmWidgetClear', 'Scriptableを開いて消去', 'trash-2', '', 'danger')}`,
  )
}
actions.confirmWidgetClear = () => {
  location.href = scheme + 'reset=1'
}
