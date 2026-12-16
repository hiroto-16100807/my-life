import { icons } from './icons.js'
export const $ = (q, root = document) => root.querySelector(q)
export const $$ = (q, root = document) => [...root.querySelectorAll(q)]
export const esc = (s = '') =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export const ic = (name, size = 20, cls = '') =>
  `<svg class="icon ${cls}" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name] || ''}</svg>`
export const actions = Object.create(null)
export const route = () => location.hash.slice(1).split('/')[0] || 'home'
export const param = () => location.hash.split('/')[1] || ''
export const redraw = () => document.dispatchEvent(new Event('draw'))
export const go = (to) => {
  if (location.hash === '#' + to) redraw()
  else location.hash = to
}
export const btn = (a, text, icon = '', v = '', cls = 'soft', attrs = '') =>
  `<button type="button" class="${cls}" data-a="${a}" data-v="${esc(v)}" ${attrs}>${icon ? ic(icon, 17) : ''}${esc(text)}</button>`
export const ib = (a, icon, label, v = '', cls = '') =>
  `<button type="button" class="ib ${cls}" data-a="${a}" data-v="${esc(v)}" title="${esc(label)}" aria-label="${esc(label)}">${ic(icon)}</button>`
export const arrow = ic('chevron-right', 18, 'chev')
export const card = (title, content, extra = '', cls = '') =>
  `<section class="card ${cls}">${title ? `<div class="row heading"><h2>${title}</h2>${extra}</div>` : ''}${content}</section>`
export const homeCard = (page, title, content, cls = '') =>
  `<section class="card homecard ${cls}" data-a="go" data-v="${page}"><button class="headlink" type="button" data-a="go" data-v="${page}">${title}${arrow}</button>${content}</section>`
export const empty = (text) => `<p class="empty">${esc(text)}</p>`
export const opts = (items, v) =>
  items
    .map(
      ([value, text]) =>
        `<option value="${esc(value)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(text)}</option>`,
    )
    .join('')
export const select = (label, k, v, options, extra = '') =>
  `<label>${label}<select name="${k}" ${extra}>${opts(options, v)}</select></label>`
export const field = (label, k, v = '', type = 'text', extra = '') =>
  `<label>${label}<input type="${type}" name="${k}" value="${esc(v)}" ${extra} ${type === 'date' || type === 'datetime-local' ? 'min="1000-01-01' + (type === 'date' ? '' : 'T00:00') + '" max="9999-12-31' + (type === 'date' ? '' : 'T23:59') + '"' : ''}></label>`
export const titleField = (name, v) => field(name, 'title', v, 'text', 'maxlength="180" required')
export const area = (label, v = '', k = 'memo') =>
  `<label>${label}<textarea name="${k}" rows="3">${esc(v)}</textarea></label>`
export const check = (label, k, on) =>
  `<label class="check"><input type="checkbox" name="${k}" ${on ? 'checked' : ''}>${label}</label>`
export const both = (a, b) => `<div class="pair">${a}${b}</div>`
export const catMemo = (x) =>
  field('カテゴリー（任意）', 'cat', x.cat, 'text', 'maxlength="60"') + area('メモ（任意）', x.memo)
export const segment = (a, items, v) =>
  `<div class="segment">${items.map(([k, t]) => btn(a, t, '', k, k === v ? 'chosen' : '', `aria-pressed="${k === v}"`)).join('')}</div>`
export const safeLink = (s) => {
  try {
    const u = new URL(s)
    return /^https?:\/\//i.test(s) && ['http:', 'https:'].includes(u.protocol) && !!u.hostname
  } catch {
    return false
  }
}
export const external = (url, name) =>
  safeLink(url)
    ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name || url)}</a>`
    : esc(name || url)
export const dialog = $('dialog')
export function close() {
  dialog.close()
  dialog.innerHTML = ''
  dialog.className = ''
}
export function sheet(title, body, cls = '') {
  if (dialog.open) close()
  dialog.className = cls
  dialog.innerHTML = `<div class="row sheethead"><h2 id="sheetTitle" tabindex="-1" autofocus>${esc(title)}</h2>${ib('close', 'x', '閉じる')}</div><div class="sheetbody">${body}</div>`
  dialog.showModal()
  dialog.scrollTop = 0
}
export function form(title, body, submit, { button = '保存', danger = false, del, setup } = {}) {
  sheet(
    title,
    `<form><div class="fields">${body}</div><p class="error" role="alert" hidden></p><div class="row foot">${del ? btn('deleteItem', '削除', 'trash-2', '', 'red') : btn('close', 'キャンセル', '', '', 'plain')}<button class="${danger ? 'danger' : 'primary'}" type="submit">${esc(button)}</button></div></form>`,
  )
  const f = $('form', dialog)
  const fail = (msg) => {
    const el = $('.error', f)
    el.textContent = msg
    el.hidden = false
    el.scrollIntoView({ block: 'nearest' })
  }
  if (del) $('[data-a="deleteItem"]', f).onclick = () => del(f)
  f.onsubmit = async (event) => {
    event.preventDefault()
    const fd = new FormData(f),
      values = Object.fromEntries(fd)
    for (const el of $$('input[type=text],input[type=url]', f)) {
      if (el.name) values[el.name] = el.value.trim()
      if (el.required && !el.value.trim()) return fail('空白以外の文字を入力してください。')
    }
    const b = $('[type="submit"]', f)
    if (b.disabled) return
    b.disabled = true
    try {
      if ((await submit(values, fd, f, event.submitter)) === false) return
      if (f.isConnected) close()
    } catch (e) {
      if (f.isConnected) fail(errorText(e))
      else warn(e)
    } finally {
      b.disabled = false
    }
  }
  setup?.(f)
  return f
}
export function confirmAction(title, message, button, act, extra = '') {
  return form(title, `<p class="copy">${esc(message)}</p>${extra}`, act, { button, danger: true })
}
export const errorText = (e) =>
  e.name === 'QuotaExceededError'
    ? '空き容量が不足しています。保存できませんでした。'
    : e.name === 'Error'
      ? e.message
      : '保存または読み込みに失敗しました。空き容量とブラウザの設定をご確認ください。'
export function warn(e) {
  console.error(e)
  const el = $('#alert')
  el.textContent = errorText(e)
  el.hidden = false
}
let timer
export function toast(text) {
  const el = $('#toast')
  el.textContent = text
  el.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (el.hidden = true), 3500)
}
actions.close = close
actions.go = (v) => {
  close()
  go(v)
}
document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-a]')
  if (!button || (e.target.closest('a,input,select,textarea,button,label') && !button.matches('button,a')))
    return
  const fn = actions[button.dataset.a]
  if (fn && !button.disabled) {
    try {
      await fn(button.dataset.v, button, e)
    } catch (err) {
      warn(err)
    }
  }
})
dialog.addEventListener('click', (e) => {
  if (
    e.target === dialog &&
    (e.clientY < dialog.getBoundingClientRect().top ||
      e.clientX < dialog.getBoundingClientRect().left ||
      e.clientX > dialog.getBoundingClientRect().right)
  )
    close()
})
