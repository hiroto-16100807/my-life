// Safari 側で表示に使う一件だけを保存する。アプリのデータ・バックアップとは独立。
import { readTransfer } from '../widget/transfer-data.js'
export function displayCache(next) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('my-life-widget-display', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('copies')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('copies', next === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('copies')
      const read = store.get('latest')
      let result, failure
      read.onsuccess = () => {
        result = readTransfer(read.result)
        if (next === undefined) return
        if (next === null) {
          store.delete('latest')
          result = null
          return
        }
        if (result && next.sent < result.sent) {
          failure = Error('新しい予定がすでに届いています。古い内容には戻しませんでした。')
          tx.abort()
          return
        }
        store.put(JSON.stringify(next), 'latest')
        result = next
      }
      tx.onabort = () => {
        db.close()
        reject(failure || tx.error)
      }
      tx.oncomplete = () => {
        db.close()
        resolve(result)
      }
    }
  })
}
