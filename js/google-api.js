import { zone } from './google-events.js'
const api = 'https://www.googleapis.com/calendar/v3/'
const scopes = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events',
]
const fields =
  'id,status,etag,eventType,summary,start,end,description,location,recurrence,recurringEventId,originalStartTime'
const slot = 'my-life.calendar.oauth.v1'
let library, memory, expiry
export function loadGoogle() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (!library)
    library = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'
      s.referrerPolicy = 'strict-origin-when-cross-origin'
      s.async = true
      const fail = () => {
        clearTimeout(timer)
        s.remove()
        library = null
        reject(Error('Google の認証画面を準備できません。接続やコンテンツブロッカーを確認してください。'))
      }
      const timer = setTimeout(fail, 20000)
      s.onload = () => {
        clearTimeout(timer)
        if (window.google?.accounts?.oauth2) resolve()
        else fail()
      }
      s.onerror = fail
      document.head.append(s)
    })
  return library
}
export function forget() {
  clearTimeout(expiry)
  memory = null
  try {
    sessionStorage.removeItem(slot)
  } catch {}
}
export function remember(auth) {
  forget()
  memory = auth
  try {
    sessionStorage.setItem(slot, JSON.stringify(auth))
  } catch {}
  expiry = setTimeout(
    () => {
      forget()
      document.dispatchEvent(new Event('google-status'))
    },
    Math.max(0, auth.until - Date.now()),
  )
}
export function session(g) {
  if (!memory) {
    try {
      const a = JSON.parse(sessionStorage.getItem(slot))
      if (
        a &&
        a.until > Date.now() &&
        a.until <= Date.now() + 3600000 &&
        a.client === g?.client &&
        a.sub === g?.sub
      )
        remember(a)
      else if (a) forget()
    } catch {}
  }
  if (memory && memory.until <= Date.now()) forget()
  if (memory && memory.client === g?.client && memory.sub === g?.sub) return memory
}
export function revoke(token) {
  if (!token) return
  loadGoogle()
    .then(() => window.google.accounts.oauth2.revoke(token, () => {}))
    .catch(() => {})
}
export function authorize(g) {
  const { client, email, sub } = g
  return new Promise((resolve, reject) => {
    const request = window.google.accounts.oauth2.initTokenClient({
      client_id: client,
      scope: scopes.join(' '),
      include_granted_scopes: false,
      ...(email ? { login_hint: email } : {}),
      error_callback: () =>
        reject(Error('Google の画面が閉じられました。ポップアップを許可してやり直してください。')),
      callback: async (result) => {
        try {
          if (result.error || !result.access_token || !Number(result.expires_in))
            throw Error('Google の許可を確認できません。もう一度連携してください。')
          if (!window.google.accounts.oauth2.hasGrantedAllScopes(result, ...scopes.slice(2)))
            throw Error('カレンダー一覧の読み取りと予定の読み書きの両方を許可してください。')
          const auth = {
            token: result.access_token,
            client,
            until: Date.now() + Math.min(3540, Math.max(1, Number(result.expires_in) - 45)) * 1000,
          }
          const user = await requestJSON(auth, 'https://www.googleapis.com/oauth2/v3/userinfo')
          if (!user.email || !user.sub)
            throw Error('Google アカウントを確認できません。メールアドレスへのアクセスを許可してください。')
          if (sub && sub !== user.sub)
            throw Error('前回と異なるアカウントです。切り替える場合は先に連携を解除してください。')
          Object.assign(auth, { sub: user.sub, email: user.email })
          const choices = await calendars(auth)
          resolve({ auth, choices })
        } catch (err) {
          reject(err)
        }
      },
    })
    request.requestAccessToken({ prompt: sub ? '' : 'select_account' })
  })
}
export async function keyFor(sub, id) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([sub, id])))
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('')
}
async function requestJSON(auth, url, { method = 'GET', body, etag, signal } = {}) {
  if (signal?.aborted) throw Error('同期を停止しました。')
  if (!auth || auth.until <= Date.now())
    throw Object.assign(Error('Google の再認証が必要です。'), { status: 401 })
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.addEventListener('abort', cancel)
  const timer = setTimeout(cancel, 25000)
  try {
    const res = await fetch(url, {
      method,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + auth.token,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(etag ? { 'If-Match': etag } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    if (!res.ok) {
      const messages = {
        401: '認証期限が切れました。再認証してください。',
        403: 'Google のアクセス権限や利用上限を確認してください。',
        404: '同期先の予定やカレンダーが見つかりません。',
        409: '同じ ID の予定があります。',
        410: 'Google の同期期限が切れました。',
        412: '同期中に予定が変更されました。もう一度取得します。',
        429: 'Google の利用上限に達しました。しばらく待ってください。',
      }
      throw Object.assign(
        Error(
          messages[res.status] || 'Google カレンダーで処理できませんでした。日時や権限を確認してください。',
        ),
        { status: res.status },
      )
    }
    return res.status === 204 ? null : await res.json()
  } catch (e) {
    if (e.status) throw e
    throw Error('Google との通信に失敗しました。変更は端末に残っています。')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}
async function pages(auth, path, options, signal) {
  const items = [],
    seen = new Set()
  let token
  do {
    if (seen.has(token)) throw Error('Google のページ情報が不正です。')
    seen.add(token)
    const query = new URLSearchParams(options)
    if (token) query.set('pageToken', token)
    const page = await requestJSON(auth, path + '?' + query, { signal })
    if (page && !('items' in page) && (page.nextSyncToken || page.nextPageToken)) page.items = []
    if (!Array.isArray(page?.items)) throw Error('Google から予定の一覧を取得できませんでした。')
    items.push(...page.items)
    token = page.nextPageToken
    if (!token) return { items, cursor: page.nextSyncToken }
  } while (token)
}
export async function calendars(auth) {
  const { items } = await pages(auth, api + 'users/me/calendarList', {
    minAccessRole: 'writer',
    showHidden: true,
    maxResults: '250',
    fields: 'nextPageToken,items(id,summary,summaryOverride,accessRole,primary,deleted,backgroundColor)',
  })
  return items
    .filter((x) => !x.deleted && x.id && ['owner', 'writer'].includes(x.accessRole))
    .map((x) => ({
      id: x.id,
      name: x.summaryOverride || x.summary || x.id,
      primary: !!x.primary,
      color: x.backgroundColor,
    }))
    .sort((a, b) => b.primary - a.primary)
}
export function calendarAPI(auth, id, signal) {
  const base = api + 'calendars/' + encodeURIComponent(id) + '/events'
  const url = (rid) => base + '/' + encodeURIComponent(rid)
  const query = '?' + new URLSearchParams({ fields })
  return {
    async changes(cursor) {
      const opts = {
        timeZone: zone,
        eventTypes: 'default',
        showDeleted: 'true',
        singleEvents: 'false',
        maxResults: '2500',
        fields: 'nextPageToken,nextSyncToken,items(' + fields + ')',
      }
      if (cursor) opts.syncToken = cursor
      const response = await pages(auth, base, opts, signal)
      if (!response.cursor) throw Error('Google の同期情報が不完全です。前の記録を保持しました。')
      return response
    },
    async instance(parent, original) {
      const { items } = await pages(
        auth,
        url(parent) + '/instances',
        {
          originalStart: original,
          timeZone: zone,
          showDeleted: 'true',
          fields: 'nextPageToken,items(' + fields + ')',
        },
        signal,
      )
      if (items.length !== 1 || items[0].recurringEventId !== parent)
        throw Error('繰り返しの対象日を特定できませんでした。')
      return items[0]
    },
    get: (rid) => requestJSON(auth, url(rid) + query, { signal }),
    insert: (rid, body) =>
      requestJSON(auth, base + query, { method: 'POST', body: { ...body, id: rid }, signal }),
    update: (rid, body, etag) =>
      requestJSON(auth, url(rid) + query, { method: 'PATCH', body, etag, signal }),
    remove: (rid, etag) => requestJSON(auth, url(rid), { method: 'DELETE', etag, signal }),
  }
}
