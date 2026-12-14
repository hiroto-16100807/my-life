import { data, save, nagoya } from './storage.js'
import { today, stamp, label, jst } from './dates.js'
import {
  $,
  actions,
  btn,
  ic,
  esc,
  form,
  field,
  card,
  route,
  homeCard,
  empty,
  close,
  external,
} from './ui.js'
import cities from './cities.js'

const interval = 30 * 60000
let busy = false,
  notice = '',
  failed = false,
  lastTry = 0,
  serial = 0,
  results = []
const round = (n) => (Number.isFinite(n) ? Math.round(n) : '–')
const degree = (n) => round(n) + '°'
const pct = (n) => round(n) + '%'
const credit = external('https://open-meteo.com/', 'Open-Meteo')
function description(code, day) {
  if (code === 0 || code === 1) return [day ? 'sun' : 'moon', code ? '晴れ' : '快晴', 'sunny']
  if (code === 2) return [day ? 'cloud-sun' : 'cloud-moon', '晴れ時々曇り', 'sky']
  if (code === 3) return ['cloud', '曇り', 'sky']
  if ([45, 48].includes(code)) return ['cloud-fog', '霧', 'sky']
  if (code >= 95) return ['cloud-lightning', '雷雨', 'violet']
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['cloud-snow', '雪', 'sky']
  if (code >= 80 && code <= 82) return ['cloud-rain', 'にわか雨', 'blue']
  if (code >= 51 && code <= 57) return ['cloud-drizzle', '霧雨', 'blue']
  if (code >= 61 && code <= 67) return ['cloud-rain', '雨', 'blue']
  return ['cloud', '不明', 'muted']
}
function symbol(code, day = 1, size = 24) {
  const [name, desc, color] = description(code, day)
  return `<span role="img" aria-label="${desc}" title="${desc}">${ic(name, size, color + ' weathericon')}</span>`
}
const attr = () =>
  `<small class="credit">天気データ　${credit}　・　地名　${external('https://www.geonames.org/', 'GeoNames')}</small>`
const stale = (w) =>
  failed ||
  !navigator.onLine ||
  Date.now() - w.fetched > interval * 2 ||
  !w.hours.some((x) => x.time.slice(0, 13) === jst().slice(0, 13))
