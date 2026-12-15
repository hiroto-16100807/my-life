import { data, save } from './storage.js'
import { stamp } from './dates.js'
import {
  $,
  actions,
  btn,
  check,
  field,
  form,
  sheet,
  ic,
  esc,
  close,
  redraw,
  route,
  toast,
  select,
} from './ui.js'
import { activeBook, chooseBook, unlinked } from './google-state.js'
import { exportable, calendarFile } from './google-draft.js'
import {
  loadGoogle,
  authorize,
  session,
  remember,
  forget,
  revoke,
  keyFor,
  calendarAPI,
  calendars,
} from './google-api.js'
import { synchronize, resolveConflict, pendingIds } from './google-sync.js'

let busy = false,
  message = '',
  failed = false,
  controller,
  timer,
  again = false,
  lastStart = 0,
  connecting = false
const settings = () => data.google || { version: 1, client: '', books: [] }
const conflicts = (b) => b?.links.filter((l) => l.conflict) || []
const setup =
  '<a href="./google.html" target="_blank" rel="noopener noreferrer">初期設定とウィジェットの追加方法</a>'
const persist = (fn) => save(fn, { sync: true })
function render() {
  const box = $('#googlePanel')
  if (box) box.innerHTML = controls()
  const badge = $('#calendarStatus')
  if (badge) badge.innerHTML = status(true)
}
function status(compact = false) {
  const g = settings(),
    b = activeBook(data)
  if (!g.sub) return ''
  const count = conflicts(b).length
  const skipped = b?.unsupported?.length || 0
  const expired = !session(g)
  const waiting = b ? pendingIds(data, b).length : 0
  const text = expired
    ? '再認証が必要です'
    : busy
      ? '同期中…'
      : !b
        ? '同期先を選んでください'
        : !g.enabled
          ? '同期 OFF'
          : !navigator.onLine
            ? 'オフライン'
            : failed
              ? '同期失敗'
              : count
                ? count + ' 件の競合'
                : skipped
                  ? '一部を保留中'
                  : waiting
                    ? '同期待ち'
                    : b.last
                      ? '同期完了'
                      : '未同期'
  const last = b?.last ? stamp(b.last) : 'まだありません'
  if (compact) {
    if (!g.enabled) return ''
    return btn(
      expired ? 'googleLogin' : count ? 'googleConflicts' : 'googleNow',
      expired ? 'Google を再認証' : text + (text === '同期完了' ? '　' + last.slice(-5) : ''),
      'refresh-cw',
      '',
      'plain wide',
      busy ? 'disabled' : '',
    )
  }
  return `<div class="line" role="status"><b>${text}</b>　<small>未送信 ${waiting} 件</small><br><small>最終同期　${last}</small>
  ${skipped ? `<p class="warning">Google 側の ${skipped} 件は日時や繰り返しを確認できず、同期を保留しました。Google カレンダーで確認してください。</p>` : ''}</div>`
}
function controls() {
  const g = settings(),
    has = !!g.sub,
    sign = !!session(g),
    b = activeBook(data)
  const advanced = `<div class="stack">
  ${
    has
      ? `<div><small>連携中のアカウント</small><p class="copy">${esc(g.email)}</p></div>
  <div><small>同期先</small><p class="copy">${esc(g.name || '未選択')}</p></div>`
      : '<p class="copy">通常の予定だけを双方向で同期します。タスク・日課・メモファイルは送りません。</p>'
  }
  ${!has ? btn('googleClient', g.client ? 'クライアント ID を変更' : 'クライアント ID を設定', 'settings', '', 'soft wide') : ''}
  ${g.client && !sign ? btn('googleLogin', connecting ? '認証を待っています…' : has ? 'Google を再認証' : 'Google アカウントと連携', 'calendar-days', '', 'primary wide', connecting ? 'disabled' : '') : ''}
  ${sign ? btn('googleChoose', b ? '同期先を変更' : '同期するカレンダーを選択', 'calendar-days', '', 'soft wide') : ''}
  ${b ? `<div class="row">${btn('googleToggle', g.enabled ? '同期を OFF にする' : '同期を ON にする', '', '', 'soft')}${btn('googleNow', '今すぐ同期', 'refresh-cw', '', 'primary', busy || !sign || !g.enabled ? 'disabled' : '')}</div>` : ''}
  ${status()}
  ${message ? `<p role="status" class="${failed ? 'warning' : 'copy'}">${esc(message)}</p>` : ''}
  ${conflicts(b).length ? btn('googleConflicts', '競合を確認する', '', '', 'soft wide') : ''}
  ${has ? btn('googleDisconnect', 'Google 連携を解除', '', '', 'red') : ''}
  <small>有効な認証がある間、起動・再表示時や予定の変更後に同期します。公式ウィジェットには Google カレンダーアプリを使います。</small>
  ${setup}</div>`
  if (has) return advanced
  const count = exportable(data).length
  return `<div class="stack">
  <strong>設定なしで追加できます</strong>
  <p class="copy">予定を入力して「保存してGoogleを開く」→ Google で「保存」。登録済みの予定は、日付を選んで予定の横の「Googleに追加」を押します。</p>
  ${btn('go', '予定を開く', 'calendar-days', 'calendar', 'soft wide')}
  <small>変更や削除は別々です。タスク・日課・メモは渡しません。</small>
  <a href="./google.html#widget" target="_blank" rel="noopener noreferrer">公式ウィジェットの追加方法</a>
  ${
    count
      ? `<details class="draftOptions"><summary>まとめて移す（パソコン用）</summary>
  <div class="stack"><p class="copy">全期間の通常予定 ${count} 件の予定名・日時・場所・繰り返しをファイルに保存します。Google で保存済みの予定と重複しないようご注意ください。</p>
  ${btn('calendarFile', '予定を書き出す（.ics）', 'download', '', 'soft wide')}
  <small>パソコンの Google カレンダーで「設定」→「インポート / エクスポート」からファイルと追加先を選び「インポート」。ファイルには個人情報が含まれます。</small></div></details>`
      : ''
  }
  <details class="draftOptions" ${g.client || failed ? 'open' : ''}><summary>双方向同期の設定（任意）</summary>${advanced}</details></div>`
}
actions.calendarFile = () => {
  const file = new Blob([calendarFile(data)], { type: 'text/calendar;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'My-Life.ics'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
export function googlePanel() {
  return `<div id="googlePanel">${controls()}</div>`
}
export function calendarStatus() {
  return `<div id="calendarStatus">${status(true)}</div>`
}
function showError(e) {
  if (e.status === 401) forget()
  failed = true
  message = e.name === 'Error' ? e.message : 'Google との接続に失敗しました。通信環境を確認してください。'
  render()
}
function stop() {
  clearTimeout(timer)
  again = false
  controller?.abort()
  message = ''
  failed = false
}
function queue(delay = 600) {
  const g = data?.google
  if (!g?.enabled || document.hidden) return
  if (!session(g) || !navigator.onLine) {
    render()
    return
  }
  clearTimeout(timer)
  timer = setTimeout(() => run(), delay)
}
async function run() {
  clearTimeout(timer)
  const g = settings(),
    auth = session(g)
  if (!g.enabled || !auth || !navigator.onLine) {
    render()
    return
  }
  if (busy) {
    again = true
    return
  }
  const signal = (controller = new AbortController()).signal
  const guard = () => {
    const live = settings()
    if (signal.aborted || !navigator.onLine || live.key !== g.key || live.sub !== g.sub || !live.enabled)
      throw Error('同期を中止しました。')
    if (session(live) !== auth) throw Object.assign(Error('Google を再認証してください。'), { status: 401 })
  }
  const commit = (fn) =>
    persist((s) => {
      guard()
      fn(s, activeBook(s))
    })
  const sync = async () => {
    guard()
    if ((await keyFor(auth.sub, g.id)) !== g.key) throw Error('同期先を選び直してください。')
    await synchronize(calendarAPI(auth, g.id, signal), () => data, commit, guard)
  }
  busy = true
  failed = false
  message = ''
  lastStart = Date.now()
  render()
  try {
    if (navigator.locks) await navigator.locks.request('my-life-google-sync', { signal }, sync)
    else await sync()
    guard()
    if (conflicts(activeBook(data)).length)
      message = '両方で変更された予定があります。内容を確認してください。'
  } catch (e) {
    if (!signal.aborted) showError(e)
  } finally {
    busy = false
    render()
    if (['home', 'calendar', 'schedule'].includes(route()) && !$('dialog[open]')) redraw()
    if (again) {
      again = false
      queue(800)
    }
  }
}
function prepare() {
  if (settings().client && !session(settings()) && navigator.onLine) loadGoogle().catch(showError)
}
export function startGoogle() {
  if (location.pathname.endsWith('/today.html')) return
  session(settings())
  queue(200)
  document.addEventListener('agenda-change', () => queue(350))
  document.addEventListener('google-status', render)
  document.addEventListener('app-replaced', () => {
    stop()
    forget()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) queue(250)
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) queue(250)
  })
  window.addEventListener('online', () => {
    if (route() === 'settings') prepare()
    queue(350)
  })
  window.addEventListener('offline', () => {
    stop()
    render()
  })
  window.addEventListener('hashchange', () => {
    if (['calendar', 'schedule'].includes(route())) queue(250)
    if (route() === 'settings') prepare()
  })
  setInterval(() => {
    if (Date.now() - lastStart >= 150000) queue(200)
  }, 180000)
  if (route() === 'settings') prepare()
}
actions.googleClient = () => {
  const g = settings()
  form(
    'Google カレンダー連携',
    `<p>Google Cloud の「承認済みの JavaScript 生成元」にこの値を登録します。</p>
    ${field('JavaScript 生成元', 'origin', location.origin, 'text', 'readonly')}
    ${field('ウェブ用クライアント ID', 'client', g.client, 'text', 'required placeholder="…apps.googleusercontent.com" autocomplete="off" autocapitalize="off" spellcheck="false"')}
    <small>クライアント シークレットは入力しないでください。ID はこの端末に保存します。</small>${setup}`,
    async (v) => {
      if (!/^[0-9]+(?:-[a-z0-9-]+)?\.apps\.googleusercontent\.com$/i.test(v.client))
        throw Error('「.apps.googleusercontent.com」で終わるクライアント ID を入力してください。')
      await persist((s) => {
        s.google = { ...g, client: v.client, enabled: false }
      })
      forget()
      message = ''
      render()
      prepare()
    },
  )
}
actions.googleLogin = async () => {
  if (connecting) return
  if (!window.google?.accounts?.oauth2) {
    try {
      await loadGoogle()
      message = '準備ができました。連携ボタンをもう一度押してください。'
      failed = false
      render()
    } catch (e) {
      showError(e)
    }
    return
  }
  const g = settings()
  connecting = true
  message = ''
  try {
    const promise = authorize(g)
    render()
    const { auth, choices } = await promise
    if (g.client !== settings().client || g.sub !== settings().sub) return
    await persist((s) => {
      Object.assign(s.google, { sub: auth.sub, email: auth.email })
    })
    remember(auth)
    failed = false
    if (!g.key) choose(choices)
    else if (!choices.some((c) => c.id === g.id)) {
      await persist((s) => {
        s.google.enabled = false
      })
      message = '前回のカレンダーに書き込めません。同期先を確認してください。'
      choose(choices)
    } else queue(50)
  } catch (e) {
    showError(e)
  } finally {
    connecting = false
    render()
  }
}
actions.googleChoose = async () => {
  const g = settings()
  try {
    const choices = await calendars(session(g))
    if (settings().sub === g.sub) choose(choices)
  } catch (e) {
    showError(e)
  }
}
function choose(choices) {
  const g = settings(),
    candidates = unlinked(data),
    free = candidates.length,
    manual = candidates.some((e) => e.googleDraftFor)
  if (!choices.length) throw Error('書き込み可能なカレンダーがありません。')
  const options = choices.map((c, i) => [i, c.name + (c.primary ? '（メイン）' : '')])
  const current = choices.findIndex((c) => g.id === c.id)
  form(
    '同期先を選択',
    `
    ${select('Google カレンダー', 'calendar', Math.max(0, current), options)}
    <p id="calendarAccount" class="copy"></p>
    ${free ? check('未連携の通常予定 ' + free + ' 件も Google に送る', 'include', !g.books.length && !manual) : ''}
    ${manual ? '<small>「Googleに追加」を使った予定があります。Google に保存済みの場合、ここで送ると重複することがあります。</small>' : ''}
    <p class="copy">選んだカレンダーの通常予定を取り込みます。今後追加する予定のタイトル、日時、説明（予定のメモ）、場所、繰り返しを送ります。共有先の閲覧者にも見える場合があります。</p>
    <small>他のカレンダーの予定は移動・削除しません。以前の同期先に戻すと、その間の編集・削除も反映します。</small>`,
    async (v) => {
      const c = choices[Number(v.calendar)]
      const key = await keyFor(g.sub, c.id)
      stop()
      await persist((s) => {
        if (s.google?.sub !== g.sub) throw Error('アカウントを確認してください。')
        chooseBook(s, key, c.id, c.name, !!v.include)
      })
      render()
      queue(100)
    },
    {
      button: 'このカレンダーと同期',
      setup(f) {
        const show = () => {
          $('#calendarAccount').textContent = choices[Number(f.elements.calendar.value)].id
        }
        f.elements.calendar.onchange = show
        show()
      },
    },
  )
}
actions.googleToggle = async () => {
  const enable = !settings().enabled
  stop()
  await persist((s) => {
    s.google.enabled = enable
  })
  render()
  if (enable) queue(100)
}
actions.googleNow = () => run()
actions.googleDisconnect = () =>
  form(
    'Google 連携を解除',
    `<p>同期を止め、この端末のアカウント情報と認証を解除します。両方の予定と重複防止の対応表は残ります。</p><small>期限切れのときは Google アカウントの「サードパーティとの接続」でもアクセスを取り消してください。</small>`,
    async () => {
      const token = session(settings())?.token
      stop()
      await persist((s) => {
        s.google = { version: 1, client: s.google.client, books: s.google.books, enabled: false }
      })
      forget()
      revoke(token)
      render()
      toast('この端末の連携を解除しました。')
    },
    { button: '連携を解除', danger: true },
  )
actions.googleConflicts = () => {
  const b = activeBook(data)
  const list = conflicts(b)
  if (!list.length) return close()
  const l = list[0],
    local = data.events.find((e) => e.id === l.local),
    remote = l.conflict
  const describe = (e) =>
    e
      ? `<strong>${esc(e.title || '（タイトルなし）')}</strong><p class="copy">${esc([e.date, e.start || '終日', e.end, e.location, e.memo, ...(e.rules || []), e.repeat !== 'none' ? e.until : ''].filter(Boolean).join('　'))}</p>`
      : '削除済み'
  sheet(
    '競合の確認（残り ' + list.length + ' 件）',
    `
  <p>残したい内容を選んでください。削除済みを選ぶともう一方の予定も削除します。</p>
  <h3>この端末</h3><div>${describe(local)}</div>
  <h3>Google</h3><div>${describe(remote.value)}</div>
  ${btn('chooseLocal', '端末の内容を採用', '', '', local ? 'soft' : 'danger')}${btn('chooseRemote', 'Google の内容を採用', '', '', remote.value ? 'soft' : 'danger')}`,
  )
  const resolve = async (take) => {
    await persist((s) => {
      const current = activeBook(s)?.links.find((x) => x.local === l.local)
      if (JSON.stringify(current?.conflict) !== JSON.stringify(remote))
        throw Error('競合が更新されました。もう一度確認してください。')
      resolveConflict(s, l.local, take)
    })
    close()
    redraw()
    if (conflicts(activeBook(data)).length) actions.googleConflicts()
    else queue(100)
  }
  actions.chooseLocal = () => resolve(false)
  actions.chooseRemote = () => resolve(true)
}
