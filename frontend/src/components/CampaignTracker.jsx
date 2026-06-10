import { useState, useEffect, useCallback, useRef } from 'react'
import { getPipelineHistory, getPipelineResult, getPerformance, upsertWeekActual } from '../api'

function fmt(n) {
  if (n == null || isNaN(n)) return '—'
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M'
  if (Math.abs(n) >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return String(n)
}

function fmtEGP(n) {
  if (n == null || isNaN(n)) return '—'
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M EGP'
  if (Math.abs(n) >= 1_000) return (n / 1_000).toFixed(0) + 'K EGP'
  return n.toFixed(0) + ' EGP'
}

function VariancePill({ proj, actual }) {
  if (actual == null || actual === '' || proj == null) {
    return <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>—</span>
  }
  const diff = Number(actual) - Number(proj)
  const pct = proj !== 0 ? ((diff / proj) * 100).toFixed(1) : null
  const positive = diff >= 0
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 700,
        color: positive ? '#059669' : '#e53e3e',
        background: positive ? 'rgba(5,150,105,0.08)' : 'rgba(229,62,62,0.08)',
        padding: '2px 7px',
        borderRadius: 10,
        whiteSpace: 'nowrap',
      }}
    >
      {positive ? '+' : ''}{fmt(diff)}{pct != null ? ` (${positive ? '+' : ''}${pct}%)` : ''}
    </span>
  )
}

const inputStyle = {
  width: '100%',
  background: 'var(--bg)',
  border: '1px solid var(--border)',
  borderRadius: 3,
  padding: '5px 7px',
  fontSize: 11,
  color: 'var(--text-primary)',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
  minWidth: 70,
}

