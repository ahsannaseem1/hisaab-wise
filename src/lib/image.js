// Photos from the camera / gallery, made ready for reading:
// • turned the right way up (iPhones store portrait photos sideways + a rotation tag)
// • shrunk (a 12-megapixel photo is slow and can run a phone out of memory)
// • for the on-device reader: grey, with stronger contrast

/** File / Blob / canvas → an upright canvas no bigger than maxSide on its longest edge. */
export async function uprightCanvas(source, maxSide = 1800) {
  let bmp
  if (source instanceof HTMLCanvasElement) bmp = source
  else {
    try {
      bmp = await createImageBitmap(source, { imageOrientation: 'from-image' })
    } catch {
      // older Safari: an <img> also applies the rotation tag
      const url = URL.createObjectURL(source)
      try {
        const img = new Image()
        img.src = url
        await img.decode()
        bmp = img
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    }
  }
  const w = bmp.width || bmp.naturalWidth
  const h = bmp.height || bmp.naturalHeight
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * scale)
  c.height = Math.round(h * scale)
  const x = c.getContext('2d')
  x.imageSmoothingQuality = 'high'
  x.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close?.()
  return c
}

/** A grey, high-contrast copy for the on-device text reader (faster and more accurate). */
export function forOcr(canvas, maxSide = 1600) {
  const scale = Math.min(1, maxSide / Math.max(canvas.width, canvas.height))
  const c = document.createElement('canvas')
  c.width = Math.round(canvas.width * scale)
  c.height = Math.round(canvas.height * scale)
  const x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(canvas, 0, 0, c.width, c.height)
  const img = x.getImageData(0, 0, c.width, c.height)
  const d = img.data
  // stretch the contrast between the darkest and lightest 2% of pixels
  const hist = new Uint32Array(256)
  const grey = new Uint8ClampedArray(d.length / 4)
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000
    grey[j] = g
    hist[grey[j]]++
  }
  const cut = grey.length * 0.02
  let lo = 0
  let hi = 255
  let acc = hist[0]
  while (lo < 254 && acc < cut) acc += hist[++lo]
  acc = hist[255]
  while (hi > 1 && acc < cut) acc += hist[--hi]
  const span = Math.max(1, hi - lo)
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = Math.max(0, Math.min(255, ((grey[j] - lo) * 255) / span))
    d[i] = d[i + 1] = d[i + 2] = v
  }
  x.putImageData(img, 0, 0)
  return c
}

/** canvas → base64 JPEG (for the online reader). */
export function jpegBase64(canvas, quality = 0.82) {
  return canvas.toDataURL('image/jpeg', quality).split(',')[1]
}
