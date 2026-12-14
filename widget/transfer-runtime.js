// Scriptable 本体とウィジェットの両方から同じローカルファイルを開く。
// Web に渡す URL は照合用の乱数のみ。名前や日時は含めない。
export async function runWidget(fixedGlyphs) {
  const files = FileManager.local()
  const store = files.joinPath(files.documentsDirectory(), 'my-life-today-v2.json')
  const oldStore = files.joinPath(files.libraryDirectory(), 'my-life-widget-v1.json')
  const params = args.queryParameters || {}
  const day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)
  const family = config.widgetFamily || 'medium'
  const widget = new ListWidget()
  const home = 'https://hiroto-16100807.github.io/my-life/today.html'
  const inWidget = config.runsInWidget
  function read(path) {
    try {
      return files.fileExists(path) ? readTransfer(files.readString(path)) : null
    } catch {
      return null
    }
  }
  async function prompt(title, message, label) {
    const alert = new Alert()
    alert.title = title
    alert.message = message
    alert.addAction(label)
    alert.addCancelAction('閉じる')
    return (await alert.presentAlert()) === 0
  }
  let saved = read(store) || read(oldStore)
  // 「Parameter」に貼り付けた場合も新しい方を優先する。
  const param = args.widgetParameter
  const pinned = inWidget ? readTransfer(typeof param === 'string' ? param : JSON.stringify(param)) : null
  if (pinned && (!saved || pinned.sent > saved.sent)) saved = pinned
  let showInSafari = false
  if (!inWidget) {
    if (params.reset === '1') {
      if (
        await prompt(
          'ウィジェットの予定を消去',
          'アプリ本体の記録は残ります。Safariの表示用コピーと手動設定したParameterは別に消してください。',
          '消去する',
        )
      ) {
        for (const path of [store, oldStore, store + '.tmp']) if (files.fileExists(path)) files.remove(path)
        saved = null
      }
    } else if (params.copy === '1') {
      if (!saved?.ticket) {
        await prompt(
          'まだ受け取っていません',
          'ホーム画面の lifestyle を更新し、「今日の予定を反映」からコピーしてください。',
          'ウィジェットを見る',
        )
      } else if (
        await prompt(
          'Safariにもう一度渡す',
          '保存した予定をクリップボードにコピーし、Safariを開きます。ほかのApple端末に共有される場合があります。',
          'コピーして開く',
        )
      ) {
        Pasteboard.copyString(JSON.stringify(saved))
        showInSafari = true
      }
    } else {
      // 共有リンクが起動できない端末では、コピー直後に MyLife を直接実行できる。
      const manual =
        !params.ml &&
        params.clip !== '1' &&
        (await prompt(
          '今日の予定',
          'lifestyle でコピーした予定を読み込みますか？',
          'コピーした予定を読み込む',
        ))
      if (manual || params.ml || params.clip === '1') {
        let raw = params.ml
        if (!raw) {
          try {
            raw = Pasteboard.pasteString()
          } catch {}
        }
        const next = readTransfer(raw, params.ticket || '')
        if (!next || next.sent > Date.now() + 60000) {
          await prompt(
            '予定を受け取れませんでした',
            'lifestyle の「今日の予定を反映」からやり直し、ペーストを許可してください。前回の記録はそのままです。',
            '前回の表示を見る',
          )
        } else if (
          !saved ||
          next.sent >= saved.sent ||
          (await prompt('前回より古い予定です', 'ウィジェットの表示を置き換えますか？', '置き換える'))
        ) {
          const text = JSON.stringify(next)
          // 書き込みを確認してから Safari を開く。途中で失敗した場合は成功扱いしない。
          const temp = store + '.tmp'
          files.writeString(temp, text)
          if (files.readString(temp) !== text)
            throw Error('予定を保存できません。空き容量を確認してください。')
          files.move(temp, store)
          if (files.readString(store) !== text) throw Error('予定の保存を確認できませんでした。')
          saved = next
          showInSafari = !!next.ticket && (params.safari === '1' || manual)
        }
      }
    }
  }
  const snapshot = saved
    ? { ...saved, synced: true }
    : { v: 2, synced: false, theme: 'light', tasks: [], events: [], routines: [], glyphs: '' }
  const map = new Map()
  for (const encoded of [fixedGlyphs, snapshot.glyphs]) {
    if (encoded) readGlyphs(Data.fromBase64String(encoded).getBytes(), map)
  }
  const dc = new DrawContext()
  const pen = {
    start(w, h, bg) {
      dc.size = new Size(w, h)
      dc.opaque = true
      dc.respectScreenScale = true
      dc.setFillColor(new Color(bg))
      dc.fillRect(new Rect(0, 0, w, h))
    },
    fill(rects, c) {
      const path = new Path()
      path.addRects(rects.map((a) => new Rect(...a)))
      dc.setFillColor(new Color(c))
      dc.addPath(path)
      dc.fillPath()
    },
    line(points, width, c) {
      const path = new Path()
      path.move(new Point(...points[0]))
      for (const pt of points.slice(1)) path.addLine(new Point(...pt))
      dc.setLineWidth(width)
      dc.setStrokeColor(new Color(c))
      dc.addPath(path)
      dc.strokePath()
    },
    dot(x, y, r, c) {
      dc.setFillColor(new Color(c))
      dc.fillEllipse(new Rect(x - r, y - r, r * 2, r * 2))
    },
    native(value, x, y, size, c, bold, max) {
      dc.setTextColor(new Color(c))
      dc.setFont(bold ? Font.boldSystemFont(size) : Font.systemFont(size))
      dc.drawTextInRect(value, new Rect(x, y - size * 0.64, max, size * 1.35))
    },
  }
  paintAgenda(pen, snapshot, day, family, agendaFor(snapshot, day, day), map)
  widget.backgroundImage = dc.getImage()
  widget.setPadding(0, 0, 0, 0)
  widget.addSpacer()
  widget.url = home + '#show/' + (saved?.ticket || '')
  widget.refreshAfterDate = new Date(
    Math.min(Date.now() + (saved ? 30 : 5) * 60000, Date.parse(day + 'T15:00:00Z') + 5000),
  )
  Script.setWidget(widget)
  if (showInSafari) Safari.open(home + '#receive/' + saved.ticket)
  else if (!inWidget) await widget.presentMedium()
  Script.complete()
}
