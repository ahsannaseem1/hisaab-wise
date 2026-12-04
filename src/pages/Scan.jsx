import { AnimatePresence, motion } from 'framer-motion'
import { Check, CameraOff, ImagePlus, Loader2, X, Zap, ZapOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Tick from '../components/Tick'
import { guessCategoryName } from '../lib/categorize'
import { money } from '../lib/format'
import { forOcr, uprightCanvas } from '../lib/image'
import { onlineOn, readReceiptOnline } from '../lib/onlineAI'
import { parseReceipt, readImage } from '../lib/receipt'
import { sounds } from '../lib/sound'
import Orb from '../ui/Orb'
import { RoundBtn } from '../ui/kit'

const MODES = [
  ['receipt', 'Receipt'],
  ['bill', 'Bill'],
  ['card', 'Card'],
]

export default function Scan() {
  const navigate = useNavigate()
  const video = useRef(null)
  const stream = useRef(null)
  const fileRef = useRef(null)
  const [mode, setMode] = useState('receipt')
  const [camError, setCamError] = useState('')
  const [torch, setTorch] = useState(false)
  const [torchOk, setTorchOk] = useState(false)
  const [busy, setBusy] = useState(null) // { stage, pct }
  const [result, setResult] = useState(null)
  const [photo, setPhoto] = useState(null)

  // Rear camera, through the browser. Stopped when leaving the screen.
  useEffect(() => {
    let cancelled = false
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return setCamError("This browser can't use the camera here. Choose a photo instead.")
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream.current = s
        if (video.current) {
          video.current.srcObject = s
          await video.current.play().catch(() => {})
        }
        const caps = s.getVideoTracks()[0]?.getCapabilities?.()
        setTorchOk(!!caps?.torch)
      } catch (e) {
        setCamError(e?.name === 'NotAllowedError' ? 'Camera access is off. Allow it in Settings → Safari → Camera (or your browser settings), or choose a photo instead.' : 'No camera found. Choose a photo of the receipt instead.')
      }
    }
    start()
    return () => {
      cancelled = true
      stream.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const flipTorch = async () => {
    const track = stream.current?.getVideoTracks()[0]
    if (!track) return
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch }] })
      setTorch(!torch)
    } catch {
      setTorchOk(false)
    }
  }

  const online = onlineOn()
  const run = async (image) => {
    setResult(null)
    setBusy({ stage: 'Getting ready', pct: 0 })
    try {
      // upright (iPhone rotation tag) and phone-sized: much faster, and no running out of memory
      const canvas = await uprightCanvas(image, 1800)
      let r = null
      if (onlineOn()) {
        // Signed in + online: Hisaab AI (Gemini) reads the photo – far better with real receipts
        setBusy({ stage: 'Hisaab AI is reading', pct: null })
        try {
          const o = await readReceiptOnline(canvas)
          if (o?.readable && (o.total || o.merchant)) {
            r = {
              amount: o.total,
              merchant: o.merchant,
              date: o.date,
              method: mode === 'card' ? o.method || 'Debit card' : o.method,
              categoryHint: mode === 'bill' ? 'Bills' : o.category || guessCategoryName(o.merchant || ''),
              via: 'online',
            }
          }
        } catch {
          /* no internet / quota / not set up yet → read it on the phone instead */
        }
      }
      if (!r) {
        const text = await readImage(forOcr(canvas), (p) => setBusy(p))
        r = { ...parseReceipt(text, mode), via: 'device' }
      }
      setResult(r)
      sounds.success()
    } catch {
      setResult({ error: true })
    } finally {
      setBusy(null)
    }
  }

  const shoot = () => {
    const v = video.current
    if (!v || !v.videoWidth) return fileRef.current?.click()
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d').drawImage(v, 0, 0)
    setPhoto(c.toDataURL('image/jpeg', 0.85))
    run(c)
  }
  const pickFile = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const url = URL.createObjectURL(f)
    setPhoto(url)
    run(f)
  }
  const confirm = () => {
    if (!result || result.error) return
    navigate('/add', {
      replace: true,
      state: {
        prefill: {
          type: 'expenses',
          amount: result.amount || '',
          title: mode === 'bill' ? `${result.merchant || ''} bill`.trim() : result.merchant || '',
          note: result.merchant || '',
          date: result.date || undefined,
          method: result.method || undefined,
          categoryHint: result.categoryHint || '',
        },
      },
    })
  }
  const found = result && !result.error && (result.amount || result.merchant)

  return (
    <div className="scan-screen">
      <video ref={video} className="scan-video" playsInline muted autoPlay aria-hidden="true" />
      {photo && <img src={photo} alt="" className="scan-photo" />}
      <header className="scan-top">
        <RoundBtn icon={X} label="Close" onClick={() => navigate(-1)} className="glass dark" />
        <h1>Scan Receipt</h1>
        {torchOk ? <RoundBtn icon={torch ? ZapOff : Zap} label={torch ? 'Flash off' : 'Flash on'} onClick={flipTorch} className="glass dark" /> : <span style={{ width: 48 }} />}
      </header>

      <div className="scan-frame" aria-hidden="true">
        <span className="corner tl" />
        <span className="corner tr" />
        <span className="corner bl" />
        <span className="corner br" />
        {!camError && !result && <span className="scan-line" />}
      </div>

      {camError && !photo && (
        <div className="scan-error" role="alert">
          <CameraOff size={28} />
          <p>{camError}</p>
        </div>
      )}

      <div className="scan-bottom">
        <AnimatePresence mode="wait">
          {busy ? (
            <motion.div key="busy" className="scan-pill" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <Loader2 className="spin" size={16} /> {busy.stage}…{busy.pct === null ? '' : ` ${Math.round((busy.pct || 0) * 100)}%`}
            </motion.div>
          ) : found ? (
            <motion.div key="found" className="scan-pill" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <Orb size={24} /> {[result.merchant, result.amount ? money(result.amount) : null].filter(Boolean).join(' · ')} detected
            </motion.div>
          ) : result ? (
            <motion.div key="none" className="scan-pill warn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              Couldn’t read it clearly. Try again with more light, or fill it in yourself.
            </motion.div>
          ) : (
            <motion.div key="hint" className="scan-pill subtle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              Fit the whole {mode} inside the frame
            </motion.div>
          )}
        </AnimatePresence>

        <div className="scan-modes" role="tablist" aria-label="What are you scanning?">
          {MODES.map(([v, l]) => (
            <button key={v} type="button" role="tab" aria-selected={mode === v} className={mode === v ? 'on' : ''} onClick={() => setMode(v)}>
              {l}
              <Tick />
            </button>
          ))}
        </div>

        <div className="scan-controls">
          <button type="button" className="scan-side" aria-label="Choose a photo" onClick={() => fileRef.current?.click()}>
            <ImagePlus size={22} />
            <Tick />
          </button>
          <button
            type="button"
            className="shutter"
            aria-label={photo ? 'Scan again' : 'Take photo'}
            disabled={!!busy}
            onClick={() => {
              if (photo) {
                setPhoto(null)
                setResult(null)
                return
              }
              shoot()
            }}
          >
            <span />
            <Tick />
          </button>
          <button type="button" className={`scan-side confirm ${found || (result && !result.error) ? 'ready' : ''}`} aria-label="Use these details" disabled={!result || !!busy} onClick={result?.error || !found ? () => navigate('/add', { replace: true }) : confirm}>
            <Check size={22} />
            <Tick />
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickFile} />
        <p className="scan-privacy">
          {result?.via === 'online'
            ? 'Read by Hisaab AI online (Google Gemini) · photos are not saved'
            : result?.via === 'device' && online
              ? 'Read on your phone (online reader unavailable) · photos are not saved'
              : online
                ? 'Read by Hisaab AI online (Google Gemini) · photos are not saved'
                : 'Read privately on your phone · photos are not saved'}
        </p>
      </div>
    </div>
  )
}
