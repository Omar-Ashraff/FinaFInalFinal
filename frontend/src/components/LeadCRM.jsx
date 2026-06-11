import { useState, useEffect, useCallback } from 'react'
import { getLeads, createLead, updateLead, deleteLead } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useToast, ConfirmButton } from './Toast'

const STAGES = [
  { key: 'awareness',  label: 'Awareness',  color: '#3B82F6' },
  { key: 'contacted',  label: 'Contacted',  color: '#8B5CF6' },
  { key: 'qualified',  label: 'Qualified',  color: '#F59E0B' },
  { key: 'site_visit', label: 'Site Visit', color: '#0E8B8B' },
  { key: 'reserved',   label: 'Reserved',   color: '#10B981' },
  { key: 'sold',       label: 'Sold',       color: '#059669' },
  { key: 'lost',       label: 'Lost',       color: '#6B7280' },
]

const PRIORITY_COLORS = {
  high:   '#e53e3e',
  medium: '#F59E0B',
  low:    '#6B7280',
}

const SOURCE_OPTIONS = ['facebook', 'instagram', 'whatsapp', 'referral', 'walk-in', 'portal', 'other']
const PRIORITY_OPTIONS = ['low', 'medium', 'high']

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  source: '',
  stage: 'awareness',
  priority: 'medium',
  persona_name: '',
  budget_egp: '',
  notes: '',
}

const smallBtn = {
  background: 'var(--bg-mid)',
  border: '1px solid var(--border)',
  borderRadius: 3,
  padding: '3px 7px',
  fontSize: 11,
  cursor: 'pointer',
  color: 'var(--text-muted)',
  fontFamily: 'inherit',
}

const inputStyle = {
  width: '100%',
  background: 'var(--bg)',
  border: '1px solid var(--border)',
  borderRadius: 3,
  padding: '8px 10px',
  fontSize: 13,
  color: 'var(--text-primary)',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
}

const labelStyle = {
  display: 'block',
  fontSize: 11,
  color: 'var(--text-muted)',
  marginBottom: 4,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
}

