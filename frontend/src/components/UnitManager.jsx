import { useState, useEffect, useCallback } from 'react'
import {
  getUnits,
  createUnit,
  updateUnit,
  deleteUnit,
  bulkCreateUnits,
  getPipelineHistory,
  getPipelineResult,
} from '../api'
import { useAuth } from '../auth/AuthContext'
import { useToast, ConfirmButton } from './Toast'

const STATUS_CYCLE = ['available', 'reserved', 'sold']

const STATUS_STYLE = {
  available: {
    background: 'rgba(16,185,129,0.10)',
    color: '#059669',
    label: 'Available',
  },
  reserved: {
    background: 'rgba(245,158,11,0.10)',
    color: '#D97706',
    label: 'Reserved',
  },
  sold: {
    background: 'rgba(107,114,128,0.10)',
    color: '#4B5563',
    label: 'Sold',
  },
}

const PRIORITY_STYLE = {
  HIGH:   { color: '#e53e3e' },
  MEDIUM: { color: '#F59E0B' },
  LOW:    { color: '#6B7280' },
}

const UNIT_TYPES = ['apartment', 'villa', 'chalet', 'studio', 'duplex', 'townhouse']
const PRIORITY_OPTIONS = ['HIGH', 'MEDIUM', 'LOW']

const EMPTY_FORM = {
  name: '',
  ref: '',
  unit_type: 'apartment',
  area_sqm: '',
  price_egp: '',
  location: '',
  cluster: '',
  status: 'available',
  priority: 'MEDIUM',
  notes: '',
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

const thStyle = {
  padding: '8px 12px',
  textAlign: 'left',
  fontSize: 10,
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  fontWeight: 700,
  borderBottom: '1px solid var(--border)',
  whiteSpace: 'nowrap',
  background: 'var(--bg-card)',
  position: 'sticky',
  top: 0,
  zIndex: 1,
}

const tdStyle = {
  padding: '9px 12px',
  fontSize: 12,
  color: 'var(--text-primary)',
  borderBottom: '1px solid var(--border)',
  verticalAlign: 'middle',
}

export default function UnitManager() {
  const { user } = useAuth()
  const toast = useToast()
  const canEdit = user?.role !== 'company_user'

  const [units, setUnits] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filters, setFilters] = useState({ status: '', cluster: '', search: '' })
  const [showForm, setShowForm] = useState(false)
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [showImport, setShowImport] = useState(false)
  const [runHistory, setRunHistory] = useState([])
  const [importJobId, setImportJobId] = useState('')
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')

  const loadUnits = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await getUnits()
      setUnits(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadHistory = useCallback(async () => {
    try {
      const data = await getPipelineHistory()
      const list = Array.isArray(data) ? data : data?.runs || []
      setRunHistory(list)
    } catch {
      // non-critical
    }
  }, [])

  useEffect(() => {
    loadUnits()
    loadHistory()
  }, [loadUnits, loadHistory])

  const uniqueClusters = [...new Set(units.map((u) => u.cluster).filter(Boolean))]

  const filteredUnits = units.filter((u) => {
    if (filters.status && u.status !== filters.status) return false
    if (filters.cluster && u.cluster !== filters.cluster) return false
    if (filters.search) {
      const q = filters.search.toLowerCase()
      if (
        !u.name?.toLowerCase().includes(q) &&
        !u.ref?.toLowerCase().includes(q)
      )
        return false
    }
    return true
  })

  const openAdd = () => {
    setFormData(EMPTY_FORM)
    setEditingId(null)
    setFormError('')
    setShowForm(true)
  }

  const startEdit = (unit) => {
    setFormData({
      name: unit.name || '',
      ref: unit.ref || '',
      unit_type: unit.unit_type || 'apartment',
      area_sqm: unit.area_sqm != null ? String(unit.area_sqm) : '',
      price_egp: unit.price_egp != null ? String(unit.price_egp) : '',
      location: unit.location || '',
      cluster: unit.cluster || '',
      status: unit.status || 'available',
      priority: unit.priority || 'MEDIUM',
      notes: unit.notes || '',
    })
    setEditingId(unit.id)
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
        area_sqm: formData.area_sqm !== '' ? Number(formData.area_sqm) : null,
        price_egp: formData.price_egp !== '' ? Number(formData.price_egp) : null,
      }
      if (editingId) {
        await updateUnit(editingId, payload)
      } else {
        await createUnit(payload)
      }
      await loadUnits()
      closeForm()
    } catch (e) {
      setFormError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteUnit(id)
      setUnits((prev) => prev.filter((u) => u.id !== id))
      toast.success('Unit deleted')
    } catch (e) {
      toast.error('Delete failed: ' + e.message)
    }
  }

  const cycleStatus = async (unit) => {
    if (!canEdit) return
    const idx = STATUS_CYCLE.indexOf(unit.status)
    const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length]
    try {
      await updateUnit(unit.id, { status: next })
      setUnits((prev) =>
        prev.map((u) => (u.id === unit.id ? { ...u, status: next } : u))
      )
    } catch (e) {
      toast.error('Update failed: ' + e.message)
    }
  }

  const handleImport = async () => {
    if (!importJobId) {
      setImportError('Please select a pipeline run.')
      return
    }
    setImporting(true)
    setImportError('')
    try {
      const result = await getPipelineResult(importJobId)
      const clusters = result?.clusters || result?.result?.clusters || []
      if (!clusters.length) throw new Error('No clusters found in this run.')
      const newUnits = clusters.map((c) => ({
        name: c.label || `Cluster ${c.id}`,
        cluster: c.label || `Cluster ${c.id}`,
        price_egp: c.centroid?.avg_price || null,
        area_sqm: c.centroid?.avg_area || null,
        job_id: importJobId,
        status: 'available',
      }))
      await bulkCreateUnits(newUnits)
      await loadUnits()
      setShowImport(false)
      setImportJobId('')
    } catch (e) {
      setImportError(e.message)
    } finally {
      setImporting(false)
    }
  }

  if (loading) {
    return (
      <div style={{ padding: 40, color: 'var(--text-muted)', fontSize: 13 }}>
        Loading units...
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
          onClick={loadUnits}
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
          marginBottom: 20,
          flexWrap: 'wrap',
          gap: 10,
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
            UNIT INVENTORY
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
            {filteredUnits.length} / {units.length} units
          </span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {canEdit && (
            <button
              onClick={() => { setImportError(''); setShowImport(true) }}
              style={{
                background: 'var(--bg-mid)',
                border: '1px solid var(--border)',
                borderRadius: 3,
                padding: '8px 14px',
                fontSize: 12,
                cursor: 'pointer',
                fontFamily: 'inherit',
                color: 'var(--text-secondary)',
              }}
            >
              Import from Run
            </button>
          )}
          {canEdit && (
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
              + Add Unit
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          marginBottom: 16,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <input
          style={{
            ...inputStyle,
            width: 200,
            fontSize: 12,
            padding: '6px 10px',
          }}
          placeholder="Search by name or ref..."
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        />

        {['', 'available', 'reserved', 'sold'].map((s) => (
          <button
            key={s}
            onClick={() => setFilters((f) => ({ ...f, status: s }))}
            style={{
              background: filters.status === s ? 'var(--accent)' : 'var(--bg-mid)',
              color: filters.status === s ? '#fff' : 'var(--text-muted)',
              border: '1px solid var(--border)',
              borderRadius: 3,
              padding: '6px 12px',
              fontSize: 11,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {s === '' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}

        {uniqueClusters.length > 0 && (
          <select
            style={{ ...inputStyle, width: 160, fontSize: 12, padding: '6px 10px' }}
            value={filters.cluster}
            onChange={(e) => setFilters((f) => ({ ...f, cluster: e.target.value }))}
          >
            <option value="">All Clusters</option>
            {uniqueClusters.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Table */}
      {filteredUnits.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '60px 20px',
            color: 'var(--text-muted)',
            fontSize: 13,
          }}
        >
          {units.length === 0
            ? 'No units yet. Add your first unit or import from a pipeline run.'
            : 'No units match the current filters.'}
        </div>
      ) : (
        <div
          style={{
            overflowX: 'auto',
            border: '1px solid var(--border)',
            borderRadius: 4,
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'auto' }}>
            <thead>
              <tr>
                {['Ref', 'Name', 'Cluster', 'Type', 'Area (m²)', 'Price (EGP)', 'Location', 'Status', 'Priority', 'Actions'].map(
                  (h) => (
                    <th key={h} style={thStyle}>
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {filteredUnits.map((unit, idx) => {
                const statusInfo = STATUS_STYLE[unit.status] || STATUS_STYLE.available
                const priorityInfo =
                  PRIORITY_STYLE[unit.priority] || PRIORITY_STYLE.MEDIUM
                return (
                  <tr
                    key={unit.id}
                    style={{
                      background: idx % 2 === 0 ? 'var(--bg)' : 'var(--bg-card)',
                    }}
                  >
                    <td style={{ ...tdStyle, color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: 11 }}>
                      {unit.ref || '—'}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{unit.name}</td>
                    <td style={tdStyle}>{unit.cluster || '—'}</td>
                    <td style={{ ...tdStyle, textTransform: 'capitalize' }}>
                      {unit.unit_type || '—'}
                    </td>
                    <td style={tdStyle}>
                      {unit.area_sqm != null ? `${unit.area_sqm}` : '—'}
                    </td>
                    <td style={tdStyle}>
                      {unit.price_egp != null
                        ? (unit.price_egp / 1_000_000).toFixed(2) + 'M'
                        : '—'}
                    </td>
                    <td style={tdStyle}>{unit.location || '—'}</td>
                    <td style={tdStyle}>
                      <span
                        onClick={() => cycleStatus(unit)}
                        title={canEdit ? 'Click to cycle status' : ''}
                        style={{
                          background: statusInfo.background,
                          color: statusInfo.color,
                          padding: '3px 9px',
                          borderRadius: 10,
                          fontSize: 10,
                          fontWeight: 700,
                          cursor: canEdit ? 'pointer' : 'default',
                          userSelect: 'none',
                        }}
                      >
                        {statusInfo.label}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      <span
                        style={{
                          color: priorityInfo.color,
                          fontSize: 10,
                          fontWeight: 700,
                          letterSpacing: '0.05em',
                        }}
                      >
                        {unit.priority || '—'}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {canEdit && (
                          <button
                            onClick={() => startEdit(unit)}
                            style={{
                              background: 'var(--bg-mid)',
                              border: '1px solid var(--border)',
                              borderRadius: 3,
                              padding: '3px 8px',
                              fontSize: 11,
                              cursor: 'pointer',
                              color: 'var(--text-muted)',
                              fontFamily: 'inherit',
                            }}
                          >
                            ✎
                          </button>
                        )}
                        {canEdit && (
                          <ConfirmButton
                            onConfirm={() => handleDelete(unit.id)}
                            confirmLabel="Delete?"
                            title="Delete unit"
                            style={{
                              background: 'rgba(229,62,62,0.06)',
                              border: '1px solid rgba(229,62,62,0.2)',
                              borderRadius: 3,
                              padding: '3px 8px',
                              fontSize: 11,
                              cursor: 'pointer',
                              color: '#e53e3e',
                              fontFamily: 'inherit',
                            }}
                          >
                            ✕
                          </ConfirmButton>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Form Modal */}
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
              maxWidth: 520,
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
              {editingId ? 'EDIT UNIT' : 'ADD UNIT'}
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
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelStyle}>
                  Name <span style={{ color: '#e53e3e' }}>*</span>
                </label>
                <input
                  style={inputStyle}
                  value={formData.name}
                  onChange={(e) => handleFormChange('name', e.target.value)}
                  placeholder="Unit name"
                />
              </div>

              <div>
                <label style={labelStyle}>Ref</label>
                <input
                  style={inputStyle}
                  value={formData.ref}
                  onChange={(e) => handleFormChange('ref', e.target.value)}
                  placeholder="e.g. A-101"
                />
              </div>

              <div>
                <label style={labelStyle}>Unit Type</label>
                <select
                  style={inputStyle}
                  value={formData.unit_type}
                  onChange={(e) => handleFormChange('unit_type', e.target.value)}
                >
                  {UNIT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Area (m²)</label>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  value={formData.area_sqm}
                  onChange={(e) => handleFormChange('area_sqm', e.target.value)}
                  placeholder="e.g. 120"
                />
              </div>

              <div>
                <label style={labelStyle}>Price (EGP)</label>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  value={formData.price_egp}
                  onChange={(e) => handleFormChange('price_egp', e.target.value)}
                  placeholder="e.g. 3500000"
                />
              </div>

              <div>
                <label style={labelStyle}>Location</label>
                <input
                  style={inputStyle}
                  value={formData.location}
                  onChange={(e) => handleFormChange('location', e.target.value)}
                  placeholder="Building / floor / location"
                />
              </div>

              <div>
                <label style={labelStyle}>Cluster</label>
                <input
                  style={inputStyle}
                  value={formData.cluster}
                  onChange={(e) => handleFormChange('cluster', e.target.value)}
                  placeholder="Cluster label"
                />
              </div>

              <div>
                <label style={labelStyle}>Status</label>
                <select
                  style={inputStyle}
                  value={formData.status}
                  onChange={(e) => handleFormChange('status', e.target.value)}
                >
                  {STATUS_CYCLE.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Priority</label>
                <select
                  style={inputStyle}
                  value={formData.priority}
                  onChange={(e) => handleFormChange('priority', e.target.value)}
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Notes</label>
                <textarea
                  style={{ ...inputStyle, minHeight: 64, resize: 'vertical' }}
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
                {saving ? 'Saving...' : 'Save Unit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Modal */}
      {showImport && (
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
            if (e.target === e.currentTarget) {
              setShowImport(false)
              setImportError('')
            }
          }}
        >
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 6,
              padding: '28px',
              width: '100%',
              maxWidth: 420,
            }}
          >
            <div
              style={{
                fontFamily: "'Bebas Neue', sans-serif",
                fontSize: 18,
                color: 'var(--accent)',
                letterSpacing: '0.1em',
                marginBottom: 16,
              }}
            >
              IMPORT FROM PIPELINE RUN
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.6 }}>
              Select a completed pipeline run to import its clusters as units.
            </p>

            {importError && (
              <div
                style={{
                  background: 'rgba(229,62,62,0.08)',
                  border: '1px solid rgba(229,62,62,0.3)',
                  borderRadius: 3,
                  padding: '8px 12px',
                  fontSize: 12,
                  color: '#e53e3e',
                  marginBottom: 14,
                }}
              >
                {importError}
              </div>
            )}

            <label style={labelStyle}>Pipeline Run</label>
            <select
              style={{ ...inputStyle, marginBottom: 20 }}
              value={importJobId}
              onChange={(e) => setImportJobId(e.target.value)}
            >
              <option value="">Select a run...</option>
              {runHistory.map((run) => (
                <option key={run.job_id || run.id} value={run.job_id || run.id}>
                  {run.name || run.job_id || run.id}
                  {run.created_at ? ` — ${new Date(run.created_at).toLocaleDateString()}` : ''}
                </option>
              ))}
            </select>

            {runHistory.length === 0 && (
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 16 }}>
                No pipeline runs found.
              </p>
            )}

            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                onClick={() => { setShowImport(false); setImportError('') }}
                disabled={importing}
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
                onClick={handleImport}
                disabled={importing || !importJobId}
                style={{
                  background: 'var(--accent)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 3,
                  padding: '9px 22px',
                  fontSize: 12,
                  cursor: importing || !importJobId ? 'not-allowed' : 'pointer',
                  fontFamily: 'inherit',
                  opacity: importing || !importJobId ? 0.6 : 1,
                  letterSpacing: '0.04em',
                }}
              >
                {importing ? 'Importing...' : 'Import Units'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
