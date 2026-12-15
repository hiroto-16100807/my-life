const VERSION = '8e12ffbdd107c0'
const ASSETS = [
  './apple-touch-icon.png',
  './css/guide.css',
  './css/planner.css',
  './css/style.css',
  './fonts/DotGothic16.woff2',
  './fonts/OFL.txt',
  './google.html',
  './icons/180.png',
  './icons/192.png',
  './icons/512.png',
  './icons/LICENSE.txt',
  './icons/app.svg',
  './icons/city.svg',
  './icons/save.svg',
  './index.html',
  './iphone.html',
  './js/agenda-layout.js',
  './js/agenda.js',
  './js/app.js',
  './js/backup.js',
  './js/calendar.js',
  './js/cities.js',
  './js/dashboard.js',
  './js/dates.js',
  './js/feelings.js',
  './js/genres.js',
  './js/google-api.js',
  './js/google-draft.js',
  './js/google-events.js',
  './js/google-state.js',
  './js/google-sync.js',
  './js/google.js',
  './js/homeIcon.js',
  './js/icons.js',
  './js/iphone-event.js',
  './js/iphone.js',
  './js/messages.js',
  './js/mirror.js',
  './js/notes.js',
  './js/receive-cache.js',
  './js/reflection.js',
  './js/rrule-LICENSE.txt',
  './js/rrule.js',
  './js/savings.js',
  './js/settings.js',
  './js/storage.js',
  './js/tasks.js',
  './js/ui.js',
  './js/weather.js',
  './js/widget.js',
  './manifest.json',
  './today.html',
  './widget/agenda.html',
  './widget/bitmap.js',
  './widget/card.js',
  './widget/guide.css',
  './widget/index.html',
  './widget/preview.js',
  './widget/safari.html',
  './widget/transfer-data.js',
  './widget/transfer-guide.js',
  './widget/transfer-runtime.js',
  './widget/transfer-setup.js',
  './widget/transfer.html',
]
const PREFIX = 'my-life-static-' + self.registration.scope + '-'
const CACHE = PREFIX + VERSION
const urls = new Set(
  ASSETS.map((asset) => new URL(asset, self.registration.scope).href),
)
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      await cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))
    })(),
  ),
)
self.addEventListener('message', (e) => {
  if (e.data === 'activate') self.skipWaiting()
})
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((k) => k.startsWith(PREFIX) && k !== CACHE)
          .map((k) => caches.delete(k)),
      )
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  const url = new URL(e.request.url)
  url.search = ''
  url.hash = ''
  const key = url.pathname.endsWith('/')
    ? new URL('./index.html', url).href
    : url.href
  if (!urls.has(key)) return
  // ホーム画面用画像の差し替えは次のオンラインアクセスで反映する。
  if (key === new URL('./apple-touch-icon.png', self.registration.scope).href) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE)
        try {
          const fresh = await fetch(e.request, { cache: 'no-cache' })
          if (fresh.ok) {
            await cache.put(key, fresh.clone()).catch(() => {})
            return fresh
          }
        } catch {}
        return (await cache.match(key)) || Response.error()
      })(),
    )
    return
  }
  e.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(key))
      .then((hit) => hit || fetch(e.request)),
  )
})