export default function LeadCRM() {
  const { user } = useAuth()
  const toast = useToast()
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const loadLeads = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await getLeads()
      setLeads(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadLeads()
  }, [loadLeads])

  const openAdd = () => {
    setFormData(EMPTY_FORM)
    setEditingId(null)
    setFormError('')
    setShowForm(true)
  }

  const startEdit = (lead) => {
    setFormData({
      name: lead.name || '',
      email: lead.email || '',
      phone: lead.phone || '',
      source: lead.source || '',
      stage: lead.stage || 'awareness',
      priority: lead.priority || 'medium',
      persona_name: lead.persona_name || '',
      budget_egp: lead.budget_egp != null ? String(lead.budget_egp) : '',
      notes: lead.notes || '',
    })
    setEditingId(lead.id)
    setFormError('')
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingId(null)
    setFormData(EMPTY_FORM)
    setFormError('')
  }

  const handleFormChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const handleSave = async () => {
    if (!formData.name.trim()) {
      setFormError('Name is required.')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      const payload = {
        ...formData,
        budget_egp: formData.budget_egp !== '' ? Number(formData.budget_egp) : null,
      }
      if (editingId) {
        await updateLead(editingId, payload)
      } else {
        await createLead(payload)
      }
      await loadLeads()
      closeForm()
    } catch (e) {
      setFormError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteLead(id)
      setLeads((prev) => prev.filter((l) => l.id !== id))
      toast.success('Lead deleted')
    } catch (e) {
      toast.error('Delete failed: ' + e.message)
    }
  }

  const moveStage = async (lead, direction) => {
    const idx = STAGES.findIndex((s) => s.key === lead.stage)
    const newIdx = idx + direction
    if (newIdx < 0 || newIdx >= STAGES.length) return
    const newStage = STAGES[newIdx].key
    try {
      await updateLead(lead.id, { stage: newStage })
      setLeads((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, stage: newStage } : l))
      )
    } catch (e) {
      toast.error('Update failed: ' + e.message)
    }
  }

  const leadsByStage = (stageKey) => leads.filter((l) => l.stage === stageKey)

  if (loading) {
    return (
      <div style={{ padding: 40, color: 'var(--text-muted)', fontSize: 13 }}>
        Loading leads...
      </div>
    )
  }

  if (error) {
    return (
      <div style={{ padding: 40 }}>
        <div style={{ color: '#e53e3e', fontSize: 13, marginBottom: 12 }}>
          Error: {error}
        </div>
        <button
          onClick={loadLeads}
          style={{
            background: 'var(--accent)',
            color: '#fff',
            border: 'none',
            borderRadius: 3,
            padding: '8px 16px',
            fontSize: 12,
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 24,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <div
            style={{
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 22,
              color: 'var(--accent)',
              letterSpacing: '0.1em',
            }}
          >
            LEAD PIPELINE
          </div>
          <span
            style={{
              fontSize: 11,
              color: 'var(--text-muted)',
              background: 'var(--bg-mid)',
              padding: '2px 8px',
              borderRadius: 10,
            }}
          >
            {leads.length} leads
          </span>
        </div>
        <button
          onClick={openAdd}
          style={{
            background: 'var(--accent)',
            color: '#fff',
            border: 'none',
            borderRadius: 3,
            padding: '8px 16px',
            fontSize: 12,
            cursor: 'pointer',
            fontFamily: 'inherit',
            letterSpacing: '0.05em',
          }}
        >
          + Add Lead
        </button>
      </div>

      {leads.length === 0 && !loading && (
        <div
          style={{
            textAlign: 'center',
            padding: '60px 20px',
            color: 'var(--text-muted)',
            fontSize: 13,
          }}
        >
          No leads yet. Add your first lead to get started.
        </div>
      )}

      {/* Kanban board */}
      <div
        style={{
          display: 'flex',
          gap: 14,
          overflowX: 'auto',
          paddingBottom: 16,
        }}
      >
        {STAGES.map((stage) => {
          const stageLeads = leadsByStage(stage.key)
          return (
            <div
              key={stage.key}
              style={{
                minWidth: 220,
                width: 220,
                flexShrink: 0,
              }}
            >
              {/* Column header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                  padding: '6px 4px',
                  borderBottom: `2px solid ${stage.color}`,
                }}
              >
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: stage.color,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                  }}
                >
                  {stage.label}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    background: stage.color + '22',
                    color: stage.color,
                    padding: '1px 7px',
                    borderRadius: 10,
                    fontWeight: 700,
                  }}
                >
                  {stageLeads.length}
                </span>
              </div>

              {/* Lead cards */}
              <div style={{ minHeight: 60 }}>
                {stageLeads.map((lead) => {
                  const priorityColor =
                    PRIORITY_COLORS[lead.priority] || PRIORITY_COLORS.medium
                  const stageIdx = STAGES.findIndex((s) => s.key === lead.stage)
                  return (
                    <div
                      key={lead.id}
                      style={{
                        background: 'var(--bg)',
                        border: '1px solid var(--border)',
                        borderLeft: `3px solid ${priorityColor}`,
                        borderRadius: 3,
                        padding: '10px 12px',
                        marginBottom: 6,
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 13,
                          color: 'var(--text-primary)',
                          marginBottom: 3,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {lead.name}
                      </div>
                      {lead.persona_name && (
                        <div
                          style={{
                            fontSize: 10,
                            color: 'var(--accent)',
                            fontWeight: 600,
                            marginBottom: 3,
                          }}
                        >
                          {lead.persona_name}
                        </div>
                      )}
                      <div
                        style={{
                          display: 'flex',
                          gap: 6,
                          flexWrap: 'wrap',
                          alignItems: 'center',
                        }}
                      >
                        {lead.source && (
                          <span
                            style={{
                              fontSize: 9,
                              background: 'var(--bg-mid)',
                              color: 'var(--text-muted)',
                              padding: '2px 6px',
                              borderRadius: 10,
                            }}
                          >
                            {lead.source}
                          </span>
                        )}
                        {lead.budget_egp && (
                          <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>
                            {(lead.budget_egp / 1_000_000).toFixed(1)}M
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: 9,
                            color: priorityColor,
                            fontWeight: 700,
                            marginLeft: 'auto',
                          }}
                        >
                          {(lead.priority || 'medium').toUpperCase()}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
                        <button
                          onClick={() => moveStage(lead, -1)}
                          disabled={stageIdx === 0}
                          style={{
                            ...smallBtn,
                            opacity: stageIdx === 0 ? 0.3 : 1,
                          }}
                        >
                          ←
                        </button>
                        <button
                          onClick={() => moveStage(lead, +1)}
                          disabled={stageIdx === STAGES.length - 1}
                          style={{
                            ...smallBtn,
                            opacity: stageIdx === STAGES.length - 1 ? 0.3 : 1,
                          }}
                        >
                          →
                        </button>
                        <button
                          onClick={() => startEdit(lead)}
                          style={{ ...smallBtn, marginLeft: 'auto' }}
                        >
                          ✎
                        </button>
                        <ConfirmButton
                          onConfirm={() => handleDelete(lead.id)}
                          confirmLabel="Delete?"
                          title="Delete lead"
                          style={{ ...smallBtn, color: '#e53e3e' }}
                        >
                          ✕
                        </ConfirmButton>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Modal Form */}
      {showForm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeForm()
          }}
        >
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 6,
              padding: '28px 28px 24px',
              width: '100%',
              maxWidth: 480,
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                fontFamily: "'Bebas Neue', sans-serif",
                fontSize: 18,
                color: 'var(--accent)',
                letterSpacing: '0.1em',
                marginBottom: 20,
              }}
            >
              {editingId ? 'EDIT LEAD' : 'ADD LEAD'}
            </div>

            {formError && (
              <div
                style={{
                  background: 'rgba(229,62,62,0.08)',
                  border: '1px solid rgba(229,62,62,0.3)',
                  borderRadius: 3,
                  padding: '8px 12px',
                  fontSize: 12,
                  color: '#e53e3e',
                  marginBottom: 16,
                }}
              >
                {formError}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              {/* Name */}
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelStyle}>
                  Name <span style={{ color: '#e53e3e' }}>*</span>
                </label>
                <input
                  style={inputStyle}
                  value={formData.name}
                  onChange={(e) => handleFormChange('name', e.target.value)}
                  placeholder="Lead name"
                />
              </div>

              {/* Email */}
              <div>
                <label style={labelStyle}>Email</label>
                <input
                  style={inputStyle}
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleFormChange('email', e.target.value)}
                  placeholder="email@example.com"
                />
              </div>

              {/* Phone */}
              <div>
                <label style={labelStyle}>Phone</label>
                <input
                  style={inputStyle}
                  value={formData.phone}
                  onChange={(e) => handleFormChange('phone', e.target.value)}
                  placeholder="+20..."
                />
              </div>

              {/* Source */}
              <div>
                <label style={labelStyle}>Source</label>
                <select
                  style={inputStyle}
                  value={formData.source}
                  onChange={(e) => handleFormChange('source', e.target.value)}
                >
                  <option value="">Select source</option>
                  {SOURCE_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Stage */}
              <div>
                <label style={labelStyle}>Stage</label>
                <select
                  style={inputStyle}
                  value={formData.stage}
                  onChange={(e) => handleFormChange('stage', e.target.value)}
                >
                  {STAGES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Priority */}
              <div>
                <label style={labelStyle}>Priority</label>
                <select
                  style={inputStyle}
                  value={formData.priority}
                  onChange={(e) => handleFormChange('priority', e.target.value)}
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p.charAt(0).toUpperCase() + p.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Persona */}
              <div>
                <label style={labelStyle}>Persona Name</label>
                <input
                  style={inputStyle}
                  value={formData.persona_name}
                  onChange={(e) => handleFormChange('persona_name', e.target.value)}
                  placeholder="e.g. Young Professional"
                />
              </div>

              {/* Budget */}
              <div>
                <label style={labelStyle}>Budget (EGP)</label>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  value={formData.budget_egp}
                  onChange={(e) => handleFormChange('budget_egp', e.target.value)}
                  placeholder="e.g. 2500000"
                />
              </div>

              {/* Notes */}
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Notes</label>
                <textarea
                  style={{ ...inputStyle, minHeight: 72, resize: 'vertical' }}
                  value={formData.notes}
                  onChange={(e) => handleFormChange('notes', e.target.value)}
                  placeholder="Additional notes..."
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 20, justifyContent: 'flex-end' }}>
              <button
                onClick={closeForm}
                disabled={saving}
                style={{
                  background: 'var(--bg-mid)',
                  border: '1px solid var(--border)',
                  borderRadius: 3,
                  padding: '9px 18px',
                  fontSize: 12,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  color: 'var(--text-secondary)',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                style={{
                  background: 'var(--accent)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 3,
                  padding: '9px 22px',
                  fontSize: 12,
                  cursor: saving ? 'not-allowed' : 'pointer',
                  fontFamily: 'inherit',
                  opacity: saving ? 0.7 : 1,
                  letterSpacing: '0.04em',
                }}
              >
                {saving ? 'Saving...' : 'Save Lead'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
