import { createContext, useCallback, useContext, useRef, useState } from 'react'

const ToastContext = createContext(null)

const VARIANT = {
  error:   { dot: '#e53e3e', label: 'Error' },
  success: { dot: '#059669', label: 'Done' },
  info:    { dot: 'var(--accent)', label: 'Info' },
}

let nextId = 1

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef({})

  const dismiss = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id))
    clearTimeout(timers.current[id])
    delete timers.current[id]
  }, [])

  const push = useCallback((variant, message) => {
    const id = nextId++
    setToasts(prev => [...prev.slice(-3), { id, variant, message }])
    timers.current[id] = setTimeout(() => dismiss(id), 4500)
  }, [dismiss])

  const api = {
    error:   (msg) => push('error', msg),
    success: (msg) => push('success', msg),
    info:    (msg) => push('info', msg),
  }

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div style={{
        position: 'fixed', top: 16, right: 16, zIndex: 9999,
        display: 'flex', flexDirection: 'column', gap: 8,
        maxWidth: 360, pointerEvents: 'none',
      }}>
        {toasts.map(t => {
          const v = VARIANT[t.variant] || VARIANT.info
          return (
            <div
              key={t.id}
              onClick={() => dismiss(t.id)}
              role={t.variant === 'error' ? 'alert' : 'status'}
              style={{
                pointerEvents: 'auto', cursor: 'pointer',
                display: 'flex', alignItems: 'flex-start', gap: 10,
                background: 'var(--bg-card)', color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)', borderRadius: 4,
                padding: '10px 14px', fontSize: 13, lineHeight: 1.45,
                boxShadow: '0 4px 16px var(--shadow)',
                animation: 'toastIn 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <span style={{
                width: 8, height: 8, borderRadius: '50%', background: v.dot,
                flexShrink: 0, marginTop: 5,
              }} />
              <div>
                <div style={{
                  fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                  letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 2,
                }}>{v.label}</div>
                {t.message}
              </div>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  // Fallback keeps components usable in isolation (tests, storybook-style previews)
  return ctx || { error: () => {}, success: () => {}, info: () => {} }
}

/**
 * Two-click destructive action: first click arms the button for 3s
 * ("Confirm?"), second click fires onConfirm. Replaces window.confirm.
 * Pass className/style to match the host surface's button vocabulary.
 */
export function ConfirmButton({ onConfirm, children, confirmLabel = 'Confirm?', className, style, title }) {
  const [armed, setArmed] = useState(false)
  const timer = useRef(null)

  const handleClick = () => {
    if (armed) {
      clearTimeout(timer.current)
      setArmed(false)
      onConfirm()
    } else {
      setArmed(true)
      timer.current = setTimeout(() => setArmed(false), 3000)
    }
  }

  return (
    <button
      className={className}
      style={{ ...style, ...(armed ? { fontWeight: 700 } : {}) }}
      onClick={handleClick}
      title={armed ? 'Click again to confirm' : title}
    >
      {armed ? confirmLabel : children}
    </button>
  )
}
