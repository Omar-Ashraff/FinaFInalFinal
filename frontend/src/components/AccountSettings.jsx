import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { updateMe } from '../api'
import { useToast } from './Toast'

/**
 * Self-service account settings: change display name and/or password.
 * Renders a small trigger button (styled by the caller via `className`)
 * plus a modal. Works on the app shell and every role dashboard.
 */
export default function AccountSettings({ className, style, label = 'Account' }) {
  const { user, token, login } = useAuth()
  const toast = useToast()
  const [open, setOpen]       = useState(false)
  const [name, setName]       = useState(user?.name || '')
  const [curPw, setCurPw]     = useState('')
  const [newPw, setNewPw]     = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [saving, setSaving]   = useState(false)

  const close = () => {
    setOpen(false); setCurPw(''); setNewPw(''); setConfirmPw(''); setName(user?.name || '')
  }

  const save = async (e) => {
    e.preventDefault()
    const payload = {}
    if (name.trim() && name.trim() !== user?.name) payload.name = name.trim()
    if (newPw) {
      if (newPw.length < 8)        { toast.error('New password must be at least 8 characters'); return }
      if (newPw !== confirmPw)     { toast.error('New passwords do not match'); return }
      if (!curPw)                  { toast.error('Enter your current password'); return }
      payload.current_password = curPw
      payload.new_password = newPw
    }
    if (Object.keys(payload).length === 0) { toast.info('Nothing to update'); return }

    setSaving(true)
    try {
      const res = await updateMe(payload)
      // Refresh auth context: new token if password changed, else keep current.
      login(res.user, res.access_token || token)
      toast.success(payload.new_password ? 'Password updated' : 'Profile updated')
      close()
    } catch (err) {
      toast.error(err.message || 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  const inputStyle = {
    width: '100%', padding: '9px 11px', fontSize: 13, fontFamily: 'inherit',
    color: 'var(--text-primary)', background: 'var(--bg)',
    border: '1px solid var(--border)', borderRadius: 6, marginTop: 5, boxSizing: 'border-box',
  }
  const labelStyle = { fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', letterSpacing: '0.03em' }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className}
        style={className ? style : {
          background: 'none', border: '1px solid var(--border)', borderRadius: 6,
          color: 'var(--text-muted)', fontSize: 11, padding: '3px 10px', cursor: 'pointer',
          fontFamily: 'inherit', ...style,
        }}
        title="Account settings"
      >
        {label}
      </button>

      {open && (
        <div
          onClick={close}
          style={{
            position: 'fixed', inset: 0, zIndex: 9998, display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: 20,
            background: 'rgba(8,12,20,0.55)', backdropFilter: 'blur(3px)',
          }}
        >
          <form
            onClick={e => e.stopPropagation()}
            onSubmit={save}
            style={{
              width: '100%', maxWidth: 380, background: 'var(--bg-card)',
              border: '1px solid var(--border-strong)', borderRadius: 12,
              padding: 24, boxShadow: '0 20px 60px var(--shadow)',
              animation: 'toastIn 0.2s cubic-bezier(0.22,1,0.36,1)',
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>
              Account settings
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 18 }}>
              {user?.email} · {user?.role?.replace('_', ' ')}
            </div>

            <label style={labelStyle}>Display name
              <input style={inputStyle} value={name} onChange={e => setName(e.target.value)} />
            </label>

            <div style={{ height: 1, background: 'var(--border)', margin: '18px 0' }} />
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: 10 }}>
              Change password
            </div>

            <label style={labelStyle}>Current password
              <input type="password" style={inputStyle} value={curPw} onChange={e => setCurPw(e.target.value)} autoComplete="current-password" />
            </label>
            <div style={{ height: 12 }} />
            <label style={labelStyle}>New password
              <input type="password" style={inputStyle} value={newPw} onChange={e => setNewPw(e.target.value)} autoComplete="new-password" />
            </label>
            <div style={{ height: 12 }} />
            <label style={labelStyle}>Confirm new password
              <input type="password" style={inputStyle} value={confirmPw} onChange={e => setConfirmPw(e.target.value)} autoComplete="new-password" />
            </label>

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 22 }}>
              <button type="button" onClick={close} style={{
                background: 'none', border: '1px solid var(--border)', borderRadius: 8,
                color: 'var(--text-muted)', fontSize: 13, padding: '8px 16px', cursor: 'pointer', fontFamily: 'inherit',
              }}>Cancel</button>
              <button type="submit" disabled={saving} style={{
                background: 'var(--accent)', border: 'none', borderRadius: 8, color: '#fff',
                fontSize: 13, fontWeight: 700, padding: '8px 18px', cursor: 'pointer', fontFamily: 'inherit',
                opacity: saving ? 0.6 : 1,
              }}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
