import { iphonePanel } from './iphone.js'
import { googlePanel } from './google.js'
import { data, save } from './storage.js'
import { stamp, money } from './dates.js'
import { $, actions, ic, btn, card, esc, segment, external, toast, redraw, form, field } from './ui.js'
import { regionControls } from './weather.js'
import { widgetGuide } from './widget.js'
import { restore } from './backup.js'
export const NAME = 'My Life',
  VERSION = '1.5.0'
const media = matchMedia('(prefers-color-scheme: dark)')
export function theme() {
  const s = data.settings.theme
  const dark = s === 'dark' || (s === 'system' && media.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  $('meta[name="theme-color"]').content = dark ? '#212126' : '#d3d3d8'
}
media.addEventListener?.('change', () => {
  if (data) theme()
})
const setting = (title, content, icon) => card(`${ic(icon, 19, 'blue')} ${title}`, content)
const size = (n) =>
  n > 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : (n / 1048576).toFixed(2) + ' MB'
export function settings() {
  const s = data.settings
  return (
    setting(
      '外観',
      segment(
        'theme',
        [
          ['light', 'ライト'],
          ['dark', 'ダーク'],
          ['system', '端末に合わせる'],
        ],
        s.theme,
      ),
      'sun',
    ) +
    (location.pathname.endsWith('/today.html')
      ? ''
      : setting(
          'シンプルカレンダー連携',
          '<div id="iphonePanel">' + iphonePanel() + '</div>',
          'smartphone',
        ) + setting('Googleカレンダー連携', googlePanel(), 'calendar-days')) +
    setting('iPhoneウィジェット（Scriptable・任意）', widgetGuide(), 'smartphone') +
    setting('天気の地域', `<div id="region">${regionControls()}</div>`, 'map-pin') +
    setting(
      '節約目標',
      `<div class="row"><strong class="green">${s.goal ? money(s.goal) : '未設定'}</strong>${btn('goal', '目標を設定', 'target')}</div>`,
      'piggy-bank',
    ) +
    setting(
      'バックアップと復元',
      `<p>最終バックアップ　<span id="lastBackup">${s.lastBackup ? stamp(s.lastBackup) : '未作成'}</span></p>
     <small>日時はダウンロードを開始したファイルの作成時刻です。保存完了は端末でご確認ください。個人情報や写真を含むため、安全な場所に保管してください。</small>
     <div class="stack">${btn('backup', 'バックアップを作成', 'download', '', 'primary')}${btn('load', 'ファイルから復元', 'upload')}<input id="restore" type="file" hidden accept=".json,application/json"></div>`,
      'database',
    ) +
    setting(
      'データの保存',
      `<div id="space" class="muted"></div><p class="copy">記録や写真はこのブラウザの IndexedDB に保存します。Google 連携を有効にした場合のみ、通常の予定を同期します。ブラウザデータの削除、端末の空き容量不足、アプリの削除などで失われる可能性があります。定期的にバックアップしてください。</p>
     <p id="persistent"></p>${btn('persist', '永続保存をリクエスト', 'hard-drive')}<div class="line">${btn('wipe', 'データを全削除', 'trash-2', '', 'red')}</div>`,
      'hard-drive',
    ) +
    setting(
      'ホーム画面に追加',
      `<p class="copy">iPhone の Safari で開き、共有ボタンから「ホーム画面に追加」を選びます。「Webアプリとして開く」があればオンにして「追加」をタップしてください。</p><small>Safari とホーム画面で保存領域が分かれる場合があります。移行にはバックアップをお使いください。</small><div class="stack">${btn('go', 'ホーム画面のアイコンを確認', 'image', 'icon')}</div>`,
      'smartphone',
    ) +
    setting(
      'プライバシー',
      `<p class="copy">個人の記録はこの端末に保存します。iPhone の自動追加を有効にすると、通常の予定の名前・日時・終日・場所を URL でショートカットに渡します。保存先によっては iCloud や Google、共有相手にも反映されます。「保存してGoogleを開く」「Googleに追加」を押すと、予定名・日時・場所・繰り返しを Google の入力画面に渡します。これらはブラウザの履歴に残る場合があります。双方向の Google 連携を設定すると、認証とカレンダー選択に必要な情報を Google とやり取りします。同期対象は通常の予定（説明・場所を含む）です。天気のために地域の座標を Open-Meteo に送信します。端末の地名検索で候補がないときだけ、検索語を同社の地名検索に送ります。Scriptable を使う場合は、「今日の予定を反映」を押したときだけ、表示に必要な予定・タスク・日課の情報をクリップボード経由でScriptableに渡します。Safariで受け取ると、表示用コピーをブラウザの別領域に保存します。アクセス解析は使いません。</p>
    <small>外部リンクは通信が必要です。移動先のプライバシーポリシーが適用されます。端末のロックで記録を保護してください。</small>
    <p>天気　${external('https://open-meteo.com/', 'Open-Meteo')}<br>地名　${external('https://www.geonames.org/', 'GeoNames')}（加工）<br>${external('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}　・　アイコン　${external('https://lucide.dev/', 'Lucide')}</p>`,
      'shield-check',
    ) +
    setting(
      NAME,
      `<div class="row"><small>バージョン ${VERSION}</small>${btn('update', '更新を確認', 'refresh-cw')}</div><small id="swstate"></small>`,
      'info',
    )
  )
}
export async function bindSettings() {
  $('#restore').onchange = (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    restore(f)
  }
  if ($('#swstate'))
    $('#swstate').textContent = navigator.serviceWorker?.controller
      ? 'オフライン対応が有効です。'
      : '初回の準備中、またはオフライン機能は利用できません。'
  const space = $('#space'),
    persistent = $('#persistent')
  try {
    const stat = await navigator.storage.estimate()
    space.textContent = 'このサイトの使用容量　' + size(stat.usage) + ' / ' + size(stat.quota)
  } catch {
    space.textContent = '容量情報は取得できません。'
  }
  try {
    persistent.textContent = (await navigator.storage.persisted())
      ? '永続ストレージが許可されています。'
      : '永続ストレージは未許可です。'
  } catch {
    persistent.textContent = 'この端末では永続保存の状態を確認できません。'
  }
}
Object.assign(actions, {
  async theme(v) {
    await save((s) => (s.settings.theme = v))
    theme()
    redraw()
  },
  goal() {
    form(
      '節約目標を設定',
      field(
        '目標金額（円）',
        'goal',
        data.settings.goal || '',
        'number',
        'min="0" max="9999999999" inputmode="numeric" placeholder="空欄で目標を解除"',
      ),
      async (v) => {
        await save((s) => (s.settings.goal = +v.goal))
        redraw()
      },
    )
  },
  load() {
    $('#restore').click()
  },
  async persist() {
    try {
      const ok = await navigator.storage.persist()
      toast(ok ? '永続保存が許可されました。' : '許可されませんでした。定期的にバックアップしてください。')
      bindSettings()
    } catch {
      toast('このブラウザでは要求できません。バックアップをご利用ください。')
    }
  },
})