const cityTitle = () => (data.weather?.place || data.settings.fixed).name + 'の天気'
function hourly(w) {
  const index = w.hours.findIndex((x) => x.time.slice(0, 13) === jst().slice(0, 13))
  const start =
    index < 0
      ? Math.max(
          0,
          w.hours.findIndex((x) => x.time.slice(0, 13) === w.current.time.slice(0, 13)),
        )
      : index
  return w.hours.slice(start, start + 24)
}
function summary(home) {
  const w = data.weather
  const note = notice ? `<p class="warning">${esc(notice)}</p>` : ''
  if (!w)
    return (
      (!navigator.onLine ? '<p class="warning">オフラインです。</p>' : '') +
      `<div class="now noforecast">${ic(busy ? 'cloud' : 'cloud-off', 35, 'sky')}<span>${busy ? '天気を取得中…' : '天気を取得できませんでした'}</span></div>` +
      (!busy && home ? btn('refresh', '再試行', 'refresh-cw', '', 'plain') : '')
    )
  const c = w.current,
    old = stale(w),
    d = w.days.find((day) => day.date === today()) || w.days[0]
  const hours = hourly(w)
  return (
    note +
    (old
      ? `<p class="warning">保存済みの古い情報です（${w.current.time.replace('T', ' ')} 時点）</p>`
      : '') +
    `<div class="now">${symbol(c.weather_code, c.is_day, 41)}<strong class="${c.temperature_2m < 0 ? 'wide-temp' : ''}">${degree(c.temperature_2m)}</strong>
    <div><b>${description(c.weather_code, c.is_day)[1]}</b><small>最高 ${degree(d.high)}　最低 ${degree(d.low)}</small></div></div>
    <div class="hours" tabindex="0" aria-label="時間ごとの予報">${hours
      .map(
        (x, i) => `<div><small>${i === 0 && !old ? '現在' : +x.time.slice(11, 13) + '時'}</small>
    ${symbol(x.code, x.day, 22)}<b>${degree(x.temp)}</b><span class="rain">${ic('droplet', 11)}${pct(x.rain)}</span></div>`,
      )
      .join('')}</div>
    <div class="row weatherfoot"><small>${busy ? '更新中…' : (old ? stamp(w.fetched) : stamp(w.fetched).slice(-5)) + ' 更新'}</small>${credit}</div>`
  )
}
export function weatherCard() {
  return homeCard(
    'weather',
    `<span>${ic('map-pin', 18, 'blue')}${esc(cityTitle())}</span>`,
    summary(true),
    'weather',
  )
}
function graph(h) {
  const temps = h.map((x) => x.temp).filter(Number.isFinite)
  if (!temps.length) return empty('気温データがありません')
  const lo = Math.min(...temps),
    hi = Math.max(...temps)
  const points = h.map((x, i) => [
    16 + (304 * i) / (h.length - 1 || 1),
    78 - (52 * (x.temp - lo)) / (hi - lo || 1),
  ])
  return `<svg class="chart" role="img" aria-label="気温の推移　最低${degree(lo)}　最高${degree(hi)}" viewBox="0 0 336 112">
   <path d="M16 88H320" stroke="var(--line)"/>
   <polyline points="${points.map((p) => p.join(',')).join(' ')}" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>
   ${points.map(([x, y], i) => (i % 4 === 0 || i === 23 ? `<circle cx="${x}" cy="${y}" r="3"/><text x="${x}" y="${y - 8}">${degree(h[i].temp)}</text><text x="${x}" y="105">${+h[i].time.slice(11, 13)}時</text>` : '')).join('')}</svg>`
}
export function regionControls() {
  const s = data.settings
  return `${route() === 'settings' && (notice || busy) ? '<p class="warning">' + esc(busy ? '天気を更新中…' : notice) + '</p>' : ''}<p>${s.gps ? '現在地モード' : '固定地域モード'}　<span class="muted">固定地域　${esc(s.fixed.name)}</span></p>
  <div class="wrap">${btn('searchCity', '地域を変更', 'map-pin')}${btn('gps', '現在地を取得', 'navigation')}${s.gps ? btn('fixed', '固定地域に戻す') : ''}</div>
  <small>現在地モードでは、更新時におおよその緯度・経度を Open-Meteo に送ります。地名は端末で推定します。時刻はすべて日本時間です。</small>`
}
export function weather() {
  const w = data.weather,
    c = w?.current
  const more = w
    ? card(
        '現在の詳細',
        `<div class="metrics">${[
          ['thermometer', '体感温度', degree(c.apparent_temperature)],
          ['droplet', '湿度', pct(c.relative_humidity_2m)],
          ['wind', '風速', (c.wind_speed_10m ?? '–') + ' m/s'],
          ['umbrella', '降水確率', pct(hourly(w)[0]?.rain)],
        ]
          .map(([icon, label, value]) => `<span>${ic(icon, 17, 'blue')}${label}<b>${value}</b></span>`)
          .join('')}</div>`,
      ) +
      card('気温の推移', graph(hourly(w))) +
      card(
        '週間予報',
        w.days
          .map(
            (d) =>
              `<div class="row daily"><span>${d.date === today() ? '今日' : label(d.date)}</span>${symbol(d.code)}<span class="rain">${pct(d.rain)}</span><span>${degree(d.high)}　<span class="blue">${degree(d.low)}</span></span></div>`,
          )
          .join(''),
      )
    : ''
  return (
    card(
      esc(cityTitle()),
      summary(false),
      btn('refresh', busy ? '更新中' : '更新', 'refresh-cw', '', 'soft', busy ? 'disabled' : ''),
      'weather',
    ) +
    card('地域設定', regionControls()) +
    more +
    attr()
  )
}
function repaint() {
  const el = $('.homecard.weather')
  if (el) {
    const scroll = $('.hours', el)?.scrollLeft || 0
    el.outerHTML = weatherCard()
    if ($('.hours')) $('.hours').scrollLeft = scroll
  }
  if (route() === 'weather') document.dispatchEvent(new Event('draw'))
  if ($('#region')) $('#region').innerHTML = regionControls()
}
async function request(url) {
  const ctrl = new AbortController(),
    timeout = setTimeout(() => ctrl.abort(), 12000)
  try {
    const r = await fetch(url, { credentials: 'omit', cache: 'no-store', signal: ctrl.signal })
    if (!r.ok) throw Error('通信に失敗しました。')
    return await r.json()
  } finally {
    clearTimeout(timeout)
  }
}
function locate() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const lat = +coords.latitude.toFixed(3),
          lon = +coords.longitude.toFixed(3)
        let name = '現在地',
          area = '',
          dist = 12
        for (const [city, pref, y, x] of cities) {
          const km = Math.hypot(111 * (y - lat), 111 * (x - lon) * Math.cos((lat * Math.PI) / 180))
          if (km < dist) {
            dist = km
            name = city + '付近'
            area = pref
          }
        }
        resolve({ name, area, lat, lon })
      },
      reject,
      { timeout: 10000, maximumAge: 300000 },
    )
  })
}
export function validWeather(w) {
  const n = (x) => Number.isFinite(x) || x === null
  const dt = (t) => typeof t === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t)
  return (
    w &&
    Number.isFinite(w.fetched) &&
    typeof w.place?.name === 'string' &&
    dt(w.current?.time) &&
    [
      'temperature_2m',
      'weather_code',
      'is_day',
      'relative_humidity_2m',
      'apparent_temperature',
      'wind_speed_10m',
    ].every((k) => n(w.current[k])) &&
    Array.isArray(w.hours) &&
    w.hours.length >= 24 &&
    w.hours.every((x) => dt(x.time) && [x.temp, x.rain, x.code, x.day].every(n)) &&
    Array.isArray(w.days) &&
    w.days.length === 7 &&
    w.days.every(
      (x) =>
        /^\d{4}-\d\d-\d\d$/.test(x.date) &&
        Number.isFinite(Date.parse(x.date)) &&
        [x.high, x.low, x.rain, x.code].every(n),
    )
  )
}
export function stopWeather() {
  serial++
  busy = false
  failed = false
  notice = ''
  lastTry = 0
}
export async function refresh(force = false) {
  const cache = data.weather
  const same =
    cache &&
    (data.settings.gps
      ? cache.place.name.endsWith('付近') || cache.place.name === '現在地'
      : cache.place.lat === data.settings.fixed.lat && cache.place.lon === data.settings.fixed.lon)
  if (
    !force &&
    (busy || Date.now() - lastTry < 60000 || (!failed && same && Date.now() - cache.fetched < interval))
  )
    return
  const ticket = ++serial
  busy = true
  lastTry = Date.now()
  notice = ''
  repaint()
  const s = data.settings
  let place = s.fixed,
    gpsError = false
  try {
    if (!navigator.onLine) throw Error()
    if (s.gps)
      try {
        place = await locate()
      } catch {
        gpsError = true
        notice = '現在地を取得できないため、固定地域を使用します。'
      }
    if (ticket !== serial) return
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,weather_code,precipitation_probability,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo&wind_speed_unit=ms&forecast_days=7`
    const { current, hourly: h, daily: d } = await request(url)
    if (ticket !== serial) return
    const w = {
      place,
      fetched: Date.now(),
      current,
      hours: h.time.map((time, i) => ({
        time,
        temp: h.temperature_2m[i],
        rain: h.precipitation_probability[i],
        code: h.weather_code[i],
        day: h.is_day[i],
      })),
      days: d.time.map((date, i) => ({
        date,
        high: d.temperature_2m_max[i],
        low: d.temperature_2m_min[i],
        rain: d.precipitation_probability_max[i],
        code: d.weather_code[i],
      })),
    }
    if (!validWeather(w) || !Number.isFinite(current.temperature_2m)) throw Error()
    try {
      await save((next) => {
        if (ticket === serial) {
          next.weather = w
          if (gpsError) next.settings.gps = false
        }
      })
      failed = false
    } catch {
      failed = true
      notice = '天気を保存できませんでした。空き容量をご確認ください。'
    }
  } catch {
    if (ticket === serial) {
      failed = true
      notice += navigator.onLine ? '天気の更新に失敗しました。' : 'オフラインです。'
    }
  } finally {
    if (ticket === serial) {
      busy = false
      repaint()
    }
  }
}
async function change(gps, place) {
  stopWeather()
  await save((s) => {
    s.settings.gps = gps
    if (place) s.settings.fixed = place
  })
  close()
  refresh(true)
}
function search() {
  results = [nagoya]
  const f = form(
    '地域を変更',
    field('都市名', 'city', '', 'text', 'placeholder="例　名古屋、東京、London" required autofocus') +
      `<div id="results">${btn('chooseCity', '愛知県 名古屋市', 'map-pin', '0', 'plain')}</div>${attr()}`,
    async ({ city }) => {
      const target = $('#results', f)
      target.textContent = '検索中…'
      const local = cities
        .filter(([name, area]) => (area + name).includes(city))
        .sort((a, b) => a[0].length - b[0].length)
        .slice(0, 15)
        .map(([name, area, lat, lon]) => ({ name, area, lat, lon }))
      let online = [],
        error = ''
      if (!local.length)
        try {
          const res = await request(
            'https://geocoding-api.open-meteo.com/v1/search?name=' +
              encodeURIComponent(city) +
              '&count=10&language=ja',
          )
          online = (res.results || [])
            .map((x) => ({
              name: x.name,
              area: [x.country, x.admin1].filter(Boolean).join(' '),
              lat: x.latitude,
              lon: x.longitude,
            }))
            .filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon))
        } catch {
          error = 'オンライン検索ができませんでした。'
        }
      if (!f.isConnected) return false
      results = [...local, ...online]
      target.innerHTML =
        results.map((x, i) => btn('chooseCity', x.area + ' ' + x.name, 'map-pin', i, 'item')).join('') ||
        empty(error || '該当なし。市区町村名やローマ字でもお試しください。')
      return false
    },
    { button: '検索' },
  )
}
Object.assign(actions, {
  refresh: () => refresh(true),
  gps: () => change(true),
  fixed: () => change(false),
  searchCity: search,
  chooseCity: (i) => change(false, results[i]),
})
