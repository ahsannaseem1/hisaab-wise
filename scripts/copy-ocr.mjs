// Copies the on-device text reader (tesseract.js) into public/ocr so the app serves it itself –
// receipts are read on the phone, nothing is sent to an outside server. Runs before dev/build.
import fs from 'node:fs'
import path from 'node:path'
const out = path.resolve('public/ocr')
fs.mkdirSync(out, { recursive: true })
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
]
for (const [from, to] of files) {
  const dest = path.join(out, to)
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== fs.statSync(from).size) fs.copyFileSync(from, dest)
}
console.log('OCR files ready in public/ocr')
