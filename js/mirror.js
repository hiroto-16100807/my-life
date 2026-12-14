import { $, actions, btn, card, ic, esc, sheet, redraw, route, confirmAction, empty, toast } from './ui.js'
import { today, add, label } from './dates.js'
import { agendaFor } from './agenda.js'
import { dayCard, mark, monthGrid } from './agenda-layout.js'
import { dueText } from './tasks.js'
import { readTransfer } from '../widget/transfer-data.js'
import { displayCache } from './receive-cache.js'

// ウィジェットからの入口。通常のアプリと Safari の編集データは常に別扱い。
export const fromWidget = location.pathname.endsWith('/today.html')
const again =
  '<a class="soft wide" href="scriptable:///run/MyLife?copy=1">Scriptable からもう一度受け取る</a>'
const local = '<a class="plain wide" href="./">Safari の自分の記録を開く</a>'
let snapshot,
  ticket = '',
  selected,
  routines = false,
  receiving = false
const daily = (d) => agendaFor(snapshot, d, today())
const timestamp = () => snapshot.stamp.slice(5).replace('-', '/').replace('T', ' ')
function target() {
  const result = /^#(show|receive)\/([0-9a-f]{32})?$/.exec(location.hash)
  if (!result) return
  ticket = result[2] || ''
  receiving = result[1] === 'receive' && !!ticket
  selected = undefined
  routines = false
  history.replaceState({ internal: false, transfer: ticket, receiving }, '', location.pathname)
}
export async function initMirror() {
  if (!fromWidget) return
  if (!location.hash && /^[0-9a-f]{32}$/.test(history.state?.transfer)) {
    ticket = history.state.transfer
    receiving = !!history.state.receiving
  }
  target()
  async function refresh() {
    const copy = await displayCache().catch(() => undefined)
    if (copy === undefined) return
    const changed = snapshot?.ticket !== copy?.ticket
    snapshot = copy
    if (ticket && copy?.ticket === ticket) receiving = false
    if (changed && ['home', 'calendar', 'tasks'].includes(route())) redraw()
  }
  await refresh()
  // Safari が既存のタブを再利用した場合も受け取り画面にする。
  window.addEventListener('hashchange', target)
  window.addEventListener('pageshow', refresh)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh()
  })
}
export function displayTheme() {
  if (!fromWidget || !snapshot || !['home', 'calendar', 'tasks', 'schedule'].includes(route())) return
  document.documentElement.dataset.theme = snapshot.theme
  $('meta[name="theme-color"]').content = snapshot.theme === 'dark' ? '#212126' : '#d3d3d8'
}
function receiveCard() {
  return card(
    ic('smartphone', 18) + ' lifestyle の予定',
    `<div class="stack">
    <p class="copy">Scriptable に渡した予定を、このブラウザにも表示します。ペーストを許可してください。</p>
    ${btn('receiveSchedule', '予定を受け取る', 'download', '', 'primary wide')}
    <div id="pasteHelp" class="stack" hidden>
      <label>ここを長押しして「ペースト」<textarea id="transferText" rows="2" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea></label>
      ${btn('useSchedule', '貼り付けた予定を表示', '', '', 'soft wide')}
    </div>
    <p id="receiveStatus" role="status" class="warning" hidden></p>
    <small>表示用のコピーだけを保存します。Safari の記録や lifestyle のデータは変更しません。</small>
    <details><summary>ペーストできない場合</summary><p class="copy">別の内容をコピーしたときは、Scriptable から予定をコピーし直してください。</p>${again}</details>
    ${snapshot ? btn('keepSchedule', '前回の表示に戻る', '', '', 'plain') : local}
  </div>`,
  )
}
function missing() {
  return card(
    ic('calendar-days', 18) + ' 今日の予定を受け取る',
    `<div class="stack">
  <p class="copy">ホーム画面のイーブイとピカチュウの <b>lifestyle</b> を開き、「設定」→「今日の予定を反映」→「コピーしてScriptableを開く」を押します。</p>
  <p class="copy">Safari が開いたら「予定を受け取る」を押します。</p>
  ${again}
  <a class="plain" href="./widget/transfer.html">ウィジェットの設定方法</a>
  ${local}
  </div>`,
  )
}
function receiveError(message) {
  const status = $('#receiveStatus')
  if (!status) return
  status.textContent = message
  status.hidden = false
  $('#pasteHelp').hidden = false
}
async function accept(raw) {
  if (!$('#receiveStatus') || !ticket) return
  const copy = readTransfer(raw, ticket)
  if (!copy || copy.sent > Date.now() + 60000)
    return receiveError(
      '今回の予定と照合できません。lifestyle で再度コピーするか、Scriptable から受け取り直してください。',
    )
  // Safari の表示にはフォントデータは不要。
  copy.glyphs = ''
  try {
    snapshot = await displayCache(copy)
  } catch (e) {
    return receiveError(
      e.name === 'Error' ? e.message : '保存できませんでした。ブラウザの空き容量をご確認ください。',
    )
  }
  receiving = false
  history.replaceState({ internal: false }, '', location.pathname)
  selected = undefined
  routines = false
  redraw()
  window.scrollTo(0, 0)
  toast('lifestyle の予定を受け取りました')
}
actions.receiveSchedule = async (_, b) => {
  b.disabled = true
  try {
    await accept(await navigator.clipboard.readText())
  } catch {
    receiveError('自動で読み取れませんでした。下の入力欄に直接ペーストしてください。')
  } finally {
    b.disabled = false
  }
}
actions.useSchedule = () => accept($('#transferText').value.trim())
actions.keepSchedule = () => {
  receiving = false
  ticket = ''
  history.replaceState({ internal: false }, '', location.pathname)
  redraw()
}
actions.mirrorTab = (v) => {
  routines = v === 'routines'
  redraw()
}
actions.mirrorDay = (d) => {
  selected = d === today() ? undefined : d
  redraw()
}
actions.mirrorInfo = () => {
  sheet(
    '反映の詳細',
    `<p class="copy">lifestyle で ${timestamp()} にコピーした予定・タスク・日課です。編集や完了チェックはホーム画面の lifestyle で行い、変更後はもう一度反映してください。</p>
    <p class="copy">天気やメモなど、ほかの機能は Safari 側のデータを使います。</p>
    ${again}${local}${btn('forgetSchedule', 'Safari の表示用コピーを消去', 'trash-2', '', 'red')}`,
  )
}
actions.forgetSchedule = () =>
  confirmAction(
    'Safari の表示用コピーを消去',
    'lifestyle、Scriptable、Safari の元の記録は残ります。',
    '消去する',
    async () => {
      await displayCache(null)
      snapshot = null
      ticket = ''
      receiving = false
      history.replaceState({ internal: false }, '', location.pathname)
      redraw()
    },
  )
