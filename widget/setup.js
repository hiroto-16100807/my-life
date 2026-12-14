// 更新ページとアプリ内の設定画面で、同じ配布ファイルと手順を使用する。
export async function installPanel(box) {
  box.innerHTML = `
    <div class="stack">
      <button class="primary wide" type="button" id="widgetCopy" disabled>コードを準備中…</button>
      <a class="soft wide" href="scriptable:///open/MyLife">Scriptable で MyLife を開く</a>
    </div>
    <p id="copyStatus" role="status"></p>
    <details><summary>コードを表示</summary><textarea readonly rows="6" aria-label="Scriptable用コード"></textarea></details>
    <details><summary>ホーム画面版を直接開ける場合</summary>
      <p class="copy">iPhoneの「ショートカット」で「アプリを開く」を追加し、アプリの候補に My Life があるか確認してください。候補にない場合は、下の設定は不要です。</p>
      <ol class="steps">
        <li>My Life を選び、ショートカット名を <b>MyLifeOpen</b> にします。別の用途で同名のものがある場合はこの設定を使わないでください。</li>
        <li>ショートカットを実行し、いつもの記録が開くことを確認します。「URLを開く」はSafariが開くため使いません。</li>
        <li>ホーム画面のウィジェットを長押し →「ウィジェットを編集」→「Parameter」に <b>app</b> と入力します。空欄に戻すと閲覧用の一覧が開きます。</li>
      </ol>
    </details>`
  const copy = box.querySelector('#widgetCopy')
  const source = box.querySelector('textarea')
  const status = box.querySelector('#copyStatus')
  try {
    const res = await fetch(new URL('MyLifeToday.js', import.meta.url))
    if (!res.ok) throw Error()
    const code = await res.text()
    if (
      !code.startsWith('// My Life for Scriptable') ||
      !code.includes('scriptable:///run/MyLife?view=today')
    )
      throw Error()
    source.value = code
    copy.textContent = 'コードをコピー'
    copy.disabled = false
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(code)
        copy.textContent = 'コピーしました'
        status.textContent = 'Scriptable の MyLife に貼り付けてください。'
      } catch {
        source.parentElement.open = true
        source.focus()
        source.select()
        status.textContent = '下のコードをすべて選択してコピーしてください。'
      }
    }
  } catch {
    copy.textContent = 'コードを再読み込み'
    copy.disabled = false
    status.textContent = '読み込めませんでした。接続を確認してください。'
    copy.onclick = () => installPanel(box)
  }
}
const panel = document.querySelector('#widgetUpdate')
if (panel) installPanel(panel)
