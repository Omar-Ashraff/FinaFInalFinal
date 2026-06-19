import React, { useState, useRef, useEffect, useCallback } from 'react'
import styles from './Demo.module.css'
import { runPipeline, getPipelineResult, getPipelineHistory, checkHealth, downloadReport, fetchReportBlob, regenerateCopy, getRegenerateStatus, approveReview } from '../api'
import { SAMPLE_RESULT, exportToCSV } from '../sampleData'
import ChatPanel from './ChatPanel'
import EditableText from './EditableText'
import useResultEditor from '../hooks/useResultEditor'
import { buildCopyRows, buildTargetingRows, buildBudgetRows } from '../exporters'
import JSZip from 'jszip'

const WS_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/^http/, 'ws')

const STEPS = [
  { key: 'ingestion',  label: 'Ingestion Agent',            icon: '⬆', desc: 'Parse & clean dataset',            eta: 5  },
  { key: 'clustering', label: 'AI Unit Clustering',         icon: '⬡', desc: 'K-Means segmentation',             eta: 10 },
  { key: 'persona',    label: 'Persona Generation',         icon: '◎', desc: 'LLM buyer personas',               eta: 20 },
  { key: 'strategy',   label: 'Market Research & Strategy', icon: '◆', desc: 'Research + ad copy',               eta: 30 },
  { key: 'research',   label: 'Research Agent',             icon: '◉', desc: 'Competitor analysis & benchmarks', eta: 20 },
  { key: 'scoring',    label: 'Lead Scoring',               icon: '◈', desc: 'Priority ranking by potential',    eta: 2  },
  { key: 'campaign',   label: 'Campaign Planning',          icon: '▣', desc: 'Full weekly plan',                 eta: 25 },
  { key: 'content',    label: 'Content Agent',              icon: '▦', desc: 'Phase copy, targeting, scripts',   eta: 40 },
  { key: 'email',      label: 'Email Drip Agent',           icon: '✉', desc: '5-email nurture sequences',        eta: 25 },
  { key: 'analytics',  label: 'Analytics Agent',            icon: '◑', desc: 'ROI & revenue forecast',          eta: 5  },
  { key: 'report',     label: 'Report Agent',               icon: '▤', desc: 'Branded PDF report',              eta: 10 },
]
const TOTAL_ETA = STEPS.reduce((s, st) => s + st.eta, 0)