function source() {
  const changed = ticket && snapshot.ticket !== ticket
  return `<div class="row"><small>lifestyle　${timestamp()} 反映</small>${btn('mirrorInfo', '反映の詳細', '', '', 'plain')}</div>
  ${changed ? '<small>ウィジェットとは別の回に受け取った内容です。最新の予定は「反映の詳細」から受け取れます。</small>' : ''}`
}
function list(home) {
  const todayRows = daily(today())
  const rt = todayRows.filter((x) => x.type === 'routine')
  const tasks = snapshot.tasks
    .map((x) => ({ x, done: !!x.completed }))
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        ((a.x.date || 'z') + (a.x.time || '23:59')).localeCompare(
          (b.x.date || 'z') + (b.x.time || '23:59'),
        ),
    )
  const rows = routines ? rt : tasks
  const visible = home ? rows.slice(0, 5) : rows
  const count = rt.filter((x) => x.done).length + '/' + rt.length
  return `<section class="card homecard todo">
    <div class="tasktabs">${btn('mirrorTab', 'やることリスト', 'list-checks', 'tasks', routines ? '' : 'chosen', `aria-pressed="${!routines}"`)}
    <button data-a="mirrorTab" data-v="routines" class="${routines ? 'chosen' : ''}" aria-pressed="${routines}">${ic('repeat-2', 16)}ルーティン <small>${count}</small></button>
    ${home ? btn('go', '', 'chevron-right', 'tasks', 'more', 'aria-label="反映したリストを開く"') : ''}</div>
    ${visible.map(({ x, done }) => `<div class="task ${done ? 'done' : ''}"><button class="tick" data-a="mirrorInfo" aria-label="完了状態は lifestyle で変更"><span>${done ? ic('check', 14) : ''}</span></button><button class="taskname" data-a="mirrorInfo"><span class="grow"><span class="name">${esc(x.title)}</span></span><span class="due">${dueText(x)}</span></button></div>`).join('') || `<p class="nothing">${routines ? '今日のルーティンはありません' : 'やることはありません'}</p>`}
    ${visible.length < rows.length ? btn('go', 'ほか ' + (rows.length - visible.length) + ' 件', '', 'tasks', 'plain') : ''}
    <div class="line">${source()}</div></section>`
}
function calendar() {
  const d = selected || today()
  const group = (k) =>
    card(
      (k === today() ? '今日　' : '') + label(k),
      daily(k)
        .map(
          (row) =>
            `<div class="item ${row.done ? 'checked' : ''}">${mark(row)} <span class="grow"><strong>${esc(row.x.title)}</strong><small>${esc(row.caption)}${row.done ? '　完了' : ''}</small></span></div>`,
        )
        .join('') ||
        empty(
          k < snapshot.stamp.slice(0, 10) ? '反映前の記録は lifestyle で確認できます' : '予定はありません',
        ),
    )
  return monthGrid(d, daily, 'mirrorDay') + group(d) + group(add(d, 1)) + card('', source())
}
export function mirrorPage(key) {
  if (!fromWidget) return ''
  if (key === 'settings')
    return card(
      'Safari の設定',
      `<p>ここで操作するのは Safari 側の記録です。予定の反映はいつもの lifestyle から行ってください。</p>${snapshot ? source() : ''}`,
    )
  if (!['home', 'tasks', 'calendar', 'schedule'].includes(key)) return ''
  if (receiving) return receiveCard()
  if (!snapshot) return ticket ? receiveCard() : missing()
  if (key === 'tasks') return list(false)
  if (key !== 'home') return calendar()
  return dayCard(daily(today()), today()) + list(true)
}
