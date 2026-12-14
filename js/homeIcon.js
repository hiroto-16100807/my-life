import { $, actions, btn, card, external, ic, toast } from './ui.js'

// 写真本体や画像の位置情報は送信しない。タブを閉じるまでリサイズ後の PNG だけをメモリに保持する。
let selected = ''
const defaultIcon = $('link[rel="apple-touch-icon"]').getAttribute('href')
function setIcon(href) {
  const old = $('link[rel="apple-touch-icon"]')
  const next = old.cloneNode(false)
  next.href = href
  old.replaceWith(next)
}
export function iconPage() {
  return (
    card(
      `${ic('smartphone')} ホーム画面のアイコン`,
      `
 <p class="copy">下の画像がホーム画面用のアイコンです。標準の画像を使う場合、写真を選ぶ必要はありません。</p>
 <div class="iconSample"><img width="98" height="98" alt="アイコンのプレビュー" src="${selected || defaultIcon}"><span>My Life</span></div>
 <div class="stack">${btn('useIcon', 'この画像でホームを開く', 'house', '', 'primary')}
 <details><summary>別の写真を試す</summary>
 <p class="copy">写真は端末内で正方形に整えます。アップロードは行いません。Safariによっては標準の画像が使われます。</p>
 ${btn('pickIcon', '写真を選ぶ', 'image')}<input id="iconFile" type="file" accept="image/*" hidden>
 <p role="status" id="iconStatus" hidden></p></details>
 <div class="stack" id="iconActions" ${selected ? '' : 'hidden'}>
 ${btn('resetIcon', '標準の画像に戻す', '', '', 'plain')}
 </div></div>
 <ol class="steps"><li>「この画像でホームを開く」を押します。</li>
 <li>Safariの共有メニューで「ホーム画面に追加」を開き、プレビューの画像を確認してください。</li>
 <li>希望の画像が表示されたら「追加」を押します。端末によっては標準の画像が使われます。</li></ol>
 <small>既に追加したアイコンは変わりません。今のアプリは消さずに、まずバックアップを保存してください。追加し直したアプリは記録が別になることがあります。</small>`,
    ) +
    card(
      '別の写真を使いたいとき',
      `<p class="copy">「ショートカット」で「URLを開く」を作成し、このアプリのURLを指定します。共有から「ホーム画面に追加」を選び、アイコンをタップして写真を選べます。この方法ではSafariが開きます。</p>
 <details><summary>サイトの管理者が全員のアイコンを変える方法</summary>
 <p class="copy">選んだ画像をPNGで保存し、ファイル名を <b>apple-touch-icon.png</b> にします。GitHubのリポジトリ直下に同名でアップロードし「Commit changes」を選びます。公開後にSafariで開いてください。</p>
 <p class="copy"><b>GitHubにアップロードした画像は公開され、履歴にも残ります。</b> 公開できる画像だけを使ってください。</p>
 <div class="stack"><a id="saveIcon" class="soft wide" download="apple-touch-icon.png" ${selected ? 'href="' + selected + '"' : 'hidden'}>apple-touch-icon.png を保存</a>
 ${external('https://github.com/hiroto-16100807/my-life/upload/main', 'GitHubのアップロード画面を開く')}</div></details>`,
    )
  )
}
export function bindIcon() {
  const input = $('#iconFile'),
    status = $('#iconStatus')
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    input.value = ''
    const src = URL.createObjectURL(file)
    status.hidden = false
    status.textContent = '画像を準備中…'
    try {
      if (file.type === 'image/svg+xml') throw Error()
      const img = new Image()
      img.src = src
      await img.decode()
      if (!input.isConnected) return
      const c = document.createElement('canvas')
      c.width = c.height = 180
      const ctx = c.getContext('2d'),
        w = img.naturalWidth,
        h = img.naturalHeight,
        size = Math.min(w, h)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, 180, 180)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, (w - size) / 2, (h - size) / 2, size, size, 0, 0, 180, 180)
      selected = c.toDataURL('image/png')
      $('.iconSample img').src = selected
      $('#saveIcon').href = selected
      $('#saveIcon').hidden = $('#iconActions').hidden = false
      status.hidden = true
    } catch {
      status.textContent = '画像を読み込めませんでした。JPEGかPNGを選んでください。'
    } finally {
      URL.revokeObjectURL(src)
    }
  }
}
actions.pickIcon = () => $('#iconFile').click()
actions.resetIcon = () => {
  selected = ''
  setIcon(defaultIcon)
  $('.iconSample img').src = defaultIcon
  $('#saveIcon').removeAttribute('href')
  $('#saveIcon').hidden = $('#iconActions').hidden = $('#iconStatus').hidden = true
}
actions.useIcon = () => {
  history.replaceState({ internal: false }, '', './')
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  if (selected) setIcon(selected)
  toast('共有 → ホーム画面に追加で、画像をご確認ください。')
}
