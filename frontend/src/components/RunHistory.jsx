import { useState, useEffect } from 'react'
import { getPipelineHistory, getPipelineResult, setPipelineVisibility } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useToast } from './Toast'

const STEPS_COUNT = 11
const CAN_SHARE = ['main_admin', 'admin', 'company_rep']

export default function RunHistory({ setActiveNav, setResult, setJobId, setStatus, setCurrentStepIdx, setStepMessages }) {
  const { user } = useAuth()
  const toast = useToast()
  const canShare = user && CAN_SHARE.includes(user.role)

  const [history,       setHistory]       = useState([])
  const [loading,       setLoading]       = useState(true)
  const [loadError,     setLoadError]     = useState(null)
  const [expanded,      setExpanded]      = useState(null)
  const [loadedResults, setLoadedResults] = useState({})
  const [restoring,     setRestoring]     = useState(null)
  const [loadingId,     setLoadingId]     = useState(null)
  const [togglingId,    setTogglingId]    = useState(null)

  useEffect(() => {
    getPipelineHistory()
      .then(h => { setHistory(h); setLoading(false) })
      .catch(e => { setLoadError(e.message); setLoading(false) })
  }, [])

  const toggleVisibility = async (run) => {
    const next = run.visibility === 'company' ? 'private' : 'company'
    setTogglingId(run.job_id)
    try {
      await setPipelineVisibility(run.job_id, next)
      setHistory(prev => prev.map(h => h.job_id === run.job_id ? { ...h, visibility: next } : h))
    } catch (e) {
      toast.error('Could not update visibility: ' + e.message)
    } finally {
      setTogglingId(null)
    }
  }

  const loadResult = async (jobId) => {
    if (expanded === jobId) { setExpanded(null); return }
    if (loadedResults[jobId]) { setExpanded(jobId); return }
    setLoadingId(jobId)
    try {
      const res = await getPipelineResult(jobId)
      setLoadedResults(prev => ({ ...prev, [jobId]: res }))
      setExpanded(jobId)
    } catch (e) {
      toast.error('Could not load result: ' + e.message)
    } finally {
      setLoadingId(null)
    }
  }

  const openInPipeline = async (run) => {
    setRestoring(run.job_id)
    try {
      const res = loadedResults[run.job_id] || await getPipelineResult(run.job_id)
      setResult(res)
      setJobId(run.job_id)
      setStatus('done')
      setCurrentStepIdx(STEPS_COUNT - 1)
      setStepMessages({})
      setActiveNav('Run Pipeline')
    } catch (e) {
      toast.error('Could not open run: ' + e.message)
    } finally {
      setRestoring(null)
    }
  }

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '80px 24px 80px' }}>
      <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 28, letterSpacing: '0.1em', color: 'var(--accent)', marginBottom: 4 }}>
        RUN HISTORY
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 32, marginTop: 0 }}>
        All completed pipeline runs. View analytics or open any run in the pipeline to explore its full output.
      </p>

      {loading && (
        <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading runs...</div>
      )}
      {loadError && (
        <div style={{ color: '#e53e3e', fontSize: 13 }}>
          {loadError.includes('authenticated') ? 'Sign in to view run history.' : `Error: ${loadError}`}
        </div>
      )}
      {!loading && !loadError && history.length === 0 && (
        <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '60px 0', textAlign: 'center', borderTop: '1px solid var(--border)' }}>
          No completed runs yet.{' '}
          <button
            onClick={() => setActiveNav('Run Pipeline')}
            style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', textDecoration: 'underline', padding: 0 }}
          >
            Go to Run Pipeline
          </button>{' '}
          to start your first run.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {history.map(run => {
          const isExp  = expanded === run.job_id
          const result = loadedResults[run.job_id]
          const stats  = result ? extractStats(result) : null

          return (
            <div key={run.job_id} style={{
              border: '1px solid var(--border)',
              borderLeft: '3px solid var(--accent)',
              borderRadius: 4,
              background: 'var(--bg-card)',
              overflow: 'hidden',
              transition: 'box-shadow 0.2s',
            }}>
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 18px', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', marginBottom: 3 }}>
                    {run.name || <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontStyle: 'italic' }}>Unnamed Run</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {run.filename || 'Unknown file'} &middot; {run.weeks}w campaign &middot;{' '}
                    {run.created_at
                      ? new Date(run.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
                      : run.job_id.slice(0, 8)}
                  </div>
                </div>

                {stats && (
                  <div style={{ display: 'flex', gap: 18, fontSize: 12, flexShrink: 0 }}>
                    <span style={{ color: 'var(--text-muted)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>{stats.clusters}</strong> clusters
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>{stats.personas}</strong> personas
                    </span>
                    {stats.roi && (
                      <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{stats.roi} ROI</span>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, flexShrink: 0, alignItems: 'center', flexWrap: 'wrap' }}>
                  {/* Visibility badge — always visible */}
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 5,
                    fontSize: 10, color: run.visibility === 'company' ? '#059669' : 'var(--text-muted)',
                    background: run.visibility === 'company' ? 'rgba(16,185,129,0.1)' : 'var(--bg-mid)',
                    padding: '3px 8px', borderRadius: 10, fontWeight: 600,
                  }}>
                    {run.visibility === 'company' ? '⊙ Shared' : '○ Private'}
                  </div>

                  {/* Share toggle — rep/admin only */}
                  {canShare && (
                    <button
                      onClick={() => toggleVisibility(run)}
                      disabled={togglingId === run.job_id}
                      title={run.visibility === 'company' ? 'Make private (visible only to you)' : 'Share with all company members'}
                      style={{
                        background: 'none', border: '1px solid var(--border)', borderRadius: 3,
                        color: run.visibility === 'company' ? '#D97706' : '#059669',
                        fontSize: 10, padding: '4px 9px', cursor: 'pointer',
                        fontFamily: 'inherit', opacity: togglingId === run.job_id ? 0.5 : 1,
                      }}
                    >
                      {togglingId === run.job_id ? '...' : run.visibility === 'company' ? 'Make Private' : 'Share with Company'}
                    </button>
                  )}

                  <button
                    onClick={() => loadResult(run.job_id)}
                    disabled={loadingId === run.job_id}
                    style={{
                      background: 'none', border: '1px solid var(--border)', borderRadius: 3,
                      color: 'var(--text-secondary)', fontSize: 11, padding: '5px 10px',
                      cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.05em',
                      opacity: loadingId === run.job_id ? 0.5 : 1,
                    }}
                  >
                    {loadingId === run.job_id ? 'Loading...' : isExp ? 'Collapse' : 'View Analytics'}
                  </button>
                  <button
                    onClick={() => openInPipeline(run)}
                    disabled={restoring === run.job_id}
                    style={{
                      background: 'var(--accent)', border: 'none', borderRadius: 3,
                      color: '#fff', fontSize: 11, padding: '5px 12px',
                      cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.05em',
                      opacity: restoring === run.job_id ? 0.6 : 1,
                    }}
                  >
                    {restoring === run.job_id ? 'Opening...' : 'Open in Pipeline →'}
                  </button>
                </div>
              </div>

              {/* Expanded analytics */}
              {isExp && result && <RunAnalyticsSummary result={result} />}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function extractStats(result) {
  const clusters  = result.clusters?.length  || 0
  const personas  = result.personas?.length  || 0
  const analytics = result.analytics         || {}
  const km        = analytics.key_metrics    || {}
  return { clusters, personas, roi: km.projected_roi || null }
}

function RunAnalyticsSummary({ result }) {
  const analytics = result.analytics          || {}
  const base      = analytics.baseline_scenario  || {}
  const opt       = analytics.optimized_scenario || {}
  const km        = analytics.key_metrics        || {}
  const personas  = result.personas              || []
  const clusters  = result.clusters              || []
  const campaign  = result.campaign_plan         || {}
  const strategies= result.strategies            || []

  const totalBudget = strategies.reduce((s, st) => s + (st.total_budget || 0), 0)

  const cards = [
    { label: 'Clusters',       val: clusters.length },
    { label: 'Personas',       val: personas.length },
    { label: 'Campaign Weeks', val: campaign.total_weeks || '—' },
    { label: 'Projected ROI',  val: km.projected_roi || '—' },
    { label: 'AI Leads',       val: opt.leads?.toLocaleString() || '—' },
    { label: 'Reservations',   val: opt.reservations?.toLocaleString() || '—' },
    { label: 'Cost per Lead',  val: km.cost_per_lead ? `${km.cost_per_lead.toLocaleString()} EGP` : '—' },
    { label: 'Est. Revenue',   val: opt.projected_revenue ? `${(opt.projected_revenue / 1_000_000).toFixed(0)}M EGP` : '—' },
    { label: 'Total Budget',   val: totalBudget ? `${(totalBudget / 1000).toFixed(0)}K EGP` : '—' },
    { label: 'Est. Total Leads', val: campaign.total_est_leads?.toLocaleString() || '—' },
  ]

  return (
    <div style={{ borderTop: '1px solid var(--border)', padding: '16px 18px', background: 'var(--bg)' }}>
      {/* KPI grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8, marginBottom: 18 }}>
        {cards.map(({ label, val }) => (
          <div key={label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 3, padding: '10px 12px' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{String(val)}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Baseline vs AI comparison */}
      {base.leads && opt.leads && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)', marginBottom: 8 }}>
            Baseline vs AI-Optimized
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
            {[
              ['Leads',        base.leads,        opt.leads],
              ['Site Visits',  base.site_visits,  opt.site_visits],
              ['Reservations', base.reservations, opt.reservations],
              ['Cost/Lead EGP',base.cpl,          opt.cpl],
            ].map(([label, b, o]) => (
              <div key={label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 3, padding: '8px 12px', fontSize: 12 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>{label}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Base: {b?.toLocaleString()}</span>
                  <span style={{ color: 'var(--accent)', fontWeight: 700 }}>AI: {o?.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Persona tags */}
      {personas.length > 0 && (
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)', marginBottom: 6 }}>
            Personas
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {personas.map((p, i) => (
              <div key={i} style={{
                background: 'var(--accent-dim, rgba(123,21,53,0.08))',
                color: 'var(--accent)', fontSize: 11,
                padding: '3px 10px', borderRadius: 12, fontWeight: 600,
              }}>
                {p.name}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
