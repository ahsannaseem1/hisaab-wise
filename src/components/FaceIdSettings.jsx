import { Loader2, ScanFace, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { biometricAvailable, biometricLabel, passkeyErrorMessage } from '../lib/biometric'
import { registerFaceId } from '../lib/faceId'
import { readPref, writePref } from '../lib/storage'
import { supabase } from '../lib/supabase'
import Tick from './Tick'

const when = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')


/** See, add and remove the devices that can sign in with Face ID / Touch ID. */
export default function FaceIdSettings() {
  const label = biometricLabel()
  const [supported, setSupported] = useState(null)
  const [keys, setKeys] = useState(null)
  const [unavailable, setUnavailable] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmId, setConfirmId] = useState(null)

  const apply = useCallback(
    ({ data, error }) => {
      if (error) {
        setUnavailable(passkeyErrorMessage(error, label) || `${label} isn't available right now.`)
        setKeys([])
      } else setKeys(data || [])
    },
    [label],
  )
  const load = useCallback(() => supabase.auth.passkey.list().then(apply), [apply])

  useEffect(() => {
    biometricAvailable().then(setSupported)
    supabase.auth.passkey.list().then(apply)
  }, [apply])

  const add = async () => {
    setBusy(true)
    if (await registerFaceId()) await load()
    setBusy(false)
  }

  const remove = async (id) => {
    if (confirmId !== id) return setConfirmId(id)
    setBusy(true)
    const { error } = await supabase.auth.passkey.delete({ passkeyId: id })
    setBusy(false)
    setConfirmId(null)
    if (error) return toast.error('Could not remove it', { description: passkeyErrorMessage(error, label) || error.message })
    const rest = keys.filter((k) => k.id !== id)
    setKeys(rest)
    if (!rest.length) writePref('pl:hasPasskey', false)
    toast.success('Removed')
  }

  return (
    <div className="faceid">
      <div className="settings-row static">
        <ScanFace size={20} />
        <span className="grow">
          <strong>Sign in with {label}</strong>
          <small className="muted">
            {supported === false
              ? `This device can't use ${label}. Use it on your iPhone or Mac.`
              : `Use the same ${label} that unlocks your device, instead of typing your password.`}
          </small>
        </span>
      </div>

      {keys === null ? (
        <div className="faceid-loading">
          <Loader2 className="spin" size={18} />
        </div>
      ) : (
        <>
          {keys.length > 0 && (
            <ul className="faceid-list">
              {keys.map((k) => (
                <li key={k.id}>
                  <span className="grow">
                    <strong>{k.friendly_name || 'Passkey'}</strong>
                    <small className="muted">
                      Added {when(k.created_at)}
                      {k.last_used_at ? ` · last used ${when(k.last_used_at)}` : ''}
                    </small>
                  </span>
                  <button className={`btn btn-danger small ${confirmId === k.id ? 'confirm' : ''}`} onClick={() => remove(k.id)} disabled={busy}>
                    <Trash2 size={15} /> {confirmId === k.id ? 'Confirm' : 'Remove'}
                    <Tick />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {unavailable ? (
            <p className="hint faceid-note">{unavailable}</p>
          ) : (
            supported && (
              <button className="btn btn-primary faceid-add" onClick={add} disabled={busy}>
                {busy ? <Loader2 className="spin" size={18} /> : <ScanFace size={18} />}
                {keys.length && readPref('pl:hasPasskey', false) ? `Add another ${label}` : `Turn on ${label} for this device`}
                <Tick />
              </button>
            )
          )}
        </>
      )}
    </div>
  )
}
