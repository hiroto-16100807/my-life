const VERSION = '7c83f21f1ab275'
const ASSETS = [
  './css/style.css',
  './icons/180.png',
  './icons/192.png',
  './icons/512.png',
  './icons/LICENSE.txt',
  './icons/app.svg',
  './icons/city.svg',
  './icons/save.svg',
  './index.html',
  './js/app.js',
  './js/backup.js',
  './js/calendar.js',
  './js/cities.js',
  './js/dates.js',
  './js/feelings.js',
  './js/icons.js',
  './js/messages.js',
  './js/notes.js',
  './js/savings.js',
  './js/settings.js',
  './js/storage.js',
  './js/tasks.js',
  './js/ui.js',
  './js/weather.js',
  './manifest.json',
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
  const key =
    url.href === self.registration.scope
      ? new URL('./index.html', url).href
      : url.href
  if (!urls.has(key)) return
  e.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(key))
      .then((hit) => hit || fetch(e.request)),
  )
})
