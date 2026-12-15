import { data, save, uid } from './storage.js'
import { actions, btn, check, field, form, esc, toast, redraw, $ } from './ui.js'
import { iphoneOn, shortcutName, shortcutURL } from './iphone-event.js'
import { swatch } from './genres.js'

const help =
  '<a href="./iphone.html" target="_blank" rel="noopener noreferrer">iPhone での作り方と色分け</a>'
const linkGuide =
  '<a href="./google.html#shared" target="_blank" rel="noopener noreferrer">Google 経由で両方から追加する方法</a>'

export function iphonePanel() {
  if (data.google?.key)
    return (
      '<div class="stack"><strong>Google 経由で連携</strong><p class="copy">下の同期先と同じ Google カレンダーを iPhone に追加し、シンプルカレンダーで表示します。ジャンルごとの保存先は「同期先を変更」で設定できます。</p>' +
      linkGuide +
      '</div>'
    )
  const on = iphoneOn(data)
  return `<div class="stack">
    <strong>${on ? '新しい予定の自動追加　ON' : 'iPhone のショートカットで自動追加'}</strong>
    <p class="copy">${on ? '保存時に「' + esc(data.iphone.name) + '」またはジャンル別のショートカットを開きます。' : '新しい予定を保存したとき、iPhone のカレンダーに追加します。Google Cloud と Scriptable は不要です。'}</p>
    ${btn('iphoneSetup', on ? '保存先・色分けの設定' : '自動追加を設定', 'smartphone', '', 'soft wide')}
    ${on ? btn('iphoneOff', '自動追加をオフにする', '', '', 'plain') : ''}
    <small>一方向の追加です。編集・削除は各アプリで行います。繰り返しは初回だけを渡します。</small>
    ${help}${linkGuide}</div>`
}

actions.iphoneSetup = async () => {
  if (data.google?.key) return redraw()
  // 別のアプリに切り替えて設定画面が再読み込みされても名前が変わらないようにする。
  if (!data.iphone)
    await save((s) => {
      s.iphone ||= { name: 'Life' + uid().slice(0, 8), routes: [], enabled: false }
    })
  const c = data.iphone
  form(
    'シンプルカレンダー連携',
    `<p class="copy">最初に、下の名前で iPhone の「ショートカット」を作ります。文字を変えた場合は両方を同じ名前にしてください。</p>
    ${field('基本のショートカット名', 'name', c.name, 'text', 'required maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false"')}
    ${btn('copyShortcutName', '名前をコピー', 'copy')}
    ${help}
    <details class="draftOptions"><summary>ジャンル別の保存先（任意）</summary><div class="stack">
    <p class="copy">色を分けたい場合は、基本のショートカットを複製して保存先のカレンダーを変え、そのショートカット名を入力します。空欄は基本の保存先を使います。</p>
    ${data.genres.map((g) => field('<span>' + swatch(g.color) + ' ' + esc(g.title) + '</span>', 'dest' + g.id, c.routes.find((x) => x.genreId === g.id)?.name, 'text', 'placeholder="基本と同じ" maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false"')).join('') || '<small>予定のジャンルを作ると、ここに表示されます。</small>'}
    </div></details>
    <small>予定名・開始・終了・終日・場所が、指定したショートカットに渡ります。自分で作ったものだけを指定してください。共有カレンダーに追加すると他の人にも見えます。iOS が確認を求めることがあります。</small>
    ${check('ショートカットを作成したので、新しい予定の保存時に実行する', 'enabled', c.enabled)}`,
    async (v) => {
      const routes = data.genres
        .map((g) => ({ genreId: g.id, name: v['dest' + g.id] }))
        .filter((x) => x.name)
      await save((s) => {
        if (s.google?.key) throw Error('Google の同期先が設定されています。')
        s.iphone = { name: v.name, enabled: !!v.enabled, routes }
      })
      redraw()
      toast(
        v.enabled
          ? '次に新しい予定を保存すると、ショートカットを開きます。'
          : '設定を保存しました。自動追加はオフです。',
      )
    },
  )
}
actions.copyShortcutName = async (_, b) => {
  const el = b.form.elements.name
  try {
    await navigator.clipboard.writeText(el.value.trim())
    b.textContent = 'コピーしました'
  } catch {
    el.select()
    b.textContent = '選択した名前をコピーしてください'
  }
}
actions.iphoneOff = async () => {
  await save((s) => {
    s.iphone.enabled = false
  })
  redraw()
}

export function bindDestination(f) {
  const box = $('#calendarDestination', f)
  if (!box) return
  const el = f.elements
  function show() {
    const name = shortcutName(data.iphone, el.genre.value)
    box.hidden = !el.iphoneSend.checked
    box.textContent =
      '保存時に「' +
      name +
      '」を開きます。' +
      (el.repeat.value === 'none' ? '' : '繰り返しは初回のみです。') +
      '追加結果はシンプルカレンダーで確認してください。'
  }
  f.addEventListener('change', show)
  show()
}

export function sendToIphone(id, date) {
  if (location.pathname.endsWith('/today.html')) return
  const url = shortcutURL(data, id, date)
  if (!url) return
  // 成否は PWA から確認できない。失敗時も端末の予定を残し、手動で再試行できるようにする。
  toast('端末に保存済みです。追加結果はシンプルカレンダーで確認してください。')
  const link = document.createElement('a')
  link.href = url
  link.rel = 'noreferrer'
  document.body.append(link)
  link.click()
  link.remove()
}

actions.iphoneRetry = async (value) => {
  const [id, date] = value.split('/')
  if (!shortcutURL(data, id, date)) return redraw()
  if (!window.confirm('この回を iPhone に追加しますか？ すでに追加されている場合は重複します。')) return
  // Safari での再試行はタップと同時に実行し、非同期の保存処理を挟まない。
  sendToIphone(id, date)
  await save((s) => {
    const e = s.events.find((x) => x.id === id)
    if (e) e.iphoneRequested = date
  })
  redraw()
}