export default function Demo({
  file, setFile,
  jobId, setJobId,
  status, setStatus,
  currentStepIdx, setCurrentStepIdx,
  stepMessages, setStepMessages,
  result, setResult,
  error, setError,
  backendStatus, setBackendStatus,
  weeks, setWeeks,
  runName = '', setRunName = () => {},
  inspectedStep, setInspectedStep,
  pollRef,
  agentConfig = {},
  setAgentConfig = () => {},
  baselineResult = null,
  setBaselineResult = () => {},
  baselineLabel = '',
  setBaselineLabel = () => {},
}) {
  const [downloading,  setDownloading]  = React.useState(false)
  const [history,      setHistory]      = useState([])
  const [historyOpen,  setHistoryOpen]  = useState(false)
  const [review,       setReview]       = useState(null)   // {stage, data} when a checkpoint is open
  const [approving,    setApproving]    = useState(false)
  const fileInputRef = useRef(null)

  const refreshHistory = useCallback(() => {
    getPipelineHistory().then(setHistory).catch(() => {})
  }, [])

  // Refresh history after a real run completes, and on mount
  useEffect(() => { refreshHistory() }, [])
  useEffect(() => {
    if (status === 'done' && jobId && jobId !== 'sample-demo') refreshHistory()
  }, [status, jobId])

  const pingBackend = async () => {
    try { await checkHealth(); setBackendStatus('ok') }
    catch { setBackendStatus('fail') }
  }

  const handleFile = (f) => {
    if (!f) return
    setFile(f); setStatus('idle'); setResult(null); setError(null)
    setCurrentStepIdx(-1); setStepMessages({}); setInspectedStep(null)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    const f = e.dataTransfer.files[0]
    if (f) handleFile(f)
  }

  const startWebSocket = (id) => {
    const ws = new WebSocket(`${WS_BASE}/ws/pipeline/${id}`)
    pollRef.current = ws

    ws.onmessage = async (evt) => {
      const data = JSON.parse(evt.data)
      setCurrentStepIdx(data.current_step ?? -1)
      if (data.step_key && data.step_message) {
        setStepMessages(prev => ({ ...prev, [data.step_key]: data.step_message }))
      }
      if (data.status === 'awaiting_review' && data.review) {
        setReview(prev => (prev && prev.stage === data.review.stage ? prev : data.review))
      } else if (data.status === 'running') {
        setReview(null)
      }
      if (data.status === 'completed') {
        ws.close()
        try {
          const res = await getPipelineResult(id)
          setResult(res)
          setStatus('done')
          setCurrentStepIdx(STEPS.length - 1)
        } catch (err) {
          setError(err.message); setStatus('error')
        }
      } else if (data.status === 'failed') {
        ws.close()
        setError(data.message || 'Pipeline failed. Check backend logs.')
        setStatus('error')
      }
    }

    ws.onerror = () => {
      ws.close()
      setError('Lost connection to backend.')
      setStatus('error')
    }
  }

  const handleRun = async () => {
    if (!file) return
    setStatus('uploading'); setError(null); setResult(null)
    setCurrentStepIdx(-1); setStepMessages({}); setInspectedStep(null)
    try {
      const { job_id } = await runPipeline(file, weeks, agentConfig, runName)
      setJobId(job_id)
      setStatus('running')
      startWebSocket(job_id)
    } catch (err) {
      setError(err.message)
      setStatus('error')
    }
  }

  const handleReset = () => {
    if (pollRef.current?.close) pollRef.current.close()
    setFile(null); setJobId(null); setStatus('idle')
    setCurrentStepIdx(-1); setStepMessages({}); setResult(null); setError(null)
    setInspectedStep(null); setReview(null); setApproving(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleApprove = async (edits) => {
    setApproving(true)
    try {
      await approveReview(jobId, edits)
      setReview(null)
    } catch (err) {
      setError(`Checkpoint approval failed: ${err.message}`)
    } finally {
      setApproving(false)
    }
  }

  const handleSampleDemo = () => {
    if (pollRef.current?.close) pollRef.current.close()
    setFile(null); setJobId('sample-demo'); setError(null)
    setCurrentStepIdx(STEPS.length - 1)
    setStepMessages({
      ingestion:  'Ingested 1,200 records successfully.',
      clustering: 'Found 4 clusters.',
      persona:    'Personas: Ahmed Al-Mansouri, Hana & Tarek Fouad, Nour El-Din Khalil, Investor Collective',
      strategy:   'Strategy ready for 4 personas.',
      research:   'Market intelligence complete for 4 personas.',
      campaign:   '8-week plan complete.',
      content:    '40 assets produced.',
      analytics:  'Forecast ready — projected ROI: 165%',
      report:     'PDF report ready for download.',
    })
    setResult(SAMPLE_RESULT)
    setStatus('done')
  }

  const handleStepClick = (stepKey, i) => {
    const isDoneStep = currentStepIdx > i || status === 'done'
    if (!isDoneStep || !result) return
    setInspectedStep(inspectedStep === stepKey ? null : stepKey)
  }

  const isRunning = status === 'uploading' || status === 'running'
  const isDone    = status === 'done'

  return (
    <div className={styles.wrapper}>
      <div className={styles.section}>
        <div className={styles.tag}>Live Pipeline</div>
        <h2 className={styles.title}>RUN THE <span className={styles.accent}>PIPELINE</span></h2>
        <p className={styles.subtitle}>
          Upload your real estate CSV and watch all 5 agents process it:
          from raw data to buyer personas, market research, and a full campaign plan.
        </p>

        {/* Guided journey — answers "what do I do?" at a glance */}
        <div style={{ display: 'flex', gap: 0, alignItems: 'stretch', margin: '18px 0 24px', flexWrap: 'wrap' }}>
          {[
            { n: 1, title: 'Upload your units file', sub: '.csv or .xlsx', done: !!file || isDone, active: !file && !isDone },
            { n: 2, title: 'Run the AI pipeline', sub: '~1 min', done: isDone, active: !!file && !isDone },
            { n: 3, title: 'Review & edit the plan', sub: 'every text and number is editable', done: false, active: isDone },
            { n: 4, title: 'Export & simulate', sub: 'PDF, CSVs, NetLogo sandbox', done: false, active: false },
          ].map((s, i, arr) => (
            <div key={s.n} style={{ display: 'flex', alignItems: 'center', flex: '1 1 200px',
                                    animation: `riseIn 0.5s cubic-bezier(0.22,1,0.36,1) ${0.08 + i * 0.09}s both` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, flex: 1,
                            background: s.active ? 'var(--accent-dim)' : 'var(--bg-card)',
                            border: `1px solid ${s.active ? 'var(--accent)' : 'var(--border)'}` }}>
                <div style={{ width: 26, height: 26, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 13, fontWeight: 800, color: '#fff',
                              background: s.done ? 'var(--accent)' : s.active ? 'var(--accent)' : 'var(--border-strong, #999)' }}>
                  {s.done ? '✓' : s.n}
                </div>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: s.active ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{s.title}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{s.sub}</div>
                </div>
              </div>
              {i < arr.length - 1 && <div style={{ width: 18, textAlign: 'center', color: 'var(--text-muted)', flexShrink: 0 }}>→</div>}
            </div>
          ))}
        </div>

        <div className={styles.healthRow}>
          <button className={styles.healthBtn} onClick={pingBackend}>Check Backend</button>
          {backendStatus === 'ok'   && <span className={styles.healthOk}>&#x25CF; Backend connected</span>}
          {backendStatus === 'fail' && (
            <span className={styles.healthFail}>
              &#x25CF; Backend offline. Run <code>uvicorn main:app --reload</code> in <code>backend/</code>
            </span>
          )}
        </div>

        <ProjectBrief
          brief={agentConfig.project_brief || {}}
          onChange={val => setAgentConfig(prev => ({ ...prev, project_brief: val }))}
        />

        <div className={styles.twoCol}>
          <div>
            <div
              className={`${styles.dropZone} ${file ? styles.dropZoneHasFile : ''}`}
              onDrop={handleDrop}
              onDragOver={e => e.preventDefault()}
              onClick={() => fileInputRef.current?.click()}
            >
              <input ref={fileInputRef} type="file" accept=".csv,.xlsx"
                onChange={e => handleFile(e.target.files[0])} style={{ display: 'none' }} />
              {file ? (
                <>
                  <div className={styles.fileIcon}>&#x25A7;</div>
                  <div className={styles.fileName}>{file.name}</div>
                  <div className={styles.fileSize}>{(file.size / 1024).toFixed(1)} KB, click to change</div>
                </>
              ) : (
                <>
                  <div className={styles.dropIcon}>&#x2B06;</div>
                  <div className={styles.dropText}>Drop your CSV here</div>
                  <div className={styles.dropSub}>or click to browse · .csv or .xlsx</div>
                </>
              )}
            </div>

            <div className={styles.weeksRow}>
              <span className={styles.weeksLabel}>Campaign duration:</span>
              {[4, 8, 12].map(w => (
                <button
                  key={w}
                  className={`${styles.weekBtn} ${weeks === w ? styles.weekBtnActive : ''}`}
                  onClick={() => setWeeks(w)}
                >
                  {w} weeks
                </button>
              ))}
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '4px 0 16px', cursor: 'pointer',
                            background: agentConfig.review_mode ? 'var(--accent-dim)' : 'var(--bg-card)',
                            border: `1px solid ${agentConfig.review_mode ? 'var(--gold)' : 'var(--border)'}`,
                            borderRadius: 10, padding: '12px 14px', transition: 'all 0.2s' }}>
              <input
                type="checkbox"
                checked={!!agentConfig.review_mode}
                onChange={e => setAgentConfig(prev => ({ ...prev, review_mode: e.target.checked }))}
                style={{ marginTop: 2, accentColor: 'var(--gold)' }}
              />
              <span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', display: 'block' }}>
                  ⏸ Approval checkpoints
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  The pipeline pauses twice for your sign-off: after the buyer segments are identified, and after
                  the budget split — you can edit both before the AI builds on them.
                </span>
              </span>
            </label>

            {file && !isRunning && !isDone && (
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.04em',
                                color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Run name <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional \u2014 shows in Run History)</span>
                </label>
                <input
                  type="text"
                  value={runName}
                  onChange={e => setRunName(e.target.value.slice(0, 80))}
                  placeholder="e.g. Hyde Park \u2014 North Coast launch"
                  style={{
                    width: '100%', padding: '9px 12px', fontSize: 13, fontFamily: 'inherit',
                    color: 'var(--text-primary)', background: 'var(--bg)',
                    border: '1px solid var(--border)', borderRadius: 6, boxSizing: 'border-box',
                  }}
                />
              </div>
            )}

            <div className={styles.controls}>
              <button className={styles.btnPrimary}
                onClick={isDone ? handleReset : handleRun}
                disabled={!file || isRunning}>
                {status === 'uploading' ? 'Uploading...'
                  : status === 'running' ? 'Processing...'
                  : isDone ? 'Run Again' : 'Run Pipeline \u2192'}
              </button>
              {(file || isDone || status === 'error') && !isRunning && (
                <button className={styles.btnSecondary} onClick={handleReset}>Reset</button>
              )}
            </div>

            {status === 'idle' && !file && (
              <button className={styles.sampleBtn} onClick={handleSampleDemo}>
                ⚡ Skip Upload — Load Sample Result
              </button>
            )}

            {isDone && jobId && (
              <button
                className={styles.btnDownload}
                onClick={async () => {
                  setDownloading(true)
                  try { await downloadReport(jobId) }
                  catch(e) { alert('PDF download failed: ' + e.message) }
                  finally { setDownloading(false) }
                }}
                disabled={downloading}
              >
                {downloading ? 'Generating PDF...' : '\u2913 Download PDF Report'}
              </button>
            )}
            {jobId && jobId !== 'sample-demo' && <div className={styles.jobId}>Job: <code>{jobId}</code></div>}
            <ActiveConfigBadge config={agentConfig} />
            {error && <div className={styles.errorBox}><strong>Error:</strong> {error}</div>}

            {isRunning && (
              <div className={styles.progressWrap}>
                <div className={styles.progressBar}>
                  <div className={styles.progressFill} style={{
                    width: currentStepIdx >= 0
                      ? ((currentStepIdx + 1) / STEPS.length * 100) + '%' : '3%'
                  }} />
                </div>
                <span className={styles.progressText}>
                  {currentStepIdx >= 0 ? (currentStepIdx + 1) + ' / ' + STEPS.length + ' agents' : 'Starting...'}
                </span>
                <span className={styles.progressEta}>
                  {(() => {
                    const remaining = STEPS.slice(Math.max(0, currentStepIdx + 1)).reduce((s, st) => s + (st.eta || 0), 0)
                    if (remaining <= 0) return null
                    const m = Math.floor(remaining / 60), s = remaining % 60
                    return '~' + (m > 0 ? m + 'm ' : '') + s + 's remaining'
                  })()}
                </span>
              </div>
            )}
          </div>

          <div className={styles.steps}>
            {review && isRunning && (
              <CheckpointGate
                key={review.stage}
                review={review}
                onApprove={handleApprove}
                approving={approving}
              />
            )}
            {isDone && (
              <div className={styles.stepsHint}>Click any step to inspect its output</div>
            )}
            {STEPS.map((step, i) => {
              const isDoneStep  = currentStepIdx > i || isDone
              const isActive    = currentStepIdx === i
              const isSelected  = inspectedStep === step.key
              const isClickable = isDoneStep && !!result

              return (
                <div key={i}>
                  <div
                    className={[
                      styles.stepRow,
                      isActive    ? styles.active       : '',
                      isDoneStep  ? styles.done         : '',
                      isSelected  ? styles.stepSelected : '',
                      isClickable ? styles.stepClickable: '',
                    ].join(' ')}
                    onClick={() => handleStepClick(step.key, i)}
                  >
                    <div className={styles.stepIconWrap}>
                      {isDoneStep
                        ? '\u2713'
                        : isActive
                          ? <span className={styles.spinner}>&#x25CC;</span>
                          : step.icon}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div className={styles.stepLabel}>{step.label}</div>
                      <div className={styles.stepDetail}>
                        {stepMessages[step.key] || (isActive ? 'Working...' : step.desc)}
                      </div>
                    </div>
                    {isClickable && (
                      <div className={styles.stepCaret}>
                        {isSelected ? '\u25B2' : '\u25BC'}
                      </div>
                    )}
                  </div>

                  {isSelected && result && (
                    <StepInspector stepKey={step.key} result={result} />
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {isDone && result && (
          <Results
            result={result}
            setResult={setResult}
            jobId={jobId !== 'sample-demo' ? jobId : null}
            agentConfig={agentConfig}
            weeks={weeks}
            baselineResult={baselineResult}
            onSaveBaseline={() => {
              const tone  = agentConfig.strategy?.tone || 'balanced'
              const segs  = agentConfig.clustering?.n_clusters
              setBaselineResult(result)
              setBaselineLabel(`${tone} tone${segs ? ` · ${segs} segments` : ''}`)
            }}
            baselineLabel={baselineLabel}
          />
        )}

        {isDone && result && (
          <ChatPanel context={result} />
        )}

        {/* ── Run History ── */}
        {history.length > 0 && (
          <div className={styles.historyPanel}>
            <button className={styles.historyToggle} onClick={() => setHistoryOpen(o => !o)}>
              <span>⏱ Run History ({history.length})</span>
              <span style={{ marginLeft: 'auto', fontSize: 10 }}>{historyOpen ? '▲' : '▼'}</span>
            </button>
            {historyOpen && (
              <div className={styles.historyList}>
                {history.map(h => (
                  <div key={h.job_id} className={styles.historyItem}>
                    <div className={styles.historyMeta}>
                      <span className={styles.historyTs}>
                        {h.created_at ? new Date(h.created_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }) : h.job_id}
                      </span>
                      <span className={styles.historySegs}>{h.filename || 'pipeline'} · {h.weeks}w</span>
                    </div>
                    <button
                      className={styles.historyRestore}
                      onClick={async () => {
                        try {
                          const res = await getPipelineResult(h.job_id)
                          setResult(res)
                          setJobId(h.job_id)
                          setStatus('done')
                          setCurrentStepIdx(STEPS.length - 1)
                          setHistoryOpen(false)
                        } catch (e) {
                          alert('Could not restore: ' + e.message)
                        }
                      }}
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Step Inspector
// ─────────────────────────────────────────────────────────────────────────────

function StepInspector({ stepKey, result }) {
  const clusters   = result.clusters      || []
  const personas   = result.personas      || []
  const strategies = result.strategies    || []
  const campaign   = result.campaign_plan || {}

  if (stepKey === 'ingestion') {
    const totalUnits = clusters.reduce((s, c) => s + (c.unit_count || 0), 0)
    const mode = clusters[0]?.centroid?.avg_price > 0 ? 'Unit listings' : 'CRM leads'
    return (
      <InspectorPanel title="Ingestion Agent" subtitle="Parsed, cleaned and validated your dataset">
        <InspectorRow label="Records ingested" value={campaign.total_units_planned ?? totalUnits} />
        <InspectorRow label="Mode detected" value={mode} />
        <InspectorRow label="Segments ready for clustering" value={clusters.length} />
        <InspectorNote>
          The agent normalised all numeric columns (price, area, discount, delivery date), filled missing
          values with sensible defaults, and tagged each record with its data mode so the Clustering Agent
          knows which feature set to apply.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  if (stepKey === 'clustering') {
    return (
      <InspectorPanel title="Clustering Agent" subtitle="Ran K-Means to group units into buyer segments">
        <InspectorRow label="Clusters found" value={clusters.length} />
        <InspectorRow label="Algorithm" value="K-Means with Davies-Bouldin validation" />
        {clusters[0]?.silhouette_score && (
          <InspectorRow label="Silhouette score" value={clusters[0].silhouette_score} />
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {clusters.map((c, i) => (
            <div key={i} style={{
              background: 'var(--bg-card)', border: '1px solid var(--border)',
              padding: '8px 12px', borderRadius: 10, minWidth: 130,
            }}>
              <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--accent)', marginBottom: 2 }}>
                {c.label || `Cluster ${c.id}`}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>{c.unit_count} units</div>
              {c.centroid?.avg_price > 0 && (
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Avg {(c.centroid.avg_price / 1_000_000).toFixed(1)}M EGP
                </div>
              )}
              {c.centroid?.avg_price_psm > 0 && (
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {c.centroid.avg_price_psm.toLocaleString()} EGP/sqm
                </div>
              )}
            </div>
          ))}
        </div>
        <InspectorNote>
          Multiple K values were tested automatically. The best K was chosen by silhouette score and
          Davies-Bouldin index. Each cluster represents a distinct buyer segment differentiated by price
          tier, location, area, view type, and delivery timeline.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  if (stepKey === 'persona') {
    const isLLM = personas.some(p => p.motivations?.length > 0)
    return (
      <InspectorPanel title="Persona Agent" subtitle="Used Claude LLM to profile each cluster as a buyer persona">
        <InspectorRow label="Personas generated" value={personas.length} />
        <InspectorRow label="Generation method" value={isLLM ? 'Claude LLM' : 'Rule-based fallback'} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          {personas.map((p, i) => (
            <div key={i} style={{
              background: 'var(--bg)', border: '1px solid var(--border)',
              padding: '12px 14px', borderRadius: 10, borderLeft: '3px solid var(--accent)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>{p.name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'right' }}>
                  {p.age_range} · {p.income_level}
                </div>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 6 }}>
                {p.description}
              </div>
              {p.budget_range && (
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)' }}>
                  Budget: {p.budget_range}
                </div>
              )}
              {p.messaging_angle && (
                <div style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--text-secondary)', marginTop: 4 }}>
                  "{p.messaging_angle}"
                </div>
              )}
            </div>
          ))}
        </div>
        <InspectorNote>
          Claude received each cluster's centroid statistics: average price, area, location split,
          discount rate, and returned a structured JSON persona including demographics, motivations,
          pain points, preferred channels, and the single most effective messaging angle.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  if (stepKey === 'strategy') {
    const totalBudget = strategies.reduce((s, st) => s + (st.total_budget || 0), 0)
    return (
      <InspectorPanel title="Strategy Agent" subtitle="Ran market research and generated 5-format ad copy per persona">
        <InspectorRow label="Personas covered" value={strategies.length} />
        <InspectorRow label="Ad formats per persona" value="5 (Facebook, Instagram, Video, Email, WhatsApp)" />
        <InspectorRow label="Total budget allocated" value={`${(totalBudget / 1000).toFixed(0)}K EGP`} />
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
            Budget per persona
          </div>
          {strategies.map((s, i) => (
            <div key={i} style={{
              background: 'var(--bg-card)', border: '1px solid var(--border)',
              padding: '10px 12px', borderRadius: 10, marginBottom: 6,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8,
            }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>{s.persona_name}</div>
              <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--text-secondary)' }}>
                <span>{s.total_budget?.toLocaleString()} EGP</span>
                <span>{s.est_leads} est. leads</span>
                <span style={{ color: 'var(--text-muted)' }}>{(s.channels || []).slice(0, 2).join(' · ')}</span>
              </div>
            </div>
          ))}
        </div>
        <InspectorNote>
          For each persona the agent determined the market location, pulled demand trend and competitor
          data, allocated budget across channels by effectiveness weight, then called Claude to write
          targeted copy for all 5 ad formats.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  if (stepKey === 'campaign') {
    const summary = campaign.executive_summary || {}
    const phases  = campaign.phases || []
    return (
      <InspectorPanel title="Campaign Planning Agent" subtitle="Built a full week-by-week plan with LLM executive summary">
        <InspectorRow label="Campaign duration" value={`${campaign.total_weeks} weeks`} />
        <InspectorRow label="Phases" value={phases.map(p => p.phase).join(' \u2192 ')} />
        <InspectorRow label="Est. total leads" value={(campaign.total_est_leads || 0).toLocaleString()} />
        <InspectorRow label="Priority units ranked" value={campaign.total_units_planned} />
        {summary.headline && (
          <div style={{
            background: 'var(--bg-dark-panel)', color: 'var(--text-on-dark)',
            padding: '14px 16px', borderRadius: 10, marginTop: 14,
          }}>
            <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 15, letterSpacing: '0.1em', color: 'var(--text-muted)', marginBottom: 6 }}>
              {summary.headline}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-on-dark)', lineHeight: 1.6 }}>
              {summary.overview}
            </div>
          </div>
        )}
        {summary.success_metrics?.length > 0 && (
          <div style={{ marginTop: 12 }}>
            {summary.success_metrics.map((m, i) => (
              <div key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                &#x25C6; {m}
              </div>
            ))}
          </div>
        )}
        <InspectorNote>
          Units were scored by attractiveness (price/sqm, view, quality, discount, location) and
          distributed across weeks by funnel phase. Each week includes a theme, creative brief, action
          items, and per-persona channel tactics. The executive summary was written by Claude.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  if (stepKey === 'report') {
    return (
      <InspectorPanel title="Report Agent" subtitle="Compiled all agent outputs into a downloadable PDF">
        <InspectorRow label="Report sections" value="7 (Cover, Executive Summary, Clustering, Personas, Strategy, Campaign, Content, Analytics)" />
        <InspectorRow label="Format" value="A4 PDF with branded cover, tables, and teal accent design" />
        <InspectorRow label="Download" value="Use the Download PDF Report button above the pipeline steps" />
        <InspectorNote>
          The Report Agent collects the full output from all 8 upstream agents and compiles it into a
          professional branded PDF. Includes a cover page, executive summary, cluster analysis tables,
          persona cards, strategy breakdowns, week-by-week campaign plan, content samples, and the full
          analytics and ROI comparison. Ready to share with clients or present at a demo.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  if (stepKey === 'content') {
    const lib = result.content || {}
    const items = lib.content_library || []
    const first = items[0] || {}
    const phases = lib.phases_covered || []
    return (
      <InspectorPanel title="Content Agent" subtitle="Generated phase-aware creative assets and targeting lists">
        <InspectorRow label="Personas covered" value={lib.total_personas ?? items.length} />
        <InspectorRow label="Total assets produced" value={lib.total_assets ?? 'N/A'} />
        <InspectorRow label="Phases covered" value={phases.join(', ') || 'N/A'} />
        <InspectorRow label="Output per persona" value="Phase copy + Video script + 3 WhatsApp msgs + 3 Instagram captions + 4 targeting lists" />
        {first.targeting && first.targeting.facebook && (
          <div style={{ marginTop: 12, padding: '10px 12px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10 }}>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)', marginBottom: 6 }}>
              Sample Facebook interests ({first.persona})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {(first.targeting.facebook.interests || []).slice(0, 6).map((interest) => (
                <span key={interest} className={styles.channelTag}>{interest}</span>
              ))}
            </div>
          </div>
        )}
        <InspectorNote>
          For each persona the agent built platform-specific targeting lists (Facebook interests, Google keywords,
          LinkedIn job filters, TikTok audiences), generated phase-aware ad copy variants, a 60-second video script
          with scene breakdown, a 3-message WhatsApp drip sequence, and 3 Instagram caption variants.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  if (stepKey === 'research') {
    const strategies = result.strategies || []
    const s0 = strategies[0] || {}
    const research = s0.research || {}
    const competitors = research.competitor_analysis || []
    const benchmarks = research.channel_benchmarks || []
    return (
      <InspectorPanel title="Research Agent" subtitle="Ran competitor analysis and channel benchmarks per persona">
        <InspectorRow label="Personas analysed" value={strategies.length} />
        <InspectorRow label="Competitors benchmarked" value={competitors.length} />
        <InspectorRow label="Channels benchmarked" value={benchmarks.length} />
        {competitors.length > 0 && (
          <div style={{ marginTop: 12 }}>
            {competitors.slice(0, 3).map((c, i) => (
              <div key={i} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', padding: '8px 12px', borderRadius: 10, marginBottom: 6, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 12 }}>
                <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{c.competitor}</span>
                {c.their_psm != null && <span style={{ color: 'var(--text-muted)' }}>{c.their_psm.toLocaleString()} EGP/sqm</span>}
                {c.pricing_gap && <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{c.pricing_gap} vs us</span>}
                <span style={{ color: 'var(--text-secondary)' }}>{c.their_weakness || c.positioning}</span>
              </div>
            ))}
          </div>
        )}
        <InspectorNote>
          For each persona the agent matched the market location, pulled competitor pricing from the database,
          calculated our pricing gap, and identified where competitors are weakest so messaging can exploit those gaps.
          Channel benchmarks include avg CPL, CTR, and lead quality ratings.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  if (stepKey === 'analytics') {
    const analytics = result.analytics || {}
    const km = analytics.key_metrics || {}
    const baseline = analytics.baseline_scenario || {}
    const optimized = analytics.optimized_scenario || {}
    return (
      <InspectorPanel title="Analytics Agent" subtitle="Calculated ROI projections and revenue forecast">
        <InspectorRow label="Projected ROI" value={km.projected_roi || 'N/A'} />
        <InspectorRow label="Projected reservations" value={km.projected_reservations || 0} />
        <InspectorRow label="Cost per lead (AI)" value={km.cost_per_lead ? `${km.cost_per_lead.toLocaleString()} EGP` : 'N/A'} />
        <InspectorRow label="Payback period" value={km.payback_period || km.payback_weeks || 'N/A'} />
        {baseline.leads && optimized.leads && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
            {[['Leads', baseline.leads, optimized.leads], ['Site Visits', baseline.site_visits, optimized.site_visits], ['Reservations', baseline.reservations, optimized.reservations]].map(([label, b, o]) => (
              <div key={label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', padding: '8px 12px', borderRadius: 10, gridColumn: label === 'Reservations' ? '1/-1' : undefined }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Baseline: {b}</span>
                  <span style={{ color: 'var(--accent)', fontWeight: 700 }}>AI: {o}</span>
                </div>
              </div>
            ))}
          </div>
        )}
        <InspectorNote>
          The agent applied AI uplift multipliers to baseline marketing benchmarks to project the incremental
          value of persona targeting. Revenue is calculated as 2.5% commission on projected sales at average unit price.
        </InspectorNote>
      </InspectorPanel>
    )
  }

  return null
}

function InspectorPanel({ title, subtitle, children }) {
  return (
    <div className={styles.inspectorPanel}>
      <div className={styles.inspectorTitle}>{title}</div>
      <div className={styles.inspectorSubtitle}>{subtitle}</div>
      <div className={styles.inspectorBody}>{children}</div>
    </div>
  )
}

function InspectorRow({ label, value }) {
  return (
    <div className={styles.inspectorRow}>
      <span className={styles.inspectorRowLabel}>{label}</span>
      <span className={styles.inspectorRowValue}>{String(value ?? '\u2014')}</span>
    </div>
  )
}

function InspectorNote({ children }) {
  return <div className={styles.inspectorNote}>{children}</div>
}

// ─────────────────────────────────────────────────────────────────────────────
// Results
// ─────────────────────────────────────────────────────────────────────────────

function Results({ result, setResult, jobId, agentConfig, weeks, baselineResult, onSaveBaseline, baselineLabel }) {
  const [activeTab, setActiveTab]         = useState('overview')
  const [expandedWeek, setExpandedWeek]   = useState(null)
  const [activePersona, setActivePersona] = useState(0)

  const editor = useResultEditor(result, setResult, jobId)
  useEffect(() => { editor.loadOriginal() }, [])   // warm the pristine draft for revert badges

  const exportCampaignCSV = (weeklyPlan) => {
    const rows = weeklyPlan.map(w => ({
      Week: w.week, Phase: w.phase, Theme: w.theme,
      Creative_Brief: w.creative_brief,
      Total_Budget_EGP: w.strategies?.reduce((s, st) => s + (st.budget || 0), 0) ?? '',
      Est_Leads: w.strategies?.reduce((s, st) => s + parseInt(st.kpi) || 0, 0) ?? '',
    }))
    exportToCSV(rows, 'markestate_campaign_plan.csv')
  }

  const exportAnalyticsCSV = (analytics) => {
    const base = analytics.baseline_scenario  || {}
    const opt  = analytics.optimized_scenario || {}
    const rows = [
      { Metric: 'Total Leads',       Baseline: base.leads,        AI_Optimized: opt.leads,        Uplift: '+' + Math.round(((opt.leads||0)/(base.leads||1)-1)*100) + '%' },
      { Metric: 'Site Visits',       Baseline: base.site_visits,  AI_Optimized: opt.site_visits,  Uplift: '+' + Math.round(((opt.site_visits||0)/(base.site_visits||1)-1)*100) + '%' },
      { Metric: 'Reservations',      Baseline: base.reservations, AI_Optimized: opt.reservations, Uplift: '+' + Math.round(((opt.reservations||0)/(base.reservations||1)-1)*100) + '%' },
      { Metric: 'Sales',             Baseline: base.sales,        AI_Optimized: opt.sales,        Uplift: '+' + Math.round(((opt.sales||0)/(base.sales||1)-1)*100) + '%' },
      { Metric: 'Cost Per Lead EGP', Baseline: base.cpl,          AI_Optimized: opt.cpl,          Uplift: Math.round(((opt.cpl||0)/(base.cpl||1)-1)*100) + '%' },
      { Metric: 'Projected Revenue EGP', Baseline: base.projected_revenue, AI_Optimized: opt.projected_revenue, Uplift: '+' + Math.round(((opt.projected_revenue||0)/(base.projected_revenue||1)-1)*100) + '%' },
      { Metric: 'ROI %',             Baseline: base.roi_pct,      AI_Optimized: opt.roi_pct,      Uplift: '+' + ((opt.roi_pct||0) - (base.roi_pct||0)) + 'pp' },
    ]
    exportToCSV(rows, 'markestate_analytics.csv')
  }

  const clusters      = result.clusters        || []
  const personas      = result.personas        || []
  const strategies    = result.strategies      || []
  const leadScores    = result.lead_scores     || []
  const campaign      = result.campaign_plan   || {}
  const adLibrary     = campaign.ad_library    || []
  const weeklyPlan    = campaign.weekly_plan   || []
  const summary       = campaign.executive_summary || {}
  const phases        = campaign.phases        || []
  const analytics     = result.analytics       || {}
  const contentLib    = result.content         || {}
  const emailSeqs     = result.email_sequences || []

  // Live totals follow user budget overrides (header cards, exports)
  const liveBudget = strategies.reduce((s, x) => s + (x.total_budget || 0), 0)
  const liveLeads  = strategies.reduce((s, x) => s + (x.est_leads  || 0), 0)

  // Calendar editing: every change renumbers weeks and persists
  const updateWeeks = (newWeeks) =>
    editor.updateAt(['campaign_plan', 'weekly_plan'], newWeeks.map((w, i) => ({ ...w, week: i + 1 })))

  const moveWeek = (i, dir) => {
    const j = i + dir
    if (j < 0 || j >= weeklyPlan.length) return
    const arr = [...weeklyPlan]
    const [w] = arr.splice(i, 1)
    arr.splice(j, 0, w)
    updateWeeks(arr)
    setExpandedWeek(null)
  }

  const editWeek = (i, patch) =>
    updateWeeks(weeklyPlan.map((w, wi) => (wi === i ? { ...w, ...patch } : w)))

  // ── Export everything: PDF + copy.csv + targeting.csv + budget.csv in one zip ──
  const [zipping, setZipping] = useState(false)
  const exportEverything = async () => {
    setZipping(true)
    try {
      const zip = new JSZip()
      const toCsv = rows => {
        if (!rows.length) return ''
        const headers = Object.keys(rows[0])
        const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`
        return [headers.join(','), ...rows.map(r => headers.map(h => esc(r[h])).join(','))].join('\n')
      }
      zip.file('copy.csv', toCsv(buildCopyRows(result)))
      zip.file('targeting.csv', toCsv(buildTargetingRows(result)))
      zip.file('budget.csv', toCsv(buildBudgetRows(result)))
      if (jobId) {
        try { zip.file('campaign_report.pdf', await fetchReportBlob(jobId)) } catch { /* PDF optional */ }
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href = url; a.download = 'markestate_plan.zip'
      document.body.appendChild(a); a.click(); a.remove()
      URL.revokeObjectURL(url)
    } finally {
      setZipping(false)
    }
  }

  // ── Copy-only regeneration (uses edited project brief, keeps budgets/scores/calendar) ──
  const [regen, setRegen] = useState(null)
  const regenPollRef = useRef(null)
  useEffect(() => () => clearInterval(regenPollRef.current), [])
  const startRegenerate = async () => {
    if (!jobId) return
    try {
      await regenerateCopy(jobId, result.project_brief || {})
      setRegen({ status: 'queued', current_step: -1, step_message: 'Regeneration queued…' })
      regenPollRef.current = setInterval(async () => {
        try {
          const s = await getRegenerateStatus(jobId)
          setRegen(s)
          if (s.status === 'completed') {
            clearInterval(regenPollRef.current)
            const fresh = await getPipelineResult(jobId)
            setResult(fresh)
            setRegen(null)
          }
          if (s.status === 'failed') clearInterval(regenPollRef.current)
        } catch {
          clearInterval(regenPollRef.current)
          setRegen(null)
        }
      }, 1200)
    } catch (e) {
      setRegen({ status: 'failed', message: e.message })
    }
  }

  const insightsBlock = result.insights || {}

  // Simple view shows the six tabs a marketer acts on; advanced reveals all.
  const [simpleView, setSimpleView] = useState(() => localStorage.getItem('mk_simple_view') !== 'false')
  const toggleSimple = () => {
    const next = !simpleView
    setSimpleView(next)
    localStorage.setItem('mk_simple_view', String(next))
    if (next && !SIMPLE_TABS.includes(activeTab)) setActiveTab('overview')
  }

  const allTabs = [
    { key: 'overview',   label: '\u2460 Buyer Segments & Personas' },
    { key: 'insights',   label: '\u2691 Insights' },
    { key: 'scoring',    label: '\u2461 Lead Scores' },
    { key: 'strategy',   label: '\u2462 Budget & Strategy' },
    { key: 'campaign',   label: '\u2463 Campaign Calendar' },
    { key: 'adlibrary',  label: '\u2464 Ready-Made Ads' },
    { key: 'research',   label: '\u2465 Research' },
    { key: 'content',    label: '\u2466 Content & Targeting' },
    { key: 'email',      label: '\u2467 Email Sequences' },
    { key: 'analytics',  label: '\u2468 Analytics & ROI' },
    ...(baselineResult ? [{ key: 'compare', label: '\u2696 Compare' }] : []),
  ]
  const tabs = simpleView ? allTabs.filter(t => SIMPLE_TABS.includes(t.key)) : allTabs

  return (
    <div className={styles.results}>
      <div className={styles.resultsHeader}>
        <div className={styles.resultsDot} />
        <span className={styles.resultsTitle}>Pipeline Complete, Campaign Ready</span>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 11, marginRight: 10, color: editor.saveState === 'error' ? '#F87171' : 'var(--text-muted)' }}>
          {{ saved: '✓ All changes saved', saving: 'Saving…', error: '⚠ Save failed — retrying on next edit', local: 'Edits local only' }[editor.saveState]}
        </span>
        <button
          style={{ fontSize: 11, padding: '5px 12px', marginRight: 8, background: 'var(--accent)', border: '1px solid var(--accent)', color: '#fff', borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.05em', fontWeight: 700 }}
          onClick={exportEverything}
          disabled={zipping}
          title="Download PDF + copy.csv + targeting.csv + budget.csv as one zip"
        >
          {zipping ? 'Packing…' : '⬇ Export Everything'}
        </button>
        {jobId && (
          <button
            style={{ fontSize: 11, padding: '5px 12px', marginRight: 8, background: 'none', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.05em' }}
            onClick={editor.resetAll}
            title="Discard all edits and restore the AI's original draft"
          >
            ↺ Reset to AI draft
          </button>
        )}
        <button
          style={{ fontSize: 11, padding: '5px 12px', background: 'none', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.05em' }}
          onClick={onSaveBaseline}
          title="Save this result to compare against a future run"
        >
          {baselineResult ? '✓ Baseline Saved' : '⊙ Save as Baseline'}
        </button>
      </div>

      <div className={styles.resultsGrid}>
        {[
          { label: 'Clusters Found',     val: clusters.length,                                        color: 'var(--accent)' },
          { label: 'Personas Generated', val: personas.length,                                        color: 'var(--accent)' },
          { label: 'Campaign Weeks',     val: campaign.total_weeks ?? weeks,                          color: 'var(--gold)' },
          { label: 'Est. Total Leads',   val: liveLeads ? liveLeads.toLocaleString() : (campaign.total_est_leads?.toLocaleString() ?? '\u2014'), color: '#06B6D4' },
          { label: 'Total Budget',       val: liveBudget ? `${(liveBudget / 1000).toFixed(0)}K EGP` : (campaign.total_budget ? `${(campaign.total_budget / 1000).toFixed(0)}K EGP` : '\u2014'), color: '#6366F1' },
          { label: 'Units Planned',      val: campaign.total_units_planned ?? '\u2014',               color: '#8B5CF6' },
        ].map(({ label, val, color }) => (
          <div key={label} className={styles.resultCard} style={{ borderLeftColor: color }}>
            <div className={styles.resultVal}>{String(val)}</div>
            <div className={styles.resultLabel}>{label}</div>
          </div>
        ))}
      </div>

      {jobId && (
        <div style={{ margin: '4px 0 16px', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 16px', background: 'var(--bg-card)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
            Refine the brief, regenerate the copy
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
            Re-runs only the persona/copy steps on your existing segments — budgets (including your overrides), lead scores and the calendar are kept.
          </div>
          <ProjectBrief
            brief={result.project_brief || agentConfig?.project_brief || {}}
            onChange={b => editor.updateAt(['project_brief'], b)}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
            <button
              className="mkBtnPrimary"
              style={{ padding: '8px 18px', fontSize: 12 }}
              onClick={startRegenerate}
              disabled={!!regen && regen.status !== 'failed'}
            >
              ⟳ Regenerate copy with these changes
            </button>
            {regen && (
              <span style={{ fontSize: 12, color: regen.status === 'failed' ? '#F87171' : 'var(--text-muted)' }}>
                {regen.status === 'failed'
                  ? `Failed: ${regen.message || 'unknown error'}`
                  : `${regen.step_message || 'Working…'} (${Math.max(regen.current_step + 1, 0)}/4)`}
              </span>
            )}
          </div>
        </div>
      )}

      <div className={styles.tabNav}>
        {tabs.map(t => (
          <button
            key={t.key}
            className={`${styles.tabBtn} ${activeTab === t.key ? styles.tabBtnActive : ''}`}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
          </button>
        ))}
        <button
          className="mkBtnGhost"
          style={{ marginLeft: 'auto', alignSelf: 'center', whiteSpace: 'nowrap' }}
          onClick={toggleSimple}
          title={simpleView ? 'Show every output tab, including research and technical detail' : 'Show only the essentials'}
        >
          {simpleView ? `⊞ Show all (${allTabs.length})` : '⊟ Simple view'}
        </button>
      </div>

      <div key={activeTab} className={styles.tabPane}>
      {activeTab === 'overview' && (
        <div>
          <SoWhat>Use these {clusters.length} segments as your campaign skeleton — create one ad set per segment in Meta/Google. The persona cards below tell your designers exactly who each ad is talking to.</SoWhat>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <button className={styles.exportBtn} onClick={() => {
              const rows = personas.map((p, i) => ({
                Persona: p.name, Demographics: p.demographics, Budget_EGP: p.budget_range,
                Channels: (p.preferred_channels || []).join(', '), Motivations: (p.motivations || []).join('; '),
              }))
              exportToCSV(rows, 'markestate_personas.csv')
            }}>↓ Export Personas CSV</button>
          </div>
          <SectionHeading>AI Unit Clustering: {clusters.length} Segments Found</SectionHeading>
          <div className={styles.clusterGrid}>
            {clusters.map((c, i) => (
              <div key={i} className={styles.clusterCard}>
                <div className={styles.clusterLabel}>{c.label || `Cluster ${c.id}`}</div>
                <div className={styles.clusterStat}>{c.unit_count} units</div>
                {c.centroid?.avg_price > 0 && (
                  <div className={styles.clusterDetail}>Avg price: {(c.centroid.avg_price / 1_000_000).toFixed(1)}M EGP</div>
                )}
                {c.centroid?.avg_price_psm > 0 && (
                  <div className={styles.clusterDetail}>{c.centroid.avg_price_psm.toLocaleString()} EGP/sqm</div>
                )}
              </div>
            ))}
          </div>

          <SectionHeading>Persona Generation: Each Cluster Gets an LLM Buyer Profile</SectionHeading>
          <div className={styles.personaAvatarGrid}>
            {personas.map((p, i) => {
              const colors  = ['#2563EB','#10B981','#06B6D4','#6366F1']
              const icons   = ['◆','⬡','◎','▣']
              const color   = colors[i % colors.length]
              return (
                <div key={i} className={styles.personaAvatarCard} style={{ borderTopColor: color }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div className={styles.personaAvatar} style={{ background: color }}>
                      {icons[i % icons.length]}
                    </div>
                    <div>
                      <div className={styles.personaName}>{p.name}</div>
                      <div className={styles.personaAge}>{p.income_level}</div>
                    </div>
                  </div>
                  {p.messaging_angle && (
                    <div className={styles.personaQuote}>"{p.messaging_angle}"</div>
                  )}
                  <div className={styles.personaDemoGrid}>
                    {p.age_range && (
                      <div className={styles.personaDemoGridItem}>
                        <div className={styles.personaDemoLabel}>Age Range</div>
                        <div className={styles.personaDemoVal}>{p.age_range}</div>
                      </div>
                    )}
                    {p.budget_range && (
                      <div className={styles.personaDemoGridItem}>
                        <div className={styles.personaDemoLabel}>Budget</div>
                        <div className={styles.personaDemoVal}>{p.budget_range}</div>
                      </div>
                    )}
                  </div>
                  {p.motivations?.length > 0 && (
                    <div className={styles.personaMotivations}>
                      {p.motivations.slice(0, 3).map(m => (
                        <span key={m} className={styles.motivationTag}>✓ {m}</span>
                      ))}
                    </div>
                  )}
                  {p.description && (
                    <div className={styles.personaDesc} style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>{p.description}</div>
                  )}
                  {p.preferred_channels && (
                    <div className={styles.personaChannels}>
                      {p.preferred_channels.slice(0, 3).map(c => (
                        <span key={c} className={styles.channelTag}>{c}</span>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {activeTab === 'strategy' && (
        <div>
          <SoWhat>Set each channel's budget below (the numbers are editable — totals and lead estimates follow live). Then export budget.csv and copy each row into the matching ad platform's campaign budget.</SoWhat>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <button className={styles.exportBtn} onClick={() => exportToCSV(buildBudgetRows(result), 'budget.csv')}>↓ Export budget.csv</button>
          </div>
          <SectionHeading>AI-Driven Market Research &amp; Strategy</SectionHeading>
          <div className={styles.personaSwitcher}>
            {strategies.map((s, i) => (
              <button
                key={i}
                className={`${styles.personaTab} ${activePersona === i ? styles.personaTabActive : ''}`}
                onClick={() => setActivePersona(i)}
              >
                {s.persona_name}
              </button>
            ))}
          </div>
          {strategies[activePersona] && (
            <StrategyDetail strategy={strategies[activePersona]} idx={activePersona}
                            onEdit={editor.updateAt} originalAt={editor.originalAt} />
          )}
        </div>
      )}

      {activeTab === 'campaign' && (
        <div>
          <SoWhat>This is your week-by-week to-do list. Reorder weeks (▲▼) to match your launch date, edit themes and weekly budgets in place, then export the calendar CSV to brief your team.</SoWhat>
          {summary.headline && (
            <div className={styles.execSummary}>
              <div className={styles.execHeadline}>{summary.headline}</div>
              <p className={styles.execOverview}>{summary.overview}</p>
              {summary.key_insight && (
                <div className={styles.execInsight}>
                  <span className={styles.execInsightLabel}>Key Insight</span>
                  {summary.key_insight}
                </div>
              )}
              <div className={styles.execMeta}>
                {summary.recommended_budget_split && (
                  <div className={styles.execMetaItem}><strong>Budget Split:</strong> {summary.recommended_budget_split}</div>
                )}
                {summary.risk_mitigation && (
                  <div className={styles.execMetaItem}><strong>Risk:</strong> {summary.risk_mitigation}</div>
                )}
              </div>
              {summary.success_metrics?.length > 0 && (
                <div className={styles.successMetrics}>
                  {summary.success_metrics.map((m, i) => (
                    <div key={i} className={styles.successMetric}>&#x25C6; {m}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <SectionHeading>Campaign Phases</SectionHeading>
          <div className={styles.phaseRow}>
            {phases.map((p, i) => (
              <div key={i} className={styles.phaseCard}>
                <div className={styles.phaseName}>{p.phase}</div>
                <div className={styles.phaseWeeks}>Weeks {p.weeks.join(', ')}</div>
                <div className={styles.phaseGoal}>{p.goal}</div>
                <div className={styles.phaseChannels}>
                  {p.channels?.slice(0, 3).map(c => <span key={c} className={styles.channelTag}>{c}</span>)}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 28, marginBottom: 0 }}>
            <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 18, letterSpacing: '0.1em', color: 'var(--accent)', paddingBottom: 8, borderBottom: '1px solid var(--border)', flex: 1 }}>Campaign Calendar</div>
            <button className={styles.exportBtn} style={{ marginLeft: 12, marginBottom: 8 }} onClick={() => exportCampaignCSV(weeklyPlan)}>↓ Export to CSV</button>
          </div>
          <CampaignCalendar weeklyPlan={weeklyPlan} phases={phases} onSelectWeek={i => setExpandedWeek(expandedWeek === i ? null : i)} />
          <div className={styles.weekList}>
            {weeklyPlan.map((week, i) => (
              <div key={i} className={styles.weekItem}>
                <div className={styles.weekHeader} onClick={() => setExpandedWeek(expandedWeek === i ? null : i)}>
                  <div className={styles.weekHeaderLeft}>
                    <span className={styles.weekNum}>Week {week.week}</span>
                    <span className={styles.weekPhase}>{week.phase}</span>
                    <span className={styles.weekTheme}>{week.theme}</span>
                  </div>
                  <span style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <button className="mkBtnGhost" disabled={i === 0} title="Move week earlier"
                            onClick={e => { e.stopPropagation(); moveWeek(i, -1) }}>\u25B2</button>
                    <button className="mkBtnGhost" disabled={i === weeklyPlan.length - 1} title="Move week later"
                            onClick={e => { e.stopPropagation(); moveWeek(i, 1) }}>\u25BC</button>
                    <span className={styles.weekChevron} style={{ marginLeft: 8 }}>{expandedWeek === i ? '\u25B2' : '\u25BC'}</span>
                  </span>
                </div>
                {expandedWeek === i && (
                  <div className={styles.weekBody}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
                      <span className={styles.weekBriefLabel}>Theme:</span>
                      <input
                        className="mkTextInput" style={{ flex: 1, maxWidth: 420 }}
                        value={week.theme || ''}
                        onChange={e => editWeek(i, { theme: e.target.value })}
                      />
                    </div>
                    <div className={styles.weekBriefRow}>
                      <span className={styles.weekBriefLabel}>Creative Brief:</span>
                      <span className={styles.weekBriefText}>{week.creative_brief}</span>
                    </div>
                    {week.action_items?.length > 0 && (
                      <div className={styles.weekActions}>
                        <div className={styles.weekActionsLabel}>Action Items</div>
                        {week.action_items.map((a, j) => (
                          <div key={j} className={styles.weekAction}>&#x2611; {a}</div>
                        ))}
                      </div>
                    )}
                    <div className={styles.weekPersonas}>
                      {week.strategies.map((s, j) => (
                        <div key={j} className={styles.weekPersonaRow}>
                          <div className={styles.weekPersonaName}>{s.persona}</div>
                          <div className={styles.weekPersonaDetail}>
                            <input
                              type="number" className="mkNumInput" min={0} step={1000}
                              value={s.budget} title="Week budget for this persona (EGP)"
                              onChange={e => {
                                const ws = week.strategies.map((x, xj) =>
                                  xj === j ? { ...x, budget: Math.max(0, +e.target.value || 0) } : x)
                                editWeek(i, { strategies: ws })
                              }}
                            />
                            <span className={styles.weekPersonaKpi}>{s.kpi}</span>
                          </div>
                          <div className={styles.weekPersonaChannels}>
                            {s.channels.map((c, cj) => (
                              <span key={c} className={styles.channelTag} title="Click to remove"
                                    style={{ cursor: 'pointer' }}
                                    onClick={() => {
                                      const ws = week.strategies.map((x, xj) =>
                                        xj === j ? { ...x, channels: x.channels.filter((_, k) => k !== cj) } : x)
                                      editWeek(i, { strategies: ws })
                                    }}>{c} ×</span>
                            ))}
                            <input
                              className="mkTextInput" placeholder="+ channel" style={{ width: 90, fontSize: 11 }}
                              onKeyDown={e => {
                                if (e.key === 'Enter' && e.target.value.trim()) {
                                  const ws = week.strategies.map((x, xj) =>
                                    xj === j ? { ...x, channels: [...x.channels, e.target.value.trim()] } : x)
                                  editWeek(i, { strategies: ws })
                                  e.target.value = ''
                                }
                              }}
                            />
                          </div>
                          <div className={styles.weekPersonaObjective}>{s.objective}</div>
                          <div className={styles.weekPersonaCopyNote}>\u2192 {s.ad_copy_note}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'adlibrary' && (
        <div>
          <SoWhat>Copy any ad text with one click — or hit Edit and rewrite it first — then paste it straight into Meta Ads Manager / Google Ads when creating the ad. Your edits flow into the PDF and copy.csv automatically.</SoWhat>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <button className={styles.exportBtn} onClick={() => exportToCSV(buildCopyRows(result), 'copy.csv')}>↓ Export copy.csv</button>
          </div>
          <SectionHeading>Ad Library: Full Creative Assets per Persona</SectionHeading>
          <div className={styles.personaSwitcher}>
            {adLibrary.map((ad, i) => (
              <button
                key={i}
                className={`${styles.personaTab} ${activePersona === i ? styles.personaTabActive : ''}`}
                onClick={() => setActivePersona(i)}
              >
                {ad.persona}
              </button>
            ))}
          </div>
          {adLibrary[activePersona] && (
            <AdLibraryDetail
              ad={adLibrary[activePersona]}
              basePath={['campaign_plan', 'ad_library', activePersona]}
              originalAt={editor.originalAt}
              onEdit={(path, v) => {
                editor.updateAt(path, v)
                // keep the source strategy.content in sync so the PDF reflects the edit
                const key  = path[path.length - 1]
                const sIdx = strategies.findIndex(s => s.persona_name === adLibrary[activePersona].persona)
                if (sIdx >= 0) editor.updateAt(['strategies', sIdx, 'content', key], v)
              }}
            />
          )}
        </div>
      )}

      {activeTab === 'content' && (
        <div>
          <SoWhat>Paste targeting.csv into Meta Ads Manager → Audiences → create one saved audience per segment. Load the Google keyword rows into a new Search campaign, and the negative keywords into its exclusion list to stop wasted spend.</SoWhat>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 8 }}>
            <button className={styles.exportBtn} onClick={() => exportToCSV(buildTargetingRows(result), 'targeting.csv')}>↓ Export targeting.csv</button>
            <button className={styles.exportBtn} onClick={() => exportToCSV(buildCopyRows(result), 'copy.csv')}>↓ Export copy.csv</button>
          </div>
          <SectionHeading>Content Agent: Creative Assets and Targeting Lists</SectionHeading>
          <div className={styles.personaSwitcher}>
            {(contentLib.content_library || []).map((c, i) => (
              <button key={i}
                className={`${styles.personaTab} ${activePersona === i ? styles.personaTabActive : ''}`}
                onClick={() => setActivePersona(i)}
              >{c.persona}</button>
            ))}
          </div>
          {(contentLib.content_library || [])[activePersona] && (
            <ContentDetail content={(contentLib.content_library || [])[activePersona]}
                           basePath={['content', 'content_library', activePersona]}
                           onEdit={editor.updateAt} originalAt={editor.originalAt} />
          )}
        </div>
      )}

      {activeTab === 'research' && (
        <div>
          <SoWhat>Use each competitor's weakness as a sales objection answer ("here's where we beat {strategies[activePersona]?.research?.competitor_analysis?.[0]?.competitor || 'the competition'}"), and the channel benchmarks to sanity-check any agency quote you receive.</SoWhat>
          <SectionHeading>Research Intelligence: Competitor Analysis and Channel Benchmarks</SectionHeading>
          <div className={styles.personaSwitcher}>
            {strategies.map((s, i) => (
              <button
                key={i}
                className={`${styles.personaTab} ${activePersona === i ? styles.personaTabActive : ''}`}
                onClick={() => setActivePersona(i)}
              >
                {s.persona_name}
              </button>
            ))}
          </div>
          {strategies[activePersona] && <ResearchDetail strategy={strategies[activePersona]} />}
        </div>
      )}

      {activeTab === 'insights' && (
        <div>
          <SoWhat>Read top to bottom — every card is one decision. Apply budget findings in the Strategy tab, stress-test reallocations in the Simulation tab, and use pricing findings to brief your copywriter.</SoWhat>
          <SectionHeading>Data Insights — computed from your portfolio, not guessed</SectionHeading>
          {insightsBlock.narrative && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderLeft: '3px solid var(--accent)', padding: '14px 18px', borderRadius: 10, marginBottom: 18, fontSize: 13.5, lineHeight: 1.7, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', color: 'var(--accent)', marginBottom: 6, fontStyle: 'normal' }}>EXECUTIVE BRIEF (AI)</div>
              {insightsBlock.narrative}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 12 }}>
            {(insightsBlock.insights || []).map((ins, i) => {
              const sev = {
                warning:     { color: '#F59E0B', bg: 'rgba(245,158,11,0.07)', icon: '⚠', label: 'RISK' },
                opportunity: { color: 'var(--accent)', bg: 'var(--accent-dim)', icon: '◆', label: 'OPPORTUNITY' },
                info:        { color: 'var(--accent)', bg: 'var(--accent-dim)', icon: 'ℹ', label: 'NOTE' },
              }[ins.severity] || { color: 'var(--text-muted)', bg: 'var(--bg-card)', icon: '·', label: 'NOTE' }
              return (
                <div key={i} style={{ background: sev.bg, border: '1px solid var(--border)', borderTop: `3px solid ${sev.color}`, borderRadius: 10, padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span style={{ color: sev.color, fontWeight: 800, fontSize: 13 }}>{sev.icon}</span>
                    <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.1em', color: sev.color }}>{sev.label}</span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>{ins.title}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: 10 }}>{ins.finding}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.5, borderTop: '1px dashed var(--border)', paddingTop: 8 }}>
                    <strong style={{ color: sev.color }}>→ Do this:</strong> {ins.action}
                  </div>
                </div>
              )
            })}
            {(insightsBlock.insights || []).length === 0 && (
              <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: 20 }}>
                No notable risks or opportunities detected in this portfolio — the budget, pricing and inventory are well balanced.
              </div>
            )}
          </div>
          {insightsBlock.summary && (
            <div style={{ marginTop: 16, fontSize: 11, color: 'var(--text-muted)' }}>
              Basis: {insightsBlock.summary.total_units?.toLocaleString()} units · {insightsBlock.summary.total_budget?.toLocaleString()} EGP budget · ~{insightsBlock.summary.total_leads?.toLocaleString()} est. leads · reservation benchmark {(insightsBlock.summary.reservation_rate_assumption * 100).toFixed(0)}% (editable assumption in the Simulation tab)
            </div>
          )}
        </div>
      )}

      {activeTab === 'scoring' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
            <button className={styles.exportBtn} onClick={() => {
              const rows = leadScores.map(s => ({
                Rank: s.rank, Persona: s.persona, Score: s.score,
                Priority: s.priority, Rationale: s.rationale,
                ...Object.fromEntries(Object.entries(s.breakdown || {}).map(([k, v]) => [k + '_pts', v])),
              }))
              exportToCSV(rows, 'markestate_lead_scores.csv')
            }}>↓ Export Lead Scores CSV</button>
          </div>
          <SoWhat>Spend first on {leadScores[0]?.persona || 'the top-ranked segment'}: call those leads within 24 hours and give that segment the biggest budget share in the Strategy tab.</SoWhat>
          <SectionHeading>Lead Priority Scoring</SectionHeading>
          <LeadScorePanel scores={leadScores} personas={personas} />
        </div>
      )}

      {activeTab === 'compare' && baselineResult && (
        <div>
          <SectionHeading>Comparison: Current vs Baseline ({baselineLabel})</SectionHeading>
          <ComparePanel current={result} baseline={baselineResult} />
        </div>
      )}

      {activeTab === 'email' && (
        <div>
          <SoWhat>Load these 5 emails into your CRM or Mailchimp as a drip that starts the day a lead arrives — subjects and bodies are editable in place, and the day offsets are the send schedule.</SoWhat>
          <SectionHeading>Email Drip Sequences — 5-Email Nurture per Persona</SectionHeading>
          <div className={styles.personaSwitcher}>
            {emailSeqs.map((e, i) => (
              <button key={i} className={`${styles.personaTab} ${activePersona === i ? styles.personaTabActive : ''}`} onClick={() => setActivePersona(i)}>
                {e.persona}
              </button>
            ))}
          </div>
          {emailSeqs[activePersona] && (
            <EmailSequenceDetail seq={emailSeqs[activePersona]}
                                 basePath={['email_sequences', activePersona]}
                                 onEdit={editor.updateAt} originalAt={editor.originalAt} />
          )}
          {emailSeqs.length === 0 && <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: 20 }}>No email sequences available — run the pipeline with an API key connected.</div>}
        </div>
      )}

      {activeTab === 'analytics' && (
        <div>
          <SoWhat>Take the optimized cost-per-lead to your media buyer as the target. If your real CPL is above it after week 2, rebalance budgets — test reallocations in the Simulation tab before spending real money.</SoWhat>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 0 }}>
            <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 18, letterSpacing: '0.1em', color: 'var(--accent)', paddingBottom: 8, borderBottom: '1px solid var(--border)', flex: 1, marginTop: 32 }}>Analytics and ROI: Baseline vs AI-Optimized</div>
            <button className={styles.exportBtn} style={{ marginLeft: 12, marginBottom: 8 }} onClick={() => exportAnalyticsCSV(analytics)}>↓ Export to CSV</button>
          </div>
          <AnalyticsCharts analytics={analytics} strategies={strategies} />
          <AnalyticsDetail analytics={analytics} totalBudget={campaign.total_budget} />
        </div>
      )}
      </div>
    </div>
  )
}

function SectionHeading({ children }) {
  return (
    <div style={{
      fontFamily: "'Bebas Neue', sans-serif", fontSize: 18,
      letterSpacing: '0.1em', color: 'var(--accent)',
      marginTop: 32, marginBottom: 16,
      borderBottom: '1px solid var(--border)', paddingBottom: 8,
    }}>
      {children}
    </div>
  )
}

const SIMPLE_TABS = ['overview', 'insights', 'strategy', 'campaign', 'adlibrary', 'analytics', 'compare']

// ── Human-in-the-loop checkpoint gate ────────────────────────────────────────
function CheckpointGate({ review, onApprove, approving }) {
  const isPersonas = review.stage === 'personas'
  const personas   = review.data?.personas || []
  const clusters   = review.data?.clusters || []
  const strategies = review.data?.strategies || []

  const [pEdits, setPEdits] = useState(() =>
    personas.map(p => ({ name: p.name || '', messaging_angle: p.messaging_angle || '' })))
  const [bEdits, setBEdits] = useState(() =>
    strategies.map(s => ({ ...(s.budget_allocation || {}) })))

  const approve = () => onApprove(isPersonas
    ? { personas: pEdits }
    : { budgets: bEdits.map(a => Object.fromEntries(Object.entries(a).map(([c, v]) => [c, Math.max(0, +v || 0)]))) })

  return (
    <div className={styles.gatePanel}>
      <div className={styles.gateEyebrow}>Human checkpoint · pipeline paused</div>
      <div className={styles.gateTitle}>{isPersonas ? 'ARE THESE YOUR BUYERS?' : 'IS THIS YOUR MONEY SPLIT?'}</div>
      <div className={styles.gateSub}>
        {isPersonas
          ? 'The AI found these segments in your data and drafted a buyer profile for each. Rename them, sharpen the message — your edits flow into every ad, email and budget that follows.'
          : 'This is how the AI wants to spend your budget, weighted by revenue at stake and lead scores. Adjust any number — the calendar, copy and forecasts will be built on what you approve.'}
      </div>

      {isPersonas ? (
        <div className={styles.gateGrid}>
          {personas.map((p, i) => (
            <div key={i} className={styles.gateCard}>
              <div className={styles.gateMeta}>
                {clusters[i]?.label || `Segment ${i + 1}`} · {(clusters[i]?.unit_count ?? '—').toLocaleString?.() || clusters[i]?.unit_count} units · {p.income_level || ''}
              </div>
              <input
                className={styles.gateNameInput}
                value={pEdits[i]?.name || ''}
                onChange={e => setPEdits(prev => prev.map((x, xi) => xi === i ? { ...x, name: e.target.value } : x))}
              />
              <textarea
                className={styles.gateTextArea} rows={2}
                value={pEdits[i]?.messaging_angle || ''}
                onChange={e => setPEdits(prev => prev.map((x, xi) => xi === i ? { ...x, messaging_angle: e.target.value } : x))}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.gateGrid}>
          {strategies.map((s, i) => {
            const total = Object.values(bEdits[i] || {}).reduce((a, b) => a + (+b || 0), 0)
            const leads = Math.floor(total / Math.max(s.avg_cpl || 1000, 1))
            return (
              <div key={i} className={styles.gateCard}>
                <div className={styles.gateMeta}>{s.persona_name}</div>
                {Object.entries(bEdits[i] || {}).map(([ch, amt]) => (
                  <div key={ch} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, opacity: 0.8 }}>{ch}</span>
                    <input
                      type="number" min={0} step={1000} className={styles.gateNumInput} value={amt}
                      onChange={e => setBEdits(prev => prev.map((x, xi) => xi === i ? { ...x, [ch]: e.target.value } : x))}
                    />
                  </div>
                ))}
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: 8, marginTop: 8,
                              display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ fontWeight: 800 }}>{total.toLocaleString()} EGP</span>
                  <span style={{ opacity: 0.65 }}>≈ {leads.toLocaleString()} leads</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <button className={styles.gateApprove} onClick={approve} disabled={approving}>
          {approving ? 'Resuming…' : '✓ Approve & Continue'}
        </button>
        <span style={{ fontSize: 11.5, opacity: 0.55 }}>
          Nothing runs until you approve · auto-continues after 30 minutes
        </span>
      </div>
    </div>
  )
}

function SoWhat({ children }) {
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: 'var(--accent-dim)',
                  border: '1px solid var(--accent-border)', borderLeft: '3px solid var(--accent)',
                  padding: '10px 14px', borderRadius: 8, margin: '0 0 18px', fontSize: 12.5,
                  color: 'var(--text-secondary)', lineHeight: 1.55,
                  animation: 'riseIn 0.45s cubic-bezier(0.22,1,0.36,1) 0.08s both' }}>
      <span style={{ fontWeight: 800, color: 'var(--accent)', whiteSpace: 'nowrap' }}>SO WHAT? →</span>
      <span>{children}</span>
    </div>
  )
}

function StrategyDetail({ strategy, idx, onEdit, originalAt }) {
  const mr  = strategy.market_research || {}
  const msg = strategy.messaging || {}
  return (
    <div className={styles.strategyDetail}>
      <div className={styles.strategySection}>
        <div className={styles.strategySectionTitle}>Market Research: {mr.location}</div>
        <div className={styles.mrGrid}>
          <div className={styles.mrItem} style={{gridColumn:'1/-1'}}><span className={styles.mrLabel}>Inventory Signal</span><span className={styles.mrVal}>{mr.demand_trend}</span></div>
          <div className={styles.mrItem}><span className={styles.mrLabel}>Avg Price/sqm</span><span className={styles.mrVal}>{mr.avg_price_psm?.toLocaleString()} EGP</span></div>
          <div className={styles.mrItem} style={{gridColumn:'1/-1'}}><span className={styles.mrLabel}>Competitive Advantage</span><span className={styles.mrVal}>{mr.competitive_advantage}</span></div>
          <div className={styles.mrItem} style={{gridColumn:'1/-1'}}><span className={styles.mrLabel}>Key Competitors</span><span className={styles.mrVal}>{mr.top_competitors?.join(' · ')}</span></div>
          <div className={styles.mrItem} style={{gridColumn:'1/-1'}}><span className={styles.mrLabel}>Demand Drivers</span><span className={styles.mrVal}>{mr.demand_drivers?.join(' · ')}</span></div>
        </div>
      </div>
      <div className={styles.strategySection}>
        <div className={styles.strategySectionTitle}>Messaging Framework</div>
        <div className={styles.msgGrid}>
          {['emotional', 'rational', 'lifestyle'].map(key => (
            <div key={key} className={styles.msgItem}>
              <div className={styles.msgType}>{key.charAt(0).toUpperCase() + key.slice(1)}</div>
              <EditableText
                value={msg[key]} rows={3}
                original={originalAt?.(['strategies', idx, 'messaging', key])}
                onSave={v => onEdit(['strategies', idx, 'messaging', key], v)}
                render={v => <div className={styles.msgText}>{v}</div>}
              />
            </div>
          ))}
        </div>
      </div>
      <div className={styles.strategySection}>
        <div className={styles.strategySectionTitle}>Channel &amp; Budget — editable</div>
        <div className={styles.budgetRow}>
          <div className={styles.budgetTotal}>
            Total: {strategy.total_budget?.toLocaleString()} EGP · Est. {strategy.est_leads} leads{' '}
            <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 400 }}>
              (estimate at benchmark CPL {Math.round(strategy.avg_cpl || 1000).toLocaleString()} EGP)
            </span>
          </div>
        </div>
        <div className={styles.budgetGrid}>
          {Object.entries(strategy.budget_allocation || {}).map(([ch, amt]) => (
            <div key={ch} className={styles.budgetItem}>
              <span className={styles.budgetCh}>{ch}</span>
              <input
                type="number" className="mkNumInput" min={0} step={1000} value={amt}
                onChange={e => {
                  const alloc = { ...strategy.budget_allocation, [ch]: Math.max(0, +e.target.value || 0) }
                  const total = Object.values(alloc).reduce((s, v) => s + v, 0)
                  const leads = Math.floor(total / Math.max(strategy.avg_cpl || 1000, 1))
                  onEdit(['strategies', idx], { ...strategy, budget_allocation: alloc, total_budget: total, est_leads: leads })
                }}
              />
            </div>
          ))}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
          Change any channel amount — the total, lead estimate, budget.csv and the PDF all follow your numbers.
        </div>
      </div>
    </div>
  )
}


function ResearchDetail({ strategy }) {
  const research    = strategy.research || {}
  const competitors = research.competitor_analysis || []
  const benchmarks  = research.channel_benchmarks  || []
  const timing      = research.timing_windows      || {}
  const narrative   = research.research_narrative  || ''

  return (
    <div className={styles.strategyDetail}>
      {narrative && (
        <div className={styles.strategySection}>
          <div className={styles.strategySectionTitle}>Market Intelligence Narrative</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7, fontStyle: 'italic', borderLeft: '3px solid var(--accent)', paddingLeft: 14 }}>
            {narrative}
          </div>
        </div>
      )}

      <div className={styles.strategySection}>
        <div className={styles.strategySectionTitle}>Competitor Analysis</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {competitors.map((c, i) => (
            <div key={i} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderLeft: `3px solid ${i === 0 ? 'var(--accent)' : 'var(--border-strong)'}`, padding: '12px 14px', borderRadius: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>{c.competitor}</span>
                {c.pricing_gap && <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>{c.pricing_gap} vs our pricing</span>}
                {c.positioning && <span style={{ fontSize: 11, background: 'var(--accent-dim)', color: 'var(--accent-text)', padding: '2px 8px', borderRadius: 10 }}>{c.positioning}</span>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                {c.their_psm != null && <div><span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 2 }}>Their Price/sqm</span><span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{c.their_psm.toLocaleString()} EGP</span></div>}
                {c.our_psm != null && <div><span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 2 }}>Our Price/sqm</span><span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{c.our_psm.toLocaleString()} EGP</span></div>}
                {c.their_strength && <div style={{ gridColumn: '1/-1' }}><span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 2 }}>Their Strength</span><span style={{ color: 'var(--text-secondary)' }}>{c.their_strength}</span></div>}
                <div style={{ gridColumn: '1/-1' }}><span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 2 }}>Their Weakness (our opportunity)</span><span style={{ color: 'var(--text-secondary)' }}>{c.their_weakness}</span></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.strategySection}>
        <div className={styles.strategySectionTitle}>Channel Benchmarks</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
          {benchmarks.map((b, i) => (
            <div key={i} style={{ background: 'var(--bg)', border: '1px solid var(--border)', padding: '12px', borderRadius: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', marginBottom: 8 }}>{b.channel}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-muted)' }}>Avg CPL</span><span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{b.avg_cpl?.toLocaleString()} EGP</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-muted)' }}>Avg CTR</span><span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{b.avg_ctr}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-muted)' }}>Lead Quality</span><span style={{ fontWeight: 600, color: 'var(--accent)' }}>{b.lead_quality}</span></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {Object.keys(timing).length > 0 && (
        <div className={styles.strategySection}>
          <div className={styles.strategySectionTitle}>Optimal Timing Windows</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
            {Object.entries(timing).map(([phase, t]) => (
              <div key={phase} style={{ background: 'var(--bg)', border: '1px solid var(--border)', padding: '12px', borderRadius: 10 }}>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--accent)', marginBottom: 6 }}>{phase}</div>
                <div style={{ fontSize: 12, color: 'var(--text-primary)', fontWeight: 600, marginBottom: 2 }}>{t.best_days}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>{t.best_hours}</div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontStyle: 'italic', lineHeight: 1.4 }}>{t.rationale}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function AnalyticsDetail({ analytics, totalBudget }) {
  if (!analytics || !analytics.baseline_scenario) {
    return <div style={{ color: 'var(--text-muted)', padding: 20, fontSize: 13 }}>Analytics data not available.</div>
  }

  const base     = analytics.baseline_scenario    || {}
  const opt      = analytics.optimized_scenario   || {}
  const uplift   = analytics.uplift               || {}
  const forecast = analytics.revenue_forecast     || {}
  const perP     = analytics.per_persona_metrics  || []
  const km       = analytics.key_metrics          || {}

  const scenarioRows = [
    { label: 'Total Leads',       base: base.leads,         opt: opt.leads },
    { label: 'Site Visits',       base: base.site_visits,   opt: opt.site_visits },
    { label: 'Reservations',      base: base.reservations,  opt: opt.reservations },
    { label: 'Sales',             base: base.sales,         opt: opt.sales },
    { label: 'Cost Per Lead',     base: `${(base.cpl||0).toLocaleString()} EGP`,  opt: `${(opt.cpl||0).toLocaleString()} EGP` },
    { label: 'Conversion Rate',   base: base.conversion_rate, opt: opt.conversion_rate },
    { label: 'Projected Revenue', base: `${((base.projected_revenue||0)/1000).toFixed(0)}K EGP`, opt: `${((opt.projected_revenue||0)/1000).toFixed(0)}K EGP` },
    { label: 'ROI',               base: `${(base.roi_pct||0).toFixed(0)}%`, opt: `${(opt.roi_pct||0).toFixed(0)}%` },
  ]

  const barData = [
    { label: 'Leads',        baseline: base.leads        || 0, optimized: opt.leads        || 0 },
    { label: 'Site Visits',  baseline: base.site_visits  || 0, optimized: opt.site_visits  || 0 },
    { label: 'Reservations', baseline: base.reservations || 0, optimized: opt.reservations || 0 },
    { label: 'Sales',        baseline: base.sales        || 0, optimized: opt.sales        || 0 },
  ]

  return (
    <div className={styles.strategyDetail}>
      {analytics.assumptions_note && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', background: 'var(--bg-card)',
                      border: '1px solid var(--border)', borderLeft: '3px solid var(--accent)',
                      borderRadius: 10, padding: '8px 12px', marginBottom: 16, lineHeight: 1.5 }}>
          &#9432; {analytics.assumptions_note}
        </div>
      )}
      {/* Key metrics row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10, marginBottom: 24 }}>
        {[
          { label: 'Projected ROI',        val: km.projected_roi },
          { label: 'Reservations',         val: km.projected_reservations },
          { label: 'Cost Per Lead',        val: km.cost_per_lead ? `${km.cost_per_lead.toLocaleString()} EGP` : 'N/A' },
          { label: 'Cost Per Reservation', val: km.cost_per_reservation ? `${km.cost_per_reservation.toLocaleString()} EGP` : 'N/A' },
          { label: 'Payback Period',       val: km.payback_period || km.payback_weeks },
        ].map(({ label, val }) => (
          <div key={label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderTop: '3px solid var(--accent)', padding: '14px 16px', borderRadius: 10 }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent)', marginBottom: 4 }}>{val ?? 'N/A'}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Bar chart: Baseline vs AI-Optimized */}
      <BarChart data={barData} title="Baseline vs AI-Optimized — Key Funnel Metrics" />

      {/* Revenue forecast bars */}
      {forecast.base && <ForecastBars forecast={forecast} />}

      {/* Budget simulator */}
      {totalBudget && opt.leads && (
        <BudgetSimulator totalBudget={totalBudget} opt={opt} km={km} />
      )}

      {/* Scenario comparison table */}
      <div className={styles.strategySection}>
        <div className={styles.strategySectionTitle}>Baseline vs AI-Optimized — Full Comparison</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                {['Metric','Baseline','AI-Optimized','Uplift'].map((h, hi) => (
                  <th key={h} style={{ textAlign: hi === 0 ? 'left' : 'right', padding: '8px 12px', borderBottom: '2px solid var(--border)', color: hi === 2 ? 'var(--accent)' : 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scenarioRows.map((row, i) => (
                <tr key={i} style={{ background: i % 2 === 0 ? 'var(--bg-card)' : 'transparent' }}>
                  <td style={{ padding: '9px 12px', color: 'var(--text-primary)', fontWeight: 500 }}>{row.label}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: 'var(--text-muted)' }}>{row.base ?? 'N/A'}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: 'var(--accent)', fontWeight: 700 }}>{row.opt ?? 'N/A'}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: 'var(--accent)', fontSize: 12 }}>
                    {uplift[Object.keys(uplift).find(k => k.toLowerCase().includes(row.label.split(' ')[0].toLowerCase())) || ''] || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-persona breakdown */}
      {perP.length > 0 && (
        <div className={styles.strategySection}>
          <div className={styles.strategySectionTitle}>Per-Persona Performance Projection</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {perP.map((p, i) => (
              <div key={i} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderLeft: '3px solid var(--accent)', padding: '10px 14px', borderRadius: 10, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', minWidth: 150 }}>{p.persona}</span>
                <div style={{ display: 'flex', gap: 20, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                  <span>{(p.budget||0).toLocaleString()} EGP budget</span>
                  <span style={{ color: 'var(--accent)' }}>{p.est_leads} leads</span>
                  <span>{p.est_visits} visits</span>
                  <span style={{ fontWeight: 700, color: 'var(--accent)' }}>{p.est_reservations} reservations</span>
                  <span style={{ color: 'var(--text-muted)' }}>CPL: {(p.cpl||0).toLocaleString()} EGP</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}


function ContentDetail({ content, basePath, onEdit, originalAt }) {
  const [activeSection, setActiveSection] = useState('targeting')
  const [activePhase, setActivePhase]     = useState(0)
  const [activeCaption, setActiveCaption] = useState(0)

  const targeting   = content.targeting         || {}
  const phaseCopy   = content.phase_copy        || []
  const video       = content.video_script      || {}
  const whatsapp    = content.whatsapp_sequence || []
  const captions    = content.instagram_variants|| []

  const sections = [
    { key: 'targeting', label: 'Targeting Lists' },
    { key: 'phase',     label: 'Phase Copy' },
    { key: 'video',     label: 'Video Script' },
    { key: 'whatsapp',  label: 'WhatsApp Sequence' },
    { key: 'instagram', label: 'Instagram Variants' },
  ]

  return (
    <div className={styles.strategyDetail}>
      {/* Section nav */}
      <div className={styles.copyTabRow} style={{ marginBottom: 20 }}>
        {sections.map(s => (
          <button key={s.key}
            className={`${styles.copyTab} ${activeSection === s.key ? styles.copyTabActive : ''}`}
            onClick={() => setActiveSection(s.key)}
          >{s.label}</button>
        ))}
      </div>

      {/* Targeting */}
      {activeSection === 'targeting' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Facebook */}
          <div className={styles.strategySection}>
            <div className={styles.strategySectionTitle}>Facebook & Instagram Targeting</div>
            <div className={styles.mrGrid}>
              <div className={styles.mrItem}><span className={styles.mrLabel}>Age Range</span><span className={styles.mrVal}>{targeting.facebook?.age_range}</span></div>
              <div className={styles.mrItem}><span className={styles.mrLabel}>Lookalike Source</span><span className={styles.mrVal}>{targeting.facebook?.lookalike_source}</span></div>
              <div className={styles.mrItem} style={{ gridColumn: '1/-1' }}>
                <span className={styles.mrLabel}>Interests</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {(targeting.facebook?.interests || []).map(i => <span key={i} className={styles.channelTag}>{i}</span>)}
                </div>
              </div>
              <div className={styles.mrItem} style={{ gridColumn: '1/-1' }}>
                <span className={styles.mrLabel}>Custom Audiences</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {(targeting.facebook?.custom_audiences || []).map(a => <span key={a} className={styles.channelTag}>{a}</span>)}
                </div>
              </div>
            </div>
          </div>

          {/* Google */}
          <div className={styles.strategySection}>
            <div className={styles.strategySectionTitle}>Google Ads Keywords</div>
            <div className={styles.mrGrid}>
              <div className={styles.mrItem}><span className={styles.mrLabel}>Match Strategy</span><span className={styles.mrVal}>{targeting.google?.match_types}</span></div>
              <div className={styles.mrItem} style={{ gridColumn: '1/-1' }}>
                <span className={styles.mrLabel}>Target Keywords</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {(targeting.google?.keywords || []).map(k => <span key={k} className={styles.channelTag}>{k}</span>)}
                </div>
              </div>
              <div className={styles.mrItem} style={{ gridColumn: '1/-1' }}>
                <span className={styles.mrLabel}>Negative Keywords</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {(targeting.google?.negative_kws || []).map(k => <span key={k} style={{ fontSize: 11, background: 'var(--accent-dim)', color: 'var(--accent-text)', padding: '2px 8px', borderRadius: 10 }}>{k}</span>)}
                </div>
              </div>
            </div>
          </div>

          {/* LinkedIn */}
          {targeting.linkedin && (
            <div className={styles.strategySection}>
              <div className={styles.strategySectionTitle}>LinkedIn Filters</div>
              <div className={styles.mrGrid}>
                <div className={styles.mrItem}><span className={styles.mrLabel}>Job Titles</span><span className={styles.mrVal}>{(targeting.linkedin.job_titles || []).join(', ')}</span></div>
                <div className={styles.mrItem}><span className={styles.mrLabel}>Seniority</span><span className={styles.mrVal}>{(targeting.linkedin.seniority || []).join(', ')}</span></div>
                <div className={styles.mrItem} style={{ gridColumn: '1/-1' }}><span className={styles.mrLabel}>Industries</span><span className={styles.mrVal}>{(targeting.linkedin.industries || []).join(', ')}</span></div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Phase copy */}
      {activeSection === 'phase' && (
        <div>
          <div className={styles.personaSwitcher} style={{ marginBottom: 16 }}>
            {phaseCopy.map((p, i) => (
              <button key={i}
                className={`${styles.personaTab} ${activePhase === i ? styles.personaTabActive : ''}`}
                onClick={() => setActivePhase(i)}
              >{p.phase}</button>
            ))}
          </div>
          {phaseCopy[activePhase] && (
            <div className={styles.strategySection}>
              <div className={styles.strategySectionTitle}>{phaseCopy[activePhase].phase} Phase Copy</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <EditableText
                  label="Headline" rows={2}
                  value={phaseCopy[activePhase].headline}
                  original={originalAt?.([...basePath, 'phase_copy', activePhase, 'headline'])}
                  onSave={v => onEdit([...basePath, 'phase_copy', activePhase, 'headline'], v)}
                  render={v => <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--accent)' }}>{v}</div>}
                />
                <EditableText
                  label="Body Copy" rows={4}
                  value={phaseCopy[activePhase].body}
                  original={originalAt?.([...basePath, 'phase_copy', activePhase, 'body'])}
                  onSave={v => onEdit([...basePath, 'phase_copy', activePhase, 'body'], v)}
                />
                <EditableText
                  label="CTA Button" rows={1}
                  value={phaseCopy[activePhase].cta}
                  original={originalAt?.([...basePath, 'phase_copy', activePhase, 'cta'])}
                  onSave={v => onEdit([...basePath, 'phase_copy', activePhase, 'cta'], v)}
                  render={v => <div style={{ display: 'inline-block', marginTop: 2, background: 'var(--accent)', color: '#fff', padding: '8px 20px', borderRadius: 10, fontSize: 12, fontWeight: 700, letterSpacing: '0.06em' }}>{v}</div>}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Video script */}
      {activeSection === 'video' && video.scenes && (
        <div className={styles.strategySection}>
          <div className={styles.strategySectionTitle}>{video.title || 'Video Script'} ({video.duration})</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {video.scenes.map((scene, i) => (
              <div key={i} style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderLeft: '3px solid var(--accent)', padding: '12px 14px', borderRadius: 10 }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 14, color: 'var(--accent)', letterSpacing: '0.1em', minWidth: 30 }}>#{scene.id}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, background: 'var(--accent-dim)', color: 'var(--accent-text)', padding: '2px 8px', borderRadius: 10 }}>{scene.duration}</span>
                </div>
                <div className={styles.mrGrid}>
                  <div className={styles.mrItem} style={{ gridColumn: '1/-1' }}><span className={styles.mrLabel}>Scene</span><span className={styles.mrVal}>{scene.scene}</span></div>
                  <div className={styles.mrItem} style={{ gridColumn: '1/-1' }}>
                    <EditableText
                      label="Voiceover" rows={2}
                      value={scene.vo}
                      original={originalAt?.([...basePath, 'video_script', 'scenes', i, 'vo'])}
                      onSave={v => onEdit([...basePath, 'video_script', 'scenes', i, 'vo'], v)}
                      render={v => <span className={styles.mrVal} style={{ fontStyle: 'italic' }}>{v}</span>}
                    />
                  </div>
                  <div className={styles.mrItem} style={{ gridColumn: '1/-1' }}>
                    <EditableText
                      label="Text on Screen" rows={1}
                      value={scene.text_on_screen}
                      original={originalAt?.([...basePath, 'video_script', 'scenes', i, 'text_on_screen'])}
                      onSave={v => onEdit([...basePath, 'video_script', 'scenes', i, 'text_on_screen'], v)}
                      render={v => <span className={styles.mrVal} style={{ fontWeight: 700, color: 'var(--accent)' }}>{v}</span>}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* WhatsApp sequence */}
      {activeSection === 'whatsapp' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {whatsapp.map((msg, i) => (
            <div key={i} style={{ background: 'var(--bg)', border: '1px solid var(--border)', padding: '14px 16px', borderRadius: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>Message {msg.message_number}: {msg.type}</span>
                <span style={{ fontSize: 11, background: 'var(--accent-dim)', color: 'var(--accent-text)', padding: '2px 8px', borderRadius: 10 }}>{msg.timing}</span>
              </div>
              <EditableText
                value={msg.text} rows={3}
                original={originalAt?.([...basePath, 'whatsapp_sequence', i, 'text'])}
                onSave={v => onEdit([...basePath, 'whatsapp_sequence', i, 'text'], v)}
                render={v => (
                  <div style={{ background: '#25D366', color: '#fff', padding: '12px 14px', borderRadius: '12px 12px 12px 0', fontSize: 13, lineHeight: 1.5, maxWidth: '80%', whiteSpace: 'pre-wrap' }}>
                    {v}
                  </div>
                )}
              />
            </div>
          ))}
        </div>
      )}

      {/* Instagram variants */}
      {activeSection === 'instagram' && (
        <div>
          <div className={styles.personaSwitcher} style={{ marginBottom: 16 }}>
            {captions.map((c, i) => (
              <button key={i}
                className={`${styles.personaTab} ${activeCaption === i ? styles.personaTabActive : ''}`}
                onClick={() => setActiveCaption(i)}
              >{c.variant}</button>
            ))}
          </div>
          {captions[activeCaption] && (
            <div className={styles.strategySection}>
              <div className={styles.strategySectionTitle}>{captions[activeCaption].variant} Caption</div>
              <div className={styles.copyBox} style={{ marginTop: 12 }}>
                <EditableText
                  value={captions[activeCaption].caption} rows={6}
                  original={originalAt?.([...basePath, 'instagram_variants', activeCaption, 'caption'])}
                  onSave={v => onEdit([...basePath, 'instagram_variants', activeCaption, 'caption'], v)}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function AdLibraryDetail({ ad, basePath, onEdit, originalAt }) {
  const [activeCopy, setActiveCopy] = useState('facebook_ad')
  const copyTypes = [
    { key: 'facebook_ad',       label: 'Facebook Ad' },
    { key: 'instagram_caption', label: 'Instagram' },
    { key: 'video_script',      label: 'Video Script' },
    { key: 'email_subject',     label: 'Email Subject' },
    { key: 'whatsapp_message',  label: 'WhatsApp' },
  ]
  return (
    <div className={styles.adLibraryDetail}>
      <div className={styles.adLibraryMeta}>
        <span className={styles.adMetaBudget}>Budget: {ad.total_budget?.toLocaleString()} EGP</span>
        <span className={styles.adMetaLeads}>Est. {ad.est_leads} leads</span>
        <div className={styles.adMetaChannels}>
          {ad.channels?.slice(0, 4).map(c => <span key={c} className={styles.channelTag}>{c}</span>)}
        </div>
      </div>
      <div className={styles.copyTabRow}>
        {copyTypes.map(ct => (
          <button
            key={ct.key}
            className={`${styles.copyTab} ${activeCopy === ct.key ? styles.copyTabActive : ''}`}
            onClick={() => setActiveCopy(ct.key)}
          >
            {ct.label}
          </button>
        ))}
      </div>
      <div className={styles.copyBox}>
        <EditableText
          value={ad[activeCopy] || ''}
          original={originalAt?.([...basePath, activeCopy])}
          onSave={v => onEdit([...basePath, activeCopy], v)}
        />
      </div>
      {ad.messaging && (
        <div className={styles.adMessagingRef}>
          <div className={styles.adMessagingTitle}>Messaging Framework</div>
          <div className={styles.adMessagingRow}><strong>Emotional:</strong> {ad.messaging.emotional}</div>
          <div className={styles.adMessagingRow}><strong>Rational:</strong> {ad.messaging.rational}</div>
          <div className={styles.adMessagingRow}><strong>Lifestyle:</strong> {ad.messaging.lifestyle}</div>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared utility components
// ─────────────────────────────────────────────────────────────────────────────

function ProjectBrief({ brief, onChange }) {
  const [open, setOpen] = useState(false)
  const set  = (key, val) => onChange({ ...brief, [key]: val })
  const filled = Object.values(brief).some(v => v && v.trim())

  return (
    <div className={`${styles.briefPanel} ${filled ? styles.briefFilled : ''}`}>
      <div className={styles.briefHeader} onClick={() => setOpen(o => !o)}>
        <span className={styles.briefHeaderTitle}>Project Brief</span>
        {filled && <span className={styles.briefFilledBadge}>✓ Configured — injected into all Claude prompts</span>}
        {!filled && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Fill in for project-specific AI output</span>}
        <span className={styles.briefChevron}>{open ? '▲' : '▼'}</span>
      </div>

      {open && (
        <div className={styles.briefBody}>
          <p className={styles.briefHint}>
            Every field you fill in gets injected into every Claude prompt — personas, ad copy, video scripts, and the campaign summary will all reference your actual project instead of writing generically.
          </p>
          <div className={styles.briefGrid}>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Developer Name</label>
              <input className={styles.briefInput} placeholder="e.g. Mountain View" value={brief.developer || ''} onChange={e => set('developer', e.target.value)} />
            </div>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Project Name</label>
              <input className={styles.briefInput} placeholder="e.g. Hyde Park" value={brief.project_name || ''} onChange={e => set('project_name', e.target.value)} />
            </div>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Location</label>
              <input className={styles.briefInput} placeholder="e.g. New Cairo / 6th October / North Coast" value={brief.location || ''} onChange={e => set('location', e.target.value)} />
            </div>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Project Type</label>
              <select className={styles.briefSelect} value={brief.project_type || ''} onChange={e => set('project_type', e.target.value)}>
                <option value="">Select type…</option>
                <option value="Residential Compound">Residential Compound</option>
                <option value="Coastal Resort">Coastal Resort</option>
                <option value="Standalone Tower">Standalone Tower</option>
                <option value="Mixed Use">Mixed Use Development</option>
                <option value="Administrative">Administrative Capital Project</option>
              </select>
            </div>
            <div className={`${styles.briefField} ${styles.briefFieldFull}`}>
              <label className={styles.briefLabel}>Key Features & USPs</label>
              <input className={styles.briefInput} placeholder="e.g. sea view, smart home, on-site school, 24/7 security, infinity pool" value={brief.usps || ''} onChange={e => set('usps', e.target.value)} />
            </div>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Payment Plan</label>
              <input className={styles.briefInput} placeholder="e.g. 10% down, 8-year installment" value={brief.payment_plan || ''} onChange={e => set('payment_plan', e.target.value)} />
            </div>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Delivery Timeline</label>
              <input className={styles.briefInput} placeholder="e.g. Q4 2026 / Ready now" value={brief.delivery || ''} onChange={e => set('delivery', e.target.value)} />
            </div>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Starting Price</label>
              <input className={styles.briefInput} placeholder="e.g. 2.5M EGP" value={brief.starting_price || ''} onChange={e => set('starting_price', e.target.value)} />
            </div>
          </div>

          <div style={{ margin: '22px 0 4px', paddingTop: 16, borderTop: '1px dashed var(--border-strong)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--accent-text)' }}>
              Marketing inputs — what only you know
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
              The AI treats these as orders, not suggestions: they shape every ad, email and script it writes.
            </div>
          </div>
          <div className={styles.briefGrid}>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Copy Language</label>
              <select className={styles.briefSelect} value={brief.language || ''} onChange={e => set('language', e.target.value)}>
                <option value="">Let the AI decide per segment</option>
                <option value="english">English only</option>
                <option value="arabic">Arabic (MSA + Egyptian warmth)</option>
                <option value="mix">English + Egyptian Arabic mix</option>
              </select>
            </div>
            <div className={styles.briefField}>
              <label className={styles.briefLabel}>Real Competitors</label>
              <input className={styles.briefInput} placeholder="e.g. Marassi, Hacienda Bay, SODIC East" value={brief.competitors || ''} onChange={e => set('competitors', e.target.value)} />
            </div>
            <div className={`${styles.briefField} ${styles.briefFieldFull}`}>
              <label className={styles.briefLabel}>Brand Voice — how should the copy sound?</label>
              <textarea className={styles.briefInput} rows={2} style={{ resize: 'vertical', lineHeight: 1.5 }}
                placeholder="e.g. warm and family-first, no exclamation marks, confident but never pushy, always mention the developer's 20-year track record"
                value={brief.brand_voice || ''} onChange={e => set('brand_voice', e.target.value)} />
            </div>
            <div className={`${styles.briefField} ${styles.briefFieldFull}`}>
              <label className={styles.briefLabel}>What do you know about your buyers that data can't show?</label>
              <textarea className={styles.briefInput} rows={2} style={{ resize: 'vertical', lineHeight: 1.5 }}
                placeholder="e.g. most of our buyers are Gulf-based Egyptian expats buying for their parents; decisions are made during Ramadan family visits"
                value={brief.audience_notes || ''} onChange={e => set('audience_notes', e.target.value)} />
            </div>
            <div className={`${styles.briefField} ${styles.briefFieldFull}`}>
              <label className={styles.briefLabel}>Never do this (compliance & red lines)</label>
              <textarea className={styles.briefInput} rows={2} style={{ resize: 'vertical', lineHeight: 1.5 }}
                placeholder="e.g. never promise ROI percentages, never show beach renders before permit approval, never mention the old project name"
                value={brief.avoid || ''} onChange={e => set('avoid', e.target.value)} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ActiveConfigBadge({ config }) {
  if (!config) return null
  const parts = []
  const nc = config.clustering?.n_clusters
  const tb = config.strategy?.total_budget
  const tn = config.strategy?.tone
  const fm = config.content?.formats
  const br = config.project_brief
  const briefFilled = br && Object.values(br).some(v => v && v.trim())
  if (nc)                        parts.push(`${nc} segments`)
  if (tb)                        parts.push(`${(tb/1000).toFixed(0)}K EGP budget`)
  if (tn && tn !== 'balanced')   parts.push(`${tn} tone`)
  if (fm && fm.length < 3)       parts.push(`${fm.length} format${fm.length !== 1 ? 's' : ''}`)
  if (briefFilled)               parts.push(`project brief: ${br.project_name || br.developer || 'set'}`)
  if (parts.length === 0) return null
  return (
    <div style={{
      marginTop: 10, padding: '8px 12px',
      background: 'var(--accent-dim)', border: '1px solid var(--accent-border)',
      borderRadius: 10, fontSize: 11, color: 'var(--accent)',
      display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
    }}>
      <span style={{ fontWeight: 700, letterSpacing: '0.06em' }}>⚙ CUSTOM CONFIG:</span>
      {parts.map(p => (
        <span key={p} style={{ background: 'var(--accent-dim)', padding: '2px 8px', borderRadius: 10 }}>{p}</span>
      ))}
    </div>
  )
}

function CopyBtn({ text, style = {} }) {
  const [done, setDone] = useState(false)
  const handle = () => {
    if (!text) return
    navigator.clipboard.writeText(text).then(() => {
      setDone(true)
      setTimeout(() => setDone(false), 1800)
    })
  }
  return (
    <button
      className={`${styles.clipBtn} ${done ? styles.clipBtnDone : ''}`}
      style={style}
      onClick={handle}
    >
      {done ? '✓ Copied' : 'Copy'}
    </button>
  )
}

function BarChart({ data, title }) {
  if (!data || data.length === 0) return null
  const max = Math.max(...data.flatMap(d => [d.baseline || 0, d.optimized || 0])) * 1.15 || 1
  const chartH = 120
  const barW   = 22
  const barGap = 5
  const groupGap = 24
  const groupW   = barW * 2 + barGap
  const leftPad  = 8
  const totalW   = data.length * (groupW + groupGap) + leftPad + 16
  const fmt = v => v >= 1000000 ? `${(v/1000000).toFixed(1)}M` : v >= 1000 ? `${(v/1000).toFixed(0)}K` : String(v)

  return (
    <div className={styles.chartWrap}>
      {title && <div className={styles.chartTitle}>{title}</div>}
      <div style={{ overflowX: 'auto' }}>
        <svg width={totalW} height={chartH + 36} style={{ display: 'block', overflow: 'visible' }}>
          <line x1={leftPad} y1={chartH} x2={totalW - 8} y2={chartH} stroke="var(--border)" strokeWidth={1} />
          {data.map((d, i) => {
            const x  = leftPad + i * (groupW + groupGap)
            const bh = ((d.baseline  || 0) / max) * chartH
            const oh = ((d.optimized || 0) / max) * chartH
            return (
              <g key={i}>
                <rect x={x}             y={chartH - bh} width={barW} height={bh} fill="var(--border-strong)" rx={2} />
                <rect x={x + barW + barGap} y={chartH - oh} width={barW} height={oh} fill="var(--accent)" rx={2} />
                <text x={x + barW / 2}             y={chartH - bh - 5} textAnchor="middle" fontSize={9}  fill="var(--text-muted)">{fmt(d.baseline)}</text>
                <text x={x + barW + barGap + barW / 2} y={chartH - oh - 5} textAnchor="middle" fontSize={9}  fill="var(--accent)">{fmt(d.optimized)}</text>
                <text x={x + groupW / 2}           y={chartH + 18}     textAnchor="middle" fontSize={10} fill="var(--text-muted)">{d.label}</text>
              </g>
            )
          })}
        </svg>
      </div>
      <div style={{ display: 'flex', gap: 16, marginTop: 6 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-muted)' }}>
          <span style={{ width: 10, height: 10, background: 'var(--border-strong)', borderRadius: 2, display: 'inline-block' }} /> Baseline
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-muted)' }}>
          <span style={{ width: 10, height: 10, background: 'var(--accent)', borderRadius: 2, display: 'inline-block' }} /> AI-Optimized
        </span>
      </div>
    </div>
  )
}

function ForecastBars({ forecast }) {
  if (!forecast || !forecast.base) return null
  const vals = [
    { label: 'Conservative', val: forecast.conservative || 0, color: 'var(--border-strong)' },
    { label: 'Base Case',    val: forecast.base         || 0, color: 'var(--accent)' },
    { label: 'Optimistic',   val: forecast.optimistic   || 0, color: 'var(--accent-light)' },
  ]
  const max    = Math.max(...vals.map(v => v.val)) * 1.1 || 1
  const chartH = 90
  const barW   = 44
  const gap    = 32
  const totalW = vals.length * (barW + gap) + 20
  const fmt    = v => v >= 1000000 ? `${(v/1000000).toFixed(1)}M EGP` : `${(v/1000).toFixed(0)}K EGP`

  return (
    <div className={styles.chartWrap}>
      <div className={styles.chartTitle}>Revenue Forecast — {forecast.basis || 'Scenario Comparison'}</div>
      <div style={{ overflowX: 'auto' }}>
        <svg width={totalW} height={chartH + 40} style={{ display: 'block', overflow: 'visible' }}>
          <line x1={0} y1={chartH} x2={totalW} y2={chartH} stroke="var(--border)" strokeWidth={1} />
          {vals.map((v, i) => {
            const x = 10 + i * (barW + gap)
            const h = (v.val / max) * chartH
            return (
              <g key={i}>
                <rect x={x} y={chartH - h} width={barW} height={h} fill={v.color} rx={3} />
                <text x={x + barW / 2} y={chartH - h - 6} textAnchor="middle" fontSize={10} fill="var(--accent)">{fmt(v.val)}</text>
                <text x={x + barW / 2} y={chartH + 18}    textAnchor="middle" fontSize={10} fill="var(--text-muted)">{v.label}</text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

function BudgetSimulator({ totalBudget, opt, km }) {
  const [mult, setMult] = useState(100)
  const ratio = mult / 100
  const adjBudget       = Math.round(totalBudget * ratio)
  const adjLeads        = Math.round((opt.leads        || 0) * Math.pow(ratio, 0.80))
  const adjVisits       = Math.round((opt.site_visits  || 0) * Math.pow(ratio, 0.75))
  const adjReservations = Math.round((opt.reservations || 0) * Math.pow(ratio, 0.70))
  const adjRevenue      = Math.round((opt.projected_revenue || 0) * Math.pow(ratio, 0.68))
  const adjROI          = adjBudget > 0 ? Math.round(((adjRevenue - adjBudget) / adjBudget) * 100) : 0
  const adjCPL          = adjLeads > 0  ? Math.round(adjBudget / adjLeads) : 0
  const fmt             = v => v >= 1000000 ? `${(v/1000000).toFixed(1)}M` : v.toLocaleString()

  return (
    <div className={styles.simulatorWrap}>
      <div className={styles.simulatorTitle}>Budget Simulator</div>
      <div className={styles.simulatorControl}>
        <span className={styles.simulatorSliderLabel}>Total Budget</span>
        <input
          type="range" min={50} max={200} step={5} value={mult}
          onChange={e => setMult(Number(e.target.value))}
          className={styles.simulatorSlider}
        />
        <span className={styles.simulatorSliderVal}>{fmt(adjBudget)} EGP ({mult}%)</span>
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: -6 }}>
        Drag the slider to see how budget changes affect projected outcomes (diminishing returns applied)
      </div>
      <div className={styles.simulatorResults}>
        {[
          { label: 'Est. Leads',        val: adjLeads.toLocaleString() },
          { label: 'Site Visits',       val: adjVisits.toLocaleString() },
          { label: 'Reservations',      val: adjReservations.toLocaleString() },
          { label: 'Projected Revenue', val: `${fmt(adjRevenue)} EGP` },
          { label: 'Projected ROI',     val: `${adjROI}%` },
          { label: 'Cost Per Lead',     val: `${adjCPL.toLocaleString()} EGP` },
        ].map(({ label, val }) => (
          <div key={label} className={styles.simulatorMetric}>
            <div className={styles.simulatorMetricVal}>{val}</div>
            <div className={styles.simulatorMetricLabel}>{label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}


// ─── Lead Score Panel ──────────────────────────────────────────────────────

const PRIORITY_COLORS = { 'HIGH': 'var(--accent)', 'MEDIUM-HIGH': 'var(--accent)', 'MEDIUM': '#FBBF24', 'LOW': '#F87171' }

function LeadScorePanel({ scores }) {
  if (!scores || scores.length === 0)
    return React.createElement('div', { style: { color: 'var(--text-muted)', fontSize: 13, padding: 20 } }, 'Lead scores will appear here after running the pipeline.')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {scores.map((s, i) => {
        const color = PRIORITY_COLORS[s.priority] || 'var(--accent)'
        return (
          <div key={i} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderLeft: '4px solid ' + color, padding: '16px 20px', borderRadius: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 12 }}>
              <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 22, color, minWidth: 40 }}>{'#' + s.rank}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{s.persona}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{s.rationale}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 28, color, lineHeight: 1 }}>{s.score}</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>/ 100</div>
              </div>
              <div style={{ background: color, color: '#fff', padding: '4px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em' }}>{s.priority}</div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {Object.entries(s.breakdown || {}).map(([key, val]) => (
                <div key={key} style={{ background: 'var(--bg-mid)', border: '1px solid var(--border)', padding: '4px 10px', borderRadius: 6, fontSize: 11 }}>
                  <span style={{ color: 'var(--text-muted)', marginRight: 4 }}>{key.replace(/_/g, ' ')}</span>
                  <span style={{ fontWeight: 700, color }}>{val}pt</span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Campaign Calendar Grid ────────────────────────────────────────────────

const CAL_PHASE_COLORS = {
  'Awareness':     { bg: 'var(--accent-dim)',     border: 'var(--accent-border)',  text: 'var(--accent)' },
  'Consideration': { bg: 'rgba(6,182,212,0.14)', border: 'rgba(6,182,212,0.45)', text: '#06B6D4' },
  'Decision':      { bg: 'rgba(16,185,129,0.14)', border: 'rgba(16,185,129,0.45)', text: 'var(--gold)' },
  'Intent':        { bg: 'rgba(99,102,241,0.12)',  border: 'rgba(99,102,241,0.42)',  text: '#6366F1' },
  'Conversion':    { bg: 'rgba(139,92,246,0.14)',  border: 'rgba(139,92,246,0.45)',  text: '#8B5CF6' },
}
const CAL_DEFAULT = { bg: 'var(--bg-mid)', border: 'var(--border)', text: 'var(--text-muted)' }

function CampaignCalendar({ weeklyPlan, onSelectWeek }) {
  if (!weeklyPlan || weeklyPlan.length === 0) return null
  const personaNames = [...new Set(weeklyPlan.flatMap(w => (w.strategies || []).map(s => s.persona)))]
  const fmt = v => v >= 1000000 ? (v/1000000).toFixed(1)+'M' : v >= 1000 ? (v/1000).toFixed(0)+'K' : String(v)
  return (
    <div style={{ overflowX: 'auto', marginBottom: 8 }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 600 }}>
        <thead>
          <tr>
            <th style={{ padding: '8px 12px', textAlign: 'left', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', background: 'var(--bg-mid)', minWidth: 130 }}>Persona</th>
            {weeklyPlan.map((w, i) => {
              const pc = CAL_PHASE_COLORS[w.phase] || CAL_DEFAULT
              return (
                <th key={i} style={{ padding: '6px 4px', textAlign: 'center', fontSize: 10, fontWeight: 700, color: pc.text, borderBottom: '2px solid ' + pc.border, background: pc.bg, cursor: 'pointer', minWidth: 72 }} onClick={() => onSelectWeek(i)}>
                  <div>{'W' + w.week}</div>
                  <div style={{ fontWeight: 400, fontSize: 9, opacity: 0.8 }}>{(w.phase || '').slice(0,4)}</div>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {personaNames.map((persona, pi) => (
            <tr key={pi}>
              <td style={{ padding: '6px 12px', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', borderBottom: '1px solid var(--border)', background: pi % 2 === 0 ? 'var(--bg-card)' : 'transparent', whiteSpace: 'nowrap' }}>{persona}</td>
              {weeklyPlan.map((w, wi) => {
                const entry = (w.strategies || []).find(s => s.persona === persona)
                const pc    = CAL_PHASE_COLORS[w.phase] || CAL_DEFAULT
                return (
                  <td key={wi} style={{ padding: 4, textAlign: 'center', borderBottom: '1px solid var(--border)', background: pi % 2 === 0 ? 'var(--bg-card)' : 'transparent', cursor: entry ? 'pointer' : 'default' }} onClick={() => entry && onSelectWeek(wi)}>
                    {entry ? (
                      <div style={{ background: pc.bg, border: '1px solid ' + pc.border, borderRadius: 6, padding: '4px 6px' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: pc.text }}>{fmt(entry.budget)}</div>
                        <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 1 }}>{(entry.channels||[])[0]||''}</div>
                      </div>
                    ) : <div style={{ fontSize: 16, color: 'var(--text-muted)' }}>·</div>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: 'flex', gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
        {Object.entries(CAL_PHASE_COLORS).map(([phase, pc]) => (
          <span key={phase} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-muted)' }}>
            <span style={{ width: 10, height: 10, background: pc.bg, border: '1px solid ' + pc.border, borderRadius: 6, display: 'inline-block' }} /> {phase}
          </span>
        ))}
        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 4 }}>· Click any cell to expand that week below</span>
      </div>
    </div>
  )
}

// ─── Email Sequence Detail ─────────────────────────────────────────────────

const EMAIL_TYPE_LABELS = {
  'introduction':   'Day 1 — Introduction',
  'value_prop':     'Day 3 — Value Prop',
  'social_proof':   'Day 7 — Social Proof',
  'market_insight': 'Day 14 — Market Insight',
  'urgency_close':  'Day 21 — Urgency Close',
}

function EmailSequenceDetail({ seq, basePath, onEdit, originalAt }) {
  const [activeEmail, setActiveEmail] = useState(0)
  const emails = seq.sequence || []
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
        {emails.map((e, i) => (
          <button key={i} className={[styles.copyTab, activeEmail === i ? styles.copyTabActive : ''].join(' ')} onClick={() => setActiveEmail(i)}>
            {EMAIL_TYPE_LABELS[e.type] || ('Email ' + (i+1))}
          </button>
        ))}
      </div>
      {emails[activeEmail] && (() => {
        const e = emails[activeEmail]
        return (
          <div className={styles.strategySection}>
            <div style={{ marginBottom: 14 }}>
              <EditableText
                label="Subject Line" rows={1}
                value={e.subject}
                original={originalAt?.([...basePath, 'sequence', activeEmail, 'subject'])}
                onSave={v => onEdit([...basePath, 'sequence', activeEmail, 'subject'], v)}
                render={v => <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>{v}</div>}
              />
            </div>
            {e.preview_text && (
              <div style={{ marginBottom: 14 }}>
                <div className={styles.mrLabel}>Inbox Preview Text</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 4 }}>{e.preview_text}</div>
              </div>
            )}
            <div className={styles.copyBox}>
              <EditableText
                label="Email Body" rows={8}
                value={e.body}
                original={originalAt?.([...basePath, 'sequence', activeEmail, 'body'])}
                onSave={v => onEdit([...basePath, 'sequence', activeEmail, 'body'], v)}
                render={v => <pre className={styles.copyText}>{v}</pre>}
              />
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 8 }}>
              <div style={{ background: 'var(--accent)', color: '#fff', padding: '8px 20px', borderRadius: 10, fontSize: 12, fontWeight: 700, letterSpacing: '0.06em' }}>{e.cta_text}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{e.cta_url}</div>
            </div>
          </div>
        )
      })()}
      {seq.recommended_tool && (
        <div style={{ fontSize: 11, color: 'var(--text-muted)', padding: '8px 12px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10 }}>
          Recommended sending tool: <strong>{seq.recommended_tool}</strong>
        </div>
      )}
    </div>
  )
}

// ─── Comparison Panel ──────────────────────────────────────────────────────

function ComparePanel({ current, baseline }) {
  const cA   = current.analytics  || {}
  const bA   = baseline.analytics || {}
  const cKm  = cA.key_metrics || {}
  const bKm  = bA.key_metrics || {}
  const cOpt = cA.optimized_scenario || {}
  const bOpt = bA.optimized_scenario || {}
  const rows = [
    { label: 'Projected ROI',       c: cKm.projected_roi,          b: bKm.projected_roi },
    { label: 'Reservations',        c: cKm.projected_reservations,  b: bKm.projected_reservations },
    { label: 'Total Leads',         c: cOpt.leads,                  b: bOpt.leads },
    { label: 'Cost Per Lead (EGP)', c: cKm.cost_per_lead  ? cKm.cost_per_lead.toLocaleString()  : 'N/A', b: bKm.cost_per_lead  ? bKm.cost_per_lead.toLocaleString()  : 'N/A' },
    { label: 'Proj Revenue (EGP)',  c: cOpt.projected_revenue ? Math.round(cOpt.projected_revenue/1000)+'K' : 'N/A', b: bOpt.projected_revenue ? Math.round(bOpt.projected_revenue/1000)+'K' : 'N/A' },
    { label: 'Personas',            c: (current.personas||[]).length,  b: (baseline.personas||[]).length },
    { label: 'Total Budget (EGP)',  c: current.campaign_plan?.total_budget  ? Math.round(current.campaign_plan.total_budget /1000)+'K' : 'N/A', b: baseline.campaign_plan?.total_budget ? Math.round(baseline.campaign_plan.total_budget/1000)+'K' : 'N/A' },
  ]
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
        {[{ label: 'Current Run', km: cKm, color: 'var(--accent)' }, { label: 'Baseline', km: bKm, color: 'var(--border-strong)' }].map(({ label, km, color }) => (
          <div key={label} style={{ background: 'var(--bg-card)', border: '1px solid ' + color, borderTop: '3px solid ' + color, padding: '18px 20px', borderRadius: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color, marginBottom: 12 }}>{label}</div>
            <div style={{ fontSize: 28, fontWeight: 700, fontFamily: "'Bebas Neue', sans-serif", color }}>{km.projected_roi || '—'}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Projected ROI</div>
          </div>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr>{['Metric','Current','Baseline','Diff'].map((h,hi) => (
              <th key={h} style={{ textAlign: hi===0?'left':'right', padding: '8px 12px', borderBottom: '2px solid var(--border)', color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{h}</th>
            ))}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const cNum = parseFloat(String(r.c).replace(/[^0-9.-]/g,'')) || 0
              const bNum = parseFloat(String(r.b).replace(/[^0-9.-]/g,'')) || 0
              const diff   = bNum !== 0 ? ((cNum-bNum)/bNum*100).toFixed(0) : null
              const better = diff !== null && parseFloat(diff) > 0
              return (
                <tr key={i} style={{ background: i%2===0 ? 'var(--bg-card)' : 'transparent' }}>
                  <td style={{ padding: '9px 12px', color: 'var(--text-primary)', fontWeight: 500 }}>{r.label}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: 'var(--accent)', fontWeight: 700 }}>{r.c != null ? r.c : '—'}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', color: 'var(--text-muted)' }}>{r.b != null ? r.b : '—'}</td>
                  <td style={{ padding: '9px 12px', textAlign: 'right', fontSize: 12, color: diff===null ? 'var(--text-muted)' : better ? 'var(--accent)' : '#F87171' }}>
                    {diff !== null ? (better?'+':'') + diff + '%' : '—'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── Analytics Charts ──────────────────────────────────────────────────────

function AnalyticsCharts({ analytics, strategies }) {
  if (!analytics?.baseline_scenario) return null
  const base     = analytics.baseline_scenario   || {}
  const opt      = analytics.optimized_scenario  || {}
  const forecast = analytics.revenue_forecast    || {}
  const perP     = analytics.per_persona_metrics || []

  const fmt = v => v >= 1_000_000 ? (v / 1_000_000).toFixed(1) + 'M'
                 : v >= 1_000     ? Math.round(v / 1_000) + 'K'
                 : String(v ?? 0)

  const funnel = [
    { label: 'Leads',        base: base.leads,        opt: opt.leads        },
    { label: 'Site Visits',  base: base.site_visits,  opt: opt.site_visits  },
    { label: 'Reservations', base: base.reservations, opt: opt.reservations },
    { label: 'Sales',        base: base.sales,        opt: opt.sales        },
  ]
  const maxFunnel = Math.max(...funnel.map(f => Math.max(f.base || 0, f.opt || 0)), 1)
  const maxBudget = Math.max(...perP.map(p => p.budget || 0), 1)
  const forecastBars = [
    { label: 'Conservative', val: forecast.conservative || 0, color: 'var(--border-strong)' },
    { label: 'Base',         val: forecast.base         || 0, color: 'var(--accent)' },
    { label: 'Optimistic',   val: forecast.optimistic   || 0, color: 'var(--accent-light)' },
  ]
  const maxForecast = Math.max(...forecastBars.map(f => f.val), 1)
  const chartBox = { background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, padding: 20, flex: '1 1 280px' }
  const chartTitle = { fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 16 }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 32 }}>
      {/* Funnel */}
      <div style={chartBox}>
        <div style={chartTitle}>Conversion Funnel — Baseline vs AI</div>
        <div style={{ display: 'flex', gap: 12, marginBottom: 10, fontSize: 10 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, background: 'var(--border-strong)', display: 'inline-block', borderRadius: 2 }} /> Baseline</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, background: 'var(--accent)', display: 'inline-block', borderRadius: 2 }} /> AI-Optimized</span>
        </div>
        {funnel.map((f, i) => (
          <div key={i} style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{f.label}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {[{ val: f.base, color: 'var(--border-strong)', textColor: 'var(--text-muted)' }, { val: f.opt, color: 'var(--accent)', textColor: 'var(--accent)' }].map((bar, bi) => (
                <div key={bi} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ flex: 1, height: 12, background: 'var(--bg-mid)', borderRadius: 2, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: ((bar.val || 0) / maxFunnel * 100) + '%', background: bar.color, borderRadius: 2, transition: 'width 0.6s ease' }} />
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 700, color: bar.textColor, minWidth: 36, textAlign: 'right' }}>{fmt(bar.val)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Budget per persona */}
      {perP.length > 0 && (
        <div style={chartBox}>
          <div style={chartTitle}>Budget Allocation by Persona (EGP)</div>
          {perP.map((p, i) => {
            const colors = ['var(--accent)', '#10B981', '#06B6D4', '#6366F1', '#8B5CF6']
            const c = colors[i % colors.length]
            return (
              <div key={i} style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 11 }}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600, maxWidth: '60%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.persona}</span>
                  <span style={{ color: c, fontWeight: 700 }}>{fmt(p.budget)} EGP</span>
                </div>
                <div style={{ height: 14, background: 'var(--bg-mid)', borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: (p.budget / maxBudget * 100) + '%', background: c, borderRadius: 2, transition: 'width 0.6s ease' }} />
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{p.est_leads} est. leads · CPL {fmt(p.cpl)} EGP</div>
              </div>
            )
          })}
        </div>
      )}

      {/* Revenue forecast */}
      {forecast.base > 0 && (
        <div style={chartBox}>
          <div style={chartTitle}>Revenue Forecast (Commission, EGP)</div>
          <div style={{ display: 'flex', gap: 16, height: 140, alignItems: 'flex-end' }}>
            {forecastBars.map((b, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: b.color }}>{fmt(b.val)}</div>
                <div style={{ width: '100%', background: 'var(--bg-mid)', borderRadius: '3px 3px 0 0', overflow: 'hidden', height: 90, display: 'flex', alignItems: 'flex-end' }}>
                  <div style={{ width: '100%', height: (b.val / maxForecast * 90) + 'px', background: b.color, borderRadius: '3px 3px 0 0', transition: 'height 0.6s ease' }} />
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', textAlign: 'center' }}>{b.label}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12, fontSize: 10, color: 'var(--text-muted)', fontStyle: 'italic' }}>
            {forecast.basis || '2.5% commission on unit sale price'}
          </div>
        </div>
      )}
    </div>
  )
}
