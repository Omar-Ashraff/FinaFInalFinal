import { useEffect, useState } from 'react'

/** Inline-editable copy block: Copy button + Edit mode + edited badge + AI-draft revert. */
export default function EditableText({ value, onSave, original, label, rows = 5, render }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft]     = useState(value ?? '')
  const [copied, setCopied]   = useState(false)
  useEffect(() => { if (!editing) setDraft(value ?? '') }, [value, editing])

  const edited = original !== undefined && original !== null && value !== original
  const copy = () => navigator.clipboard.writeText(value || '').then(() => {
    setCopied(true); setTimeout(() => setCopied(false), 1800)
  })

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center', marginBottom: 4 }}>
        {label && <span style={{ marginRight: 'auto', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>{label}</span>}
        {edited && !editing && (
          <>
            <span style={{ fontSize: 10, background: 'var(--accent-dim)', color: 'var(--accent)', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>edited</span>
            <button className="mkBtnGhost" onClick={() => onSave(original)} title="Restore the AI's original draft">↺ AI draft</button>
          </>
        )}
        {!editing && <button className="mkBtnGhost" onClick={copy}>{copied ? '✓ Copied' : 'Copy'}</button>}
        {!editing && <button className="mkBtnGhost" onClick={() => setEditing(true)}>✎ Edit</button>}
      </div>
      {editing ? (
        <div>
          <textarea
            value={draft} rows={rows} autoFocus
            onChange={e => setDraft(e.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 13, lineHeight: 1.6, padding: 10,
                     background: 'var(--bg)', color: 'var(--text-primary)', border: '1px solid var(--accent)', borderRadius: 10, resize: 'vertical' }}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 6, justifyContent: 'flex-end' }}>
            <button className="mkBtnGhost" onClick={() => { setDraft(value ?? ''); setEditing(false) }}>Cancel</button>
            <button className="mkBtnPrimary" onClick={() => { onSave(draft); setEditing(false) }}>Save</button>
          </div>
        </div>
      ) : (render
        ? render(value)
        : <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontSize: 13, lineHeight: 1.6, fontFamily: 'inherit', color: 'var(--text-secondary)' }}>{value || '—'}</pre>
      )}
    </div>
  )
}
