/* Sending the file.

   The button needs one function: upload(file, onProgress, signal). It reports progress from 0 to 1
   through onProgress and resolves when the upload has finished (or rejects if it failed).

   `simulateUpload` is a stand-in that moves the way a real upload does. `uploadTo` sends the file
   to your own server for real. See the README for how to switch. */

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const id = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(id)
      reject(new DOMException('Upload cancelled', 'AbortError'))
    })
  })

const PACE = 0.42 // how long each push takes: lower is faster
const PAUSES = 0.72 // how long each stall lasts

/** A pretend upload of about 2 seconds that starts, stalls a few times and rushes the end. */
export async function simulateUpload(file, onProgress, signal) {
  const jitter = (n, pace) => n * pace * (0.85 + Math.random() * 0.3)
  // [progress to reach, time to get there, pause after it]
  const legs = [
    [0.14, 420, 260],
    [0.28, 420, 220],
    [0.4, 360, 120],
    [0.55, 420, 380],
    [0.7, 360, 260],
    [1, 620, 0],
  ]
  let at = 0
  for (const [to, ms, pause] of legs) {
    const from = at
    const length = jitter(ms, PACE)
    const start = performance.now()
    for (;;) {
      if (signal?.aborted) throw new DOMException('Upload cancelled', 'AbortError')
      const t = Math.min((performance.now() - start) / length, 1)
      at = from + (to - from) * (1 - Math.pow(1 - t, 2))
      onProgress(at)
      if (t >= 1) break
      await wait(30, signal)
    }
    if (pause) await wait(jitter(pause, PAUSES), signal)
  }
  onProgress(1)
}

/**
 * Sends the file to `url` as multipart form data, in a field called `file`.
 * Use it as: <UploadButton upload={(file, onProgress, signal) => uploadTo('/api/upload', file, onProgress, signal)} />
 */
export function uploadTo(url, file, onProgress, signal, { field = 'file', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const body = new FormData()
    body.append(field, file, file.name)
    xhr.open('POST', url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => (xhr.status < 300 ? resolve(xhr.response) : reject(new Error(`Upload failed (${xhr.status})`)))
    xhr.onerror = () => reject(new Error('Upload failed (network)'))
    signal?.addEventListener('abort', () => {
      xhr.abort()
      reject(new DOMException('Upload cancelled', 'AbortError'))
    })
    xhr.send(body)
  })
}