export default function CampaignTracker() {
  const [history, setHistory] = useState([])
  const [selectedJobId, setSelectedJobId] = useState('')
  const [result, setResult] = useState(null)
  const [actuals, setActuals] = useState({})
  const [saving, setSaving] = useState(new Set())
  const [savedWeeks, setSavedWeeks] = useState(new Set())
  const [loadingResult, setLoadingResult] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [errorHistory, setErrorHistory] = useState(null)
  const [errorResult, setErrorResult] = useState(null)

  const saveTimers = useRef({})

  useEffect(() => {
    async function loadHistory() {
      try {
        setLoadingHistory(true)
        setErrorHistory(null)
        const data = await getPipelineHistory()
        const list = Array.isArray(data) ? data : data?.runs || []
        setHistory(list)
        if (list.length > 0) {
          setSelectedJobId(list[0].job_id || list[0].id)
        }
      } catch (e) {
        setErrorHistory(e.message)
      } finally {
        setLoadingHistory(false)
      }
    }
    loadHistory()
  }, [])

  const loadRun = useCallback(async (jobId) => {
    if (!jobId) return
    setLoadingResult(true)
    setErrorResult(null)
    setResult(null)
    setActuals({})
    try {
      const [res, perf] = await Promise.all([
        getPipelineResult(jobId),
        getPerformance(jobId).catch(() => []),
      ])
      setResult(res)
      const actualsMap = {}
      const perfList = Array.isArray(perf) ? perf : perf?.weeks || []
      perfList.forEach((row) => {
        const wn = row.week_num != null ? row.week_num : row.week
        if (wn != null) {
          actualsMap[wn] = {
            actual_spend_egp: row.actual_spend_egp ?? '',
            actual_leads: row.actual_leads ?? '',
            actual_site_visits: row.actual_site_visits ?? '',
            actual_reservations: row.actual_reservations ?? '',
            notes: row.notes ?? '',
          }
        }
      })
      setActuals(actualsMap)
    } catch (e) {
      setErrorResult(e.message)
    } finally {
      setLoadingResult(false)
    }
  }, [])

  useEffect(() => {
    if (selectedJobId) {
      loadRun(selectedJobId)
    }
  }, [selectedJobId, loadRun])

  const handleActualChange = (weekNum, field, value) => {
    setActuals((prev) => ({
      ...prev,
      [weekNum]: { ...(prev[weekNum] || {}), [field]: value },
    }))
    if (saveTimers.current[weekNum]) clearTimeout(saveTimers.current[weekNum])
    saveTimers.current[weekNum] = setTimeout(() => {
      setActuals((latest) => {
        const weekData = latest[weekNum] || {}
        autoSave(weekNum, { ...weekData, [field]: value })
        return latest
      })
    }, 900)
  }

  const autoSave = useCallback(
    async (weekNum, data) => {
      if (!selectedJobId) return
      setSaving((prev) => new Set(prev).add(weekNum))
      try {
        await upsertWeekActual(selectedJobId, weekNum, {
          actual_spend_egp:
            data.actual_spend_egp !== '' && data.actual_spend_egp != null
              ? Number(data.actual_spend_egp)
              : null,
          actual_leads:
            data.actual_leads !== '' && data.actual_leads != null
              ? Number(data.actual_leads)
              : null,
          actual_site_visits:
            data.actual_site_visits !== '' && data.actual_site_visits != null
              ? Number(data.actual_site_visits)
              : null,
          actual_reservations:
            data.actual_reservations !== '' && data.actual_reservations != null
              ? Number(data.actual_reservations)
              : null,
          notes: data.notes || '',
        })
        setSavedWeeks((prev) => {
          const next = new Set(prev).add(weekNum)
          setTimeout(() => {
            setSavedWeeks((p) => {
              const s = new Set(p)
              s.delete(weekNum)
              return s
            })
          }, 2000)
          return next
        })
      } catch {
        // silently fail
      } finally {
        setSaving((prev) => {
          const s = new Set(prev)
          s.delete(weekNum)
          return s
        })
      }
    },
    [selectedJobId]
  )

  const weeklyPlan =
    result?.campaign_plan?.weekly_plan ||
    result?.weekly_plan ||
    result?.campaign_plan?.weeks ||
    []

  function getProjected(week) {
    const strategies = week.strategies || week.channels || []
    const projSpend = strategies.reduce((sum, s) => {
      const b = parseFloat(s.budget) || 0
      return sum + b
    }, 0)
    const projLeads = strategies.reduce((sum, s) => {
      const kpiStr = typeof s.kpi === 'string' ? s.kpi : String(s.kpi || '0')
      const match = kpiStr.match(/(\d[\d,]*)/)
      const val = match ? parseInt(match[1].replace(',', ''), 10) : 0
      return sum + (isNaN(val) ? 0 : val)
    }, 0)
    const projVisits = week.projected_site_visits ?? week.site_visits ?? week.est_site_visits ?? null
    const projRes = week.projected_reservations ?? week.reservations ?? week.est_reservations ?? null
    return { projSpend, projLeads, projVisits, projRes }
  }

  const totals = weeklyPlan.reduce(
    (acc, week) => {
      const wn = week.week
      const { projSpend, projLeads } = getProjected(week)
      const a = actuals[wn] || {}
      acc.projSpend += projSpend
      acc.projLeads += projLeads
      acc.actSpend +=
        a.actual_spend_egp !== '' && a.actual_spend_egp != null
          ? Number(a.actual_spend_egp)
          : 0
      acc.actLeads +=
        a.actual_leads !== '' && a.actual_leads != null ? Number(a.actual_leads) : 0
      return acc
    },
    { projSpend: 0, projLeads: 0, actSpend: 0, actLeads: 0 }
  )

  const thStyle = {
    padding: '8px 10px',
    fontSize: 10,
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
    letterSpacing: '0.07em',
    fontWeight: 700,
    borderBottom: '1px solid var(--border)',
    whiteSpace: 'nowrap',
    background: 'var(--bg-card)',
    position: 'sticky',
    top: 0,
    zIndex: 1,
    textAlign: 'left',
  }

  const tdStyle = {
    padding: '8px 10px',
    fontSize: 12,
    borderBottom: '1px solid var(--border)',
    verticalAlign: 'middle',
  }

  return (
    <div style={{ paddingBottom: 40 }}>
      <div
        style={{
          fontFamily: "'Bebas Neue', sans-serif",
          fontSize: 22,
          color: 'var(--accent)',
          letterSpacing: '0.1em',
          marginBottom: 6,
        }}
      >
        CAMPAIGN TRACKER
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 24, lineHeight: 1.5 }}>
        Compare AI-projected vs actual weekly campaign performance. Actuals save automatically.
      </p>

      {loadingHistory ? (
        <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>
          Loading pipeline runs...
        </div>
      ) : errorHistory ? (
        <div style={{ color: '#e53e3e', fontSize: 13, marginBottom: 20 }}>
          Error loading history: {errorHistory}
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <div
            style={{
              flex: '0 0 auto',
              fontSize: 11,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            Pipeline Run
          </div>
          <select
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 3,
              padding: '8px 12px',
              fontSize: 13,
              color: 'var(--text-primary)',
              fontFamily: 'inherit',
              outline: 'none',
              minWidth: 280,
            }}
            value={selectedJobId}
            onChange={(e) => setSelectedJobId(e.target.value)}
          >
            <option value="">Select a run...</option>
            {history.map((run) => (
              <option key={run.job_id || run.id} value={run.job_id || run.id}>
                {run.name || run.job_id || run.id}
                {run.created_at
                  ? ` — ${new Date(run.created_at).toLocaleDateString()}`
                  : ''}
              </option>
            ))}
          </select>
          {history.length === 0 && (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              No pipeline runs found.
            </span>
          )}
        </div>
      )}

      {loadingResult && (
        <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '20px 0' }}>
          Loading run data...
        </div>
      )}

      {errorResult && (
        <div
          style={{
            background: 'rgba(229,62,62,0.07)',
            border: '1px solid rgba(229,62,62,0.2)',
            borderRadius: 4,
            padding: '12px 16px',
            fontSize: 13,
            color: '#e53e3e',
            marginBottom: 20,
          }}
        >
          Error: {errorResult}
        </div>
      )}

      {!loadingResult && result && weeklyPlan.length === 0 && (
        <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '20px 0' }}>
          No weekly plan found in this pipeline run.
        </div>
      )}

      {!loadingResult && result && weeklyPlan.length > 0 && (
        <>
          {/* Summary stats */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
              gap: 12,
              marginBottom: 28,
            }}
          >
            {[
              { label: 'Proj. Total Spend', value: fmtEGP(totals.projSpend) },
              {
                label: 'Actual Total Spend',
                value: fmtEGP(totals.actSpend),
                highlight: true,
              },
              { label: 'Proj. Total Leads', value: fmt(totals.projLeads) },
              {
                label: 'Actual Total Leads',
                value: fmt(totals.actLeads),
                highlight: true,
              },
            ].map((s) => (
              <div
                key={s.label}
                style={{
                  background: s.highlight ? 'var(--accent)' : 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 4,
                  padding: '12px 16px',
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    color: s.highlight ? 'rgba(255,255,255,0.7)' : 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.07em',
                    marginBottom: 4,
                  }}
                >
                  {s.label}
                </div>
                <div
                  style={{
                    fontSize: 17,
                    fontWeight: 700,
                    color: s.highlight ? '#fff' : 'var(--text-primary)',
                    fontFamily: "'Bebas Neue', sans-serif",
                    letterSpacing: '0.04em',
                  }}
                >
                  {s.value}
                </div>
              </div>
            ))}
          </div>

          {/* Table */}
          <div
            style={{
              overflowX: 'auto',
              border: '1px solid var(--border)',
              borderRadius: 4,
            }}
          >
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 12,
                minWidth: 900,
              }}
            >
              <thead>
                <tr>
                  <th style={thStyle}>Wk</th>
                  <th style={thStyle}>Phase</th>
                  <th style={thStyle}>Proj. Spend</th>
                  <th style={{ ...thStyle, color: 'var(--accent)' }}>Act. Spend</th>
                  <th style={thStyle}>Proj. Leads</th>
                  <th style={{ ...thStyle, color: 'var(--accent)' }}>Act. Leads</th>
                  <th style={thStyle}>Proj. Visits</th>
                  <th style={{ ...thStyle, color: 'var(--accent)' }}>Act. Visits</th>
                  <th style={thStyle}>Proj. Res.</th>
                  <th style={{ ...thStyle, color: 'var(--accent)' }}>Act. Res.</th>
                  <th style={thStyle}>Lead Var.</th>
                  <th style={thStyle}>Spend Var.</th>
                  <th style={{ ...thStyle, minWidth: 100 }}>Notes</th>
                  <th style={thStyle}>Status</th>
                </tr>
              </thead>
              <tbody>
                {weeklyPlan.map((week, idx) => {
                  const wn = week.week
                  const { projSpend, projLeads, projVisits, projRes } = getProjected(week)
                  const a = actuals[wn] || {}

                  return (
                    <tr
                      key={wn}
                      style={{
                        background:
                          idx % 2 === 0 ? 'var(--bg)' : 'var(--bg-card)',
                      }}
                    >
                      <td
                        style={{
                          ...tdStyle,
                          fontWeight: 700,
                          color: 'var(--accent)',
                        }}
                      >
                        {wn}
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontSize: 10,
                            background: 'var(--bg-mid)',
                            color: 'var(--text-secondary)',
                            padding: '2px 7px',
                            borderRadius: 10,
                          }}
                        >
                          {week.phase || '—'}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>
                        {fmtEGP(projSpend)}
                      </td>
                      <td style={tdStyle}>
                        <input
                          style={inputStyle}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={a.actual_spend_egp ?? ''}
                          onChange={(e) =>
                            handleActualChange(wn, 'actual_spend_egp', e.target.value)
                          }
                        />
                      </td>
                      <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>
                        {fmt(projLeads)}
                      </td>
                      <td style={tdStyle}>
                        <input
                          style={inputStyle}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={a.actual_leads ?? ''}
                          onChange={(e) =>
                            handleActualChange(wn, 'actual_leads', e.target.value)
                          }
                        />
                      </td>
                      <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>
                        {projVisits != null ? fmt(projVisits) : '—'}
                      </td>
                      <td style={tdStyle}>
                        <input
                          style={inputStyle}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={a.actual_site_visits ?? ''}
                          onChange={(e) =>
                            handleActualChange(wn, 'actual_site_visits', e.target.value)
                          }
                        />
                      </td>
                      <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>
                        {projRes != null ? fmt(projRes) : '—'}
                      </td>
                      <td style={tdStyle}>
                        <input
                          style={inputStyle}
                          type="number"
                          min="0"
                          placeholder="0"
                          value={a.actual_reservations ?? ''}
                          onChange={(e) =>
                            handleActualChange(
                              wn,
                              'actual_reservations',
                              e.target.value
                            )
                          }
                        />
                      </td>
                      <td style={tdStyle}>
                        <VariancePill proj={projLeads} actual={a.actual_leads} />
                      </td>
                      <td style={tdStyle}>
                        <VariancePill
                          proj={projSpend}
                          actual={a.actual_spend_egp}
                        />
                      </td>
                      <td style={tdStyle}>
                        <input
                          style={{ ...inputStyle, minWidth: 90 }}
                          type="text"
                          placeholder="Notes..."
                          value={a.notes ?? ''}
                          onChange={(e) =>
                            handleActualChange(wn, 'notes', e.target.value)
                          }
                        />
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                        {saving.has(wn) ? (
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            Saving...
                          </span>
                        ) : savedWeeks.has(wn) ? (
                          <span
                            style={{ fontSize: 10, color: '#059669', fontWeight: 700 }}
                          >
                            Saved ✓
                          </span>
                        ) : (
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!loadingResult && !result && selectedJobId && !errorResult && (
        <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '20px 0' }}>
          No data found for this run.
        </div>
      )}

      {!selectedJobId && !loadingHistory && (
        <div
          style={{
            textAlign: 'center',
            padding: '60px 20px',
            color: 'var(--text-muted)',
            fontSize: 13,
          }}
        >
          Select a pipeline run above to view and track campaign performance.
        </div>
      )}
    </div>
  )
}
