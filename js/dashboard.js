import { data, startDB } from './storage.js'
import { $, actions, ib, ic, btn, route, go, sheet, close, redraw, warn, toast, esc } from './ui.js'
import { today, jst } from './dates.js'
import { NAME, settings, bindSettings, theme } from './settings.js'
import { iconPage, bindIcon } from './homeIcon.js'
import { resetCalendar, calendar } from './calendar.js'
import { tasks, bindTasks } from './tasks.js'
import { weatherCard, weather, refresh } from './weather.js'
import { savings, savingCard } from './savings.js'
import { feelings, feelingCard } from './feelings.js'
import {
  notes,
  notesCard,
  editor,
  bindNotes,
  bindEditor,
  editing,
  dirty,
  flush,
  leaveEditor,
} from './notes.js'
const home = () =>
  tasks(true) +
  weatherCard() +
  `<div class="homeSummaries">${savingCard()}${feelingCard()}${notesCard()}</div>`
const pages = {
  icon: ['アイコン設定', 'smartphone', iconPage, bindIcon],
  home: [NAME, 'house', home],
  tasks: ['タスク管理', 'calendar-days', calendar],
  list: ['一覧と完了履歴', 'list-checks', tasks, bindTasks],
  weather: ['天気', 'cloud-sun', weather],
  savings: ['我慢リスト', 'piggy-bank', savings],
  feelings: ['気持ちの整理', 'book-heart', feelings],
  notes: ['メモ', 'folder', notes, bindNotes],
  editor: ['メモの編集', 'file-text', editor, bindEditor],
  settings: ['設定', 'settings', settings, bindSettings],
}
const nav = {
  home: 'ホーム',
  tasks: 'タスク',
  savings: '我慢',
  feelings: '気持ち',
  notes: 'メモ',
  settings: '設定',
}
const main = $('main')
let previous = '',
  lastDate = today(),
  lastMinute = jst(),
  registration
function draw() {
  const key = Object.hasOwn(pages, route()) ? route() : 'home'
  const [title, icon, render, bind] = pages[key]
  const active =
    {
      icon: 'settings',
      list: 'tasks',
      editor: 'notes',
      weather: 'home',
    }[key] || key
  document.body.classList.toggle('dashboard', key === 'home')
  document.title = key === 'home' ? NAME : title + ' | ' + NAME
  $('header').innerHTML =
    `<div>${key === 'home' ? ib('menu', 'menu', 'メニュー') : ib('back', 'arrow-left', '戻る')}<h1>${esc(title)}</h1>${key === 'settings' ? ib('go', 'house', 'ホーム', 'home') : ib('go', 'settings', '設定', 'settings')}</div>`
  $('nav').innerHTML = `<div>${Object.entries(nav)
    .map(
      ([id, name]) =>
        `<button data-a="go" data-v="${id}" ${id === active ? 'aria-current="page"' : ''}>${ic(pages[id][1], 22)}${name}</button>`,
    )
    .join('')}</div>`
  const scroll = $('.hours')?.scrollLeft || 0
  main.className = key
  main.innerHTML = render()
  if ($('.hours')) $('.hours').scrollLeft = scroll
  bind?.()
}
function back() {
  if (history.state?.internal) return history.back()
  go({ icon: 'settings', list: 'tasks', editor: 'notes' }[route()] || 'home')
}
function redirectLegacy() {
  if (['calendar', 'schedule', 'genres'].includes(route()))
    history.replaceState(history.state, '', '#tasks')
}
async function navigate() {
  if (editing()) {
    try {
      await flush()
    } catch (e) {
      history.replaceState(history.state, '', previous)
      warn(e)
      return
    }
    leaveEditor()
  }
  if (!history.state) history.replaceState({ internal: true }, '')
  redirectLegacy()
  if (route() === 'tasks' && previous !== '#list') resetCalendar()
  previous = location.hash || '#home'
  close()
  draw()
  window.scrollTo(0, 0)
}
function menu() {
  const ids = ['home', 'tasks', 'weather', 'savings', 'feelings', 'notes', 'settings']
  sheet(
    NAME,
    `<div class="menu">${ids.map((key) => btn('go', key === 'home' ? 'ホーム' : pages[key][0], pages[key][1], key, 'item')).join('')}</div>`,
    'menupanel',
  )
}
function tick() {
  if (!data || document.hidden) return
  const dayChanged = today() !== lastDate
  if (dayChanged || jst() !== lastMinute) {
    lastDate = today()
    lastMinute = jst()
    if (['home', 'tasks', 'list', 'weather'].includes(route()) || (dayChanged && route() === 'savings'))
      draw()
  }
  if (route() === 'home' || route() === 'weather') refresh()
}
function offerUpdate() {
  const banner = $('#alert')
  banner.hidden = false
  banner.innerHTML = '新しいバージョンがあります。' + btn('activate', '更新する', 'refresh-cw')
}
async function setupWorker() {
  if (!('serviceWorker' in navigator)) return
  try {
    registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    if (registration.waiting) offerUpdate()
    registration.onupdatefound = () => {
      const worker = registration.installing
      worker.onstatechange = () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate()
      }
    }
  } catch {
    toast('オフライン利用の準備ができません。接続を確認してください。')
  }
}
Object.assign(actions, {
  back,
  menu,
  async update() {
    if (!registration) return toast('オフライン機能が使えません。接続後に再読み込みしてください。')
    try {
      await registration.update()
      if (registration.waiting) offerUpdate()
      else toast(registration.installing ? '更新を準備しています。' : '利用可能な更新はありません。')
    } catch {
      toast('通信環境を確認してください。')
    }
  },
  async activate() {
    await flush()
    if (!registration?.waiting) return location.reload()
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
    registration.waiting.postMessage('activate')
  },
})
document.addEventListener('databaseblocked', () =>
  warn(Error('別のタブを閉じてから、再読み込みしてください。')),
)
async function init() {
  await startDB()
  redirectLegacy()
  theme()
  previous = location.hash || '#home'
  history.replaceState(history.state || { internal: false }, '')
  document.addEventListener('draw', draw)
  window.addEventListener('hashchange', navigate)
  window.addEventListener('pagehide', () => flush().catch(warn))
  window.addEventListener('beforeunload', (e) => {
    if (dirty()) {
      flush().catch(warn)
      e.preventDefault()
      e.returnValue = ''
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush().catch(warn)
    else {
      tick()
      refresh()
    }
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) returnHome()
  })
  window.addEventListener('online', () => refresh(true))
  window.addEventListener('offline', () => {
    if (['home', 'weather'].includes(route())) draw()
  })
  $('body').addEventListener('pointerdown', () => navigator.storage?.persist?.().catch(() => {}), {
    once: true,
  })
  draw()
  setInterval(tick, 15000)
  setupWorker()
  refresh()
}
init().catch((e) => {
  console.error(e)
  main.innerHTML =
    '<section class="card"><h2>読み込みに失敗しました</h2><p>端末の空き容量とサイトのデータ保存設定を確認してください。既存の記録は初期化していません。</p><button class="primary" data-a="reload">再読み込み</button></section>'
  actions.reload = () => location.reload()
})
