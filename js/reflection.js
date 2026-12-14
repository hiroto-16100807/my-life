// 要約と類似度計算はすべて端末内。日付や固有のレコード ID は特徴量にしない。
const tokenizer =
  typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'word' }) : null
const synonyms = [
  [/アルバイト|バイト先|バイト/g, '仕事'],
  [/ともだち|友人/g, '友達'],
  [/先生|教師/g, '教員'],
  [/ミスをした|ミスした|間違えた|失敗した|しくじった|ミス/g, '失敗'],
  [/しかられ|怒られ|注意され|叱られ/g, '叱責'],
  [/既読無視|既読スルー|無視された|返事がない|返信がない|返信が来ない/g, '無視'],
  [/メッセージ|メール|ライン|line/g, '連絡'],
  [/けんか|喧嘩|言い争い|口論|もめた/g, 'ケンカ'],
  [/しんどい|つらい|辛かった|苦しい|つらかった/g, '辛い'],
  [/課題|宿題/g, '提出物'],
  [/テスト|試験/g, '試験'],
]
const normalize = (s) =>
  synonyms
    .reduce((t, [re, to]) => t.replace(re, to), s.normalize('NFKC').toLowerCase())
    .replace(
      /思い出し(た|て)?|今日|昨日|ずっと|また|なんだか|すごく|とても|しまった|私[はが]|[\s\p{P}\p{S}]/gu,
      '',
    )
function features(s) {
  const raw = normalize(s),
    v = new Map()
  const plus = (t, n) => v.set(t, (v.get(t) || 0) + n)
  if (tokenizer)
    for (const { segment: t, isWordLike } of tokenizer.segment(raw)) {
      if (
        isWordLike &&
        t.length >= 2 &&
        !/^(こと|ない|いる|した|する|から|ため|なっ|です|ます|そう|ある|れる|られ|どう|だった|なかっ|それ|ねむい)$/.test(
          t,
        )
      )
        plus(t, 1.3)
    }
  for (let i = 0; i + 1 < raw.length; i++) {
    const t = raw.slice(i, i + 2)
    if (!/^[ぁ-ん]+$/.test(t)) plus(t, 0.7)
  }
  if (!v.size && raw) plus(raw, 1)
  return v
}
function cosine(a, b) {
  let dot = 0,
    na = 0,
    nb = 0
  for (const [k, v] of a) {
    dot += v * (b.get(k) || 0)
    na += v * v
  }
  for (const v of b.values()) nb += v * v
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}
function shorten(t, n = 68) {
  const chars = Array.from(t)
  return chars.length > n ? chars.slice(0, n).join('') + '…' : t
}
// TextRank で文同士のつながりを反復評価して、中心となる一文を抽出。
export function extract(body, title = '') {
  const sentences = ((body.trim() || title).match(/[^。！？!?\n]+[。！？!?]?/gu) || [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 48)
  if (sentences.length <= 1) return shorten(sentences[0] || '')
  const vectors = sentences.map((s) => features(s.slice(0, 500)))
  const topic = features(title)
  const edges = vectors.map((v, i) => vectors.map((w, j) => (i === j ? 0 : cosine(v, w))))
  const strength = edges.map((row) => row.reduce((a, b) => a + b, 0))
  const prior = vectors.map((v, i) => 1 + cosine(v, topic) + Math.min(0.25, sentences[i].length / 100))
  let rank = prior
  for (let iter = 0; iter < 15; iter++) {
    rank = prior.map(
      (p, i) => 0.15 * p + 0.85 * edges[i].reduce((n, e, j) => n + (e * rank[j]) / (strength[j] || 1), 0),
    )
  }
  return shorten(sentences[rank.indexOf(Math.max(...rank))])
}
export async function summarize(body, title) {
  const fallback = () => extract(body, title)
  const model = globalThis.Summarizer
  if (!model || body.length < 90) return fallback()
  const options = {
    type: 'tldr',
    length: 'short',
    format: 'plain-text',
    expectedInputLanguages: ['ja'],
    outputLanguage: 'ja',
  }
  let session
  try {
    if ((await model.availability(options)) !== 'available') return fallback()
    session = await model.create(options)
    const result = await session.summarize(body.slice(0, 3000), { signal: AbortSignal.timeout(4500) })
    return /[ぁ-んァ-ヶ一-龠]/.test(result) ? shorten(result.trim()) : fallback()
  } catch {
    return fallback()
  } finally {
    session?.destroy?.()
  }
}
// 短文と長文の差を考慮し、要約・本文・タイトルを別々に比較。頻出語の重みを抑える。
export function isSimilar(entry, history) {
  if (!history.length) return false
  const docs = [entry, ...history].map((e) => {
    const body = (e.body || '').slice(0, 2000),
      title = e.title || ''
    const summary = e.summary || extract(body, title)
    return [features(title), features(summary), features(title + ' ' + body)]
  })
  const counts = new Map()
  for (const doc of docs) for (const k of doc[2].keys()) counts.set(k, (counts.get(k) || 0) + 1)
  for (const doc of docs)
    for (const v of doc)
      for (const [k, n] of v)
        v.set(k, Math.log1p(n) * (1 + Math.log((docs.length + 1) / (1 + (counts.get(k) || 0)))))
  const [a, b, c] = docs[0]
  return docs.slice(1).some(([x, y, z]) => {
    const whole = cosine(c, z),
      summary = cosine(b, y),
      title = cosine(a, x)
    return (
      whole >= 0.53 ||
      summary >= 0.65 ||
      (title >= 0.85 && (!entry.body || whole >= 0.23 || a.size >= 4)) ||
      (whole >= 0.34 && summary >= 0.35)
    )
  })
}
