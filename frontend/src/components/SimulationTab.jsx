import { useState, useRef, useEffect, useCallback } from 'react'
import styles from './Simulation.module.css'
import { getPipelineHistory, getPipelineResult } from '../api'
import { useToast } from './Toast'

const PERSONAS = [
  { name: 'Luxury Buyers',       color: '#0E8B8B', channel: 'Instagram' },
  { name: 'Young Professionals', color: '#3B82F6', channel: 'Facebook'  },
  { name: 'Family Segments',     color: '#F59E0B', channel: 'WhatsApp'  },
  { name: 'Investors',           color: '#8B5CF6', channel: 'LinkedIn'  },
]

const DEFAULT_AI_RATES       = [0.92, 0.78, 0.72]
const DEFAULT_BASELINE_RATES = [0.70, 0.45, 0.35]

const STAGES = ['Awareness', 'Consideration', 'Decision', 'Converted']
const STAGE_X = [0.12, 0.37, 0.63, 0.88]
const STAGE_COLORS = ['rgba(14,139,139,0.15)', 'rgba(59,130,246,0.12)', 'rgba(245,158,11,0.12)', 'rgba(74,222,128,0.15)']

const W = 800, H = 420

function makeAgent(id, personaIdx, useAI) {
  const spread = 0.08
  return {
    id, personaIdx,
    x: (STAGE_X[0] + (Math.random() - 0.5) * spread) * W,
    y: 40 + Math.random() * (H - 80),
    stage: 0,
    progress: Math.random(),
    speed: 0.3 + Math.random() * 0.4,
    converted: false,
    dropped: false,
    noise: Math.random() * Math.PI * 2,
    useAI,
  }
}

function advanceAgent(agent, dt, convRates, speedMult) {
  if (agent.converted || agent.dropped) return agent

  let { progress, stage } = agent
  progress += dt * agent.speed * speedMult * 0.6

  if (progress >= 1) {
    progress = 0
    if (Math.random() < convRates[stage]) {
      stage = stage + 1
      if (stage >= 3) return { ...agent, stage: 3, converted: true, progress: 1 }
    } else {
      return { ...agent, dropped: true }
    }
  }
  return { ...agent, progress, stage }
}

function agentX(agent) {
  if (agent.converted) return STAGE_X[3] * W
  const fromX = STAGE_X[agent.stage] * W
  const toX   = agent.stage < 3 ? STAGE_X[agent.stage + 1] * W : fromX
  return fromX + (toX - fromX) * agent.progress
}

function agentY(agent, t) {
  const base = agent.y
  return base + Math.sin(t * agent.speed + agent.noise) * 6
}

export default function SimulationTab() {
  const toast = useToast()
  const canvasRef   = useRef(null)
  const rafRef      = useRef(null)
  const stateRef    = useRef(null)
  const tRef        = useRef(0)

  const [running,       setRunning]       = useState(false)
  const [useAI,         setUseAI]         = useState(true)
  const [agentCount,    setAgentCount]    = useState(60)
  const [speed,         setSpeed]         = useState(1)
  const [stats,         setStats]         = useState({ converted: 0, dropped: 0, inFunnel: 0, byPersona: [] })
  const [ticks,         setTicks]         = useState(0)
  const [aiRates,       setAiRates]       = useState(DEFAULT_AI_RATES)
  const [baselineRates, setBaselineRates] = useState(DEFAULT_BASELINE_RATES)
  const [history,       setHistory]       = useState([])
  const [selectedRunId, setSelectedRunId] = useState('')
  const [runMeta,       setRunMeta]       = useState(null)
  const [applyingRun,   setApplyingRun]   = useState(false)

  const initAgentsRef = useRef(null)
  const drawRef       = useRef(null)

  useEffect(() => {
    getPipelineHistory().then(setHistory).catch(() => {})
  }, [])

  const initAgents = useCallback((count, ai) => {
    const agents = []
    for (let i = 0; i < count; i++) {
      agents.push(makeAgent(i, i % PERSONAS.length, ai))
    }
    stateRef.current = { agents, t: 0 }
    tRef.current = 0
    setStats({ converted: 0, dropped: 0, inFunnel: count, byPersona: PERSONAS.map(() => ({ converted: 0, total: Math.ceil(count / PERSONAS.length) })) })
    setTicks(0)
  }, [])

  useEffect(() => { initAgents(agentCount, useAI) }, [])

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !stateRef.current) return
    const ctx = canvas.getContext('2d')
    const { agents, t } = stateRef.current
    const dpr = window.devicePixelRatio || 1
    const cw = canvas.width / dpr, ch = canvas.height / dpr

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.scale(dpr, dpr)

    // Background
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#fff'
    ctx.fillRect(0, 0, cw, ch)

    // Stage zones
    const zoneW = cw / STAGES.length
    STAGES.forEach((stage, i) => {
      ctx.fillStyle = STAGE_COLORS[i]
      ctx.fillRect(i * zoneW, 0, zoneW, ch)
      // Stage label
      ctx.fillStyle = i === 3 ? 'rgba(74,222,128,0.7)' : 'rgba(14,139,139,0.5)'
      ctx.font = `700 10px "DM Sans", sans-serif`
      ctx.textAlign = 'center'
      ctx.fillText(stage.toUpperCase(), (i + 0.5) * zoneW, 18)
    })

    // Dividers
    for (let i = 1; i < STAGES.length; i++) {
      ctx.strokeStyle = 'rgba(196,180,154,0.2)'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(i * zoneW, 0)
      ctx.lineTo(i * zoneW, ch)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // Agents
    agents.forEach(agent => {
      if (agent.dropped) return
      const x = agentX(agent)
      const y = agentY(agent, t)
      const p = PERSONAS[agent.personaIdx]
      const r = agent.converted ? 6 : 4

      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = agent.converted ? p.color : p.color + 'CC'
      ctx.fill()
      if (agent.converted) {
        ctx.strokeStyle = '#4ADE80'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    })

    ctx.restore()
  }, [])

  // Keep refs current so async callbacks can safely call these
  initAgentsRef.current = initAgents
  drawRef.current       = draw

  const applyRunRates = async () => {
    if (!selectedRunId) return
    setApplyingRun(true)
    try {
      const result = await getPipelineResult(selectedRunId)
      const an     = result.analytics        || {}
      const base   = an.baseline_scenario    || {}
      const opt    = an.optimized_scenario   || {}
      const km     = an.key_metrics          || {}

      const computeRates = (s) => {
        const leads = s.leads || 1
        const sv    = s.site_visits  || 0
        const res   = s.reservations || 0
        const sales = s.sales        || 0
        return [
          Math.min(0.99, Math.max(0.01, sv    / leads)),
          Math.min(0.99, Math.max(0.01, res   / (sv  || 1))),
          Math.min(0.99, Math.max(0.01, sales / (res || 1))),
        ]
      }

      setBaselineRates(base.leads ? computeRates(base) : DEFAULT_BASELINE_RATES)
      setAiRates(opt.leads ? computeRates(opt) : DEFAULT_AI_RATES)

      const run = history.find(h => h.job_id === selectedRunId)
      setRunMeta({
        name:    run?.name || run?.filename || 'Selected Run',
        roi:     km.projected_roi,
        leads_b: base.leads,
        leads_o: opt.leads,
      })

      setRunning(false)
      setTimeout(() => {
        initAgentsRef.current?.(agentCount, useAI)
        setTimeout(() => drawRef.current?.(), 50)
      }, 50)
    } catch (e) {
      toast.error('Could not load run data: ' + e.message)
    } finally {
      setApplyingRun(false)
    }
  }

  const clearRunRates = () => {
    setAiRates(DEFAULT_AI_RATES)
    setBaselineRates(DEFAULT_BASELINE_RATES)
    setRunMeta(null)
    setSelectedRunId('')
  }

  const tick = useCallback((dt) => {
    if (!stateRef.current) return
    const currentRates = useAI ? aiRates : baselineRates
    const speedMult    = useAI ? 1.4 : 1.0
    const agents = stateRef.current.agents.map(a => advanceAgent(a, dt, currentRates, speedMult))
    const t = stateRef.current.t + dt
    stateRef.current = { agents, t }

    const converted = agents.filter(a => a.converted).length
    const dropped   = agents.filter(a => a.dropped).length
    const inFunnel  = agents.length - converted - dropped
    const byPersona = PERSONAS.map((_, pi) => ({
      converted: agents.filter(a => a.personaIdx === pi && a.converted).length,
      total:     agents.filter(a => a.personaIdx === pi).length,
    }))
    setStats({ converted, dropped, inFunnel, byPersona })
    setTicks(t => t + 1)
    draw()
  }, [useAI, aiRates, baselineRates, draw])

  useEffect(() => {
    if (!running) { cancelAnimationFrame(rafRef.current); return }
    let last = null
    const loop = (ts) => {
      if (last !== null) tick(Math.min((ts - last) / 1000, 0.05) * speed)
      last = ts
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [running, tick, speed])

  // Draw on mount and when stopped
  useEffect(() => { draw() }, [ticks === 0, draw])

  // Accepts explicit values because callers often reset right after a
  // setState call, when the closure still holds the previous value.
  const reset = (nextCount = agentCount, nextAI = useAI) => {
    setRunning(false)
    cancelAnimationFrame(rafRef.current)
    initAgents(nextCount, nextAI)
    requestAnimationFrame(() => drawRef.current?.())
  }

  const convRate = stats.converted + stats.dropped > 0
    ? ((stats.converted / (stats.converted + stats.dropped + stats.inFunnel)) * 100).toFixed(1)
    : '0.0'

  const setupCanvas = (el) => {
    if (!el) return
    canvasRef.current = el
    const dpr = window.devicePixelRatio || 1
    el.width  = W * dpr
    el.height = H * dpr
    el.style.width  = W + 'px'
    el.style.height = H + 'px'
    draw()
  }

  return (
    <div className={styles.page}>
      {/* Hero */}
      <div className={styles.hero}>
        <div className={styles.heroGlow} />
        <div className={styles.heroInner}>
          <div className={styles.tag}>Agent-Based Model</div>
          <h1 className={styles.heroTitle}>BUYER<br /><span className={styles.accent}>SIMULATION</span></h1>
          <p className={styles.heroSub}>
            An agent-based model (ABM) simulating how real estate buyers move through the marketing funnel —
            from Awareness to Conversion. Each colored dot is a buyer agent with persona-specific conversion rates,
            comparing <strong>Traditional</strong> vs <strong>AI-Optimized</strong> campaigns.
          </p>
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.simGrid}>
          {/* Controls */}
          <div className={styles.controls}>
            <div>
              <div className={styles.presetLabel}>Mode</div>
              <div className={styles.presetBtns}>
                <button className={`${styles.presetBtn} ${useAI ? styles.presetActive : ''}`} onClick={() => { setUseAI(true); reset(agentCount, true) }}>
                  ◈ AI-Optimized (MARKESTATE)
                </button>
                <button className={`${styles.presetBtn} ${!useAI ? styles.presetActive : ''}`} onClick={() => { setUseAI(false); reset(agentCount, false) }}>
                  ○ Baseline (Traditional)
                </button>
              </div>
            </div>

            <div className={styles.group}>
              <div className={styles.groupTitle}>Parameters</div>
              <div className={styles.sliderRow}>
                <div className={styles.sliderTop}>
                  <span className={styles.sliderLabel}>Agent Count</span>
                  <span className={styles.sliderVal}>{agentCount}</span>
                </div>
                <input type="range" className={styles.range} min={20} max={120} step={10} value={agentCount}
                  onChange={e => { const v = +e.target.value; setAgentCount(v); reset(v) }} />
              </div>
              <div className={styles.sliderRow}>
                <div className={styles.sliderTop}>
                  <span className={styles.sliderLabel}>Speed</span>
                  <span className={styles.sliderVal}>{speed}×</span>
                </div>
                <input type="range" className={styles.range} min={0.5} max={4} step={0.5} value={speed}
                  onChange={e => setSpeed(+e.target.value)} />
              </div>
            </div>

            <div className={styles.group}>
              <div className={styles.groupTitle}>Persona Legend</div>
              {PERSONAS.map((p, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: p.color, flexShrink: 0 }} />
                  <div>
                    <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{p.name}</div>
                    <div style={{ color: 'var(--text-muted)' }}>via {p.channel}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.group}>
              <div className={styles.groupTitle}>
                Conversion Rates
                {runMeta && <span style={{ fontSize: 9, fontWeight: 400, color: 'var(--accent)', marginLeft: 6 }}>from run</span>}
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {[
                  { stage: 'Awareness → Consideration', ai: aiRates[0], base: baselineRates[0] },
                  { stage: 'Consideration → Decision',   ai: aiRates[1], base: baselineRates[1] },
                  { stage: 'Decision → Converted',       ai: aiRates[2], base: baselineRates[2] },
                ].map(r => (
                  <div key={r.stage} style={{ fontSize: 10 }}>
                    <div style={{ color: 'var(--text-muted)', marginBottom: 2 }}>{r.stage}</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <span style={{ color: '#0E8B8B', fontWeight: 700 }}>AI: {Math.round(r.ai * 100)}%</span>
                      <span style={{ color: 'var(--text-muted)' }}>Base: {Math.round(r.base * 100)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Load from pipeline run */}
            <div className={styles.group}>
              <div className={styles.groupTitle}>Data Source</div>
              {history.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <select
                    value={selectedRunId}
                    onChange={e => setSelectedRunId(e.target.value)}
                    style={{
                      background: 'var(--bg)', border: '1px solid var(--border)',
                      color: 'var(--text-primary)', fontSize: 11, borderRadius: 3,
                      padding: '5px 8px', fontFamily: 'inherit', width: '100%',
                    }}
                  >
                    <option value="">— Use default rates —</option>
                    {history.map(h => (
                      <option key={h.job_id} value={h.job_id}>
                        {h.name || h.filename || h.job_id.slice(0, 8)} ({h.weeks}w)
                      </option>
                    ))}
                  </select>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      onClick={applyRunRates}
                      disabled={!selectedRunId || applyingRun}
                      style={{
                        flex: 1, background: selectedRunId ? 'var(--accent)' : 'var(--bg-mid)',
                        color: selectedRunId ? '#fff' : 'var(--text-muted)',
                        border: 'none', borderRadius: 3, fontSize: 10,
                        padding: '6px 8px', cursor: selectedRunId ? 'pointer' : 'default',
                        fontFamily: 'inherit', letterSpacing: '0.05em',
                        opacity: applyingRun ? 0.6 : 1,
                      }}
                    >
                      {applyingRun ? 'Loading...' : 'Apply Run Data'}
                    </button>
                    {runMeta && (
                      <button
                        onClick={clearRunRates}
                        style={{
                          background: 'none', border: '1px solid var(--border)', borderRadius: 3,
                          color: 'var(--text-muted)', fontSize: 10, padding: '6px 8px',
                          cursor: 'pointer', fontFamily: 'inherit',
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {runMeta && (
                    <div style={{ fontSize: 9, color: 'var(--text-muted)', lineHeight: 1.5, padding: '4px 0' }}>
                      <strong style={{ color: 'var(--text-secondary)' }}>{runMeta.name}</strong><br />
                      {runMeta.roi && <span>ROI: <strong style={{ color: 'var(--accent)' }}>{runMeta.roi}</strong> &nbsp;</span>}
                      {runMeta.leads_b && runMeta.leads_o && <span>Leads: {runMeta.leads_b} → <strong style={{ color: '#0E8B8B' }}>{runMeta.leads_o}</strong></span>}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  No runs yet. Complete a pipeline run to use real conversion data here.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button className={styles.runBtn} onClick={() => setRunning(r => !r)}>
                {running ? '⏸ Pause' : '▶ Run Simulation'}
              </button>
              <button className={styles.resetBtn} onClick={() => reset()} title="Reset simulation">
                ↺ Reset
              </button>
            </div>
          </div>

          {/* Canvas + stats */}
          <div>
            <canvas ref={setupCanvas} style={{ width: '100%', height: 'auto', border: '1px solid var(--border)', borderRadius: 4, display: 'block', maxWidth: W }} />

            {/* KPI strip */}
            <div className={styles.kpis} style={{ marginTop: 12 }}>
              <div className={styles.kpi}>
                <div className={styles.kpiIcon}>◈</div>
                <div className={styles.kpiVal}>{stats.converted}</div>
                <div className={styles.kpiLabel}>Converted</div>
              </div>
              <div className={styles.kpi}>
                <div className={styles.kpiIcon}>◯</div>
                <div className={styles.kpiVal}>{stats.inFunnel}</div>
                <div className={styles.kpiLabel}>In Funnel</div>
              </div>
              <div className={styles.kpi}>
                <div className={styles.kpiIcon}>✕</div>
                <div className={styles.kpiVal}>{stats.dropped}</div>
                <div className={styles.kpiLabel}>Dropped</div>
              </div>
              <div className={styles.kpi}>
                <div className={styles.kpiIcon}>%</div>
                <div className={styles.kpiVal}>{convRate}%</div>
                <div className={styles.kpiLabel}>Conv. Rate</div>
              </div>
            </div>

            {/* Per-persona conversion */}
            <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {PERSONAS.map((p, i) => {
                const pp = stats.byPersona[i] || { converted: 0, total: 0 }
                const pct = pp.total > 0 ? Math.round(pp.converted / pp.total * 100) : 0
                return (
                  <div key={i} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderLeft: `3px solid ${p.color}`, borderRadius: 3, padding: '8px 12px' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{p.name}</div>
                    <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, overflow: 'hidden', marginBottom: 4 }}>
                      <div style={{ height: '100%', width: pct + '%', background: p.color, borderRadius: 2, transition: 'width 0.4s ease' }} />
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{pp.converted}/{pp.total} converted ({pct}%)</div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Methodology */}
        <div style={{ marginTop: 48, borderTop: '1px solid var(--border)', paddingTop: 40 }}>
          <div className={styles.sectionTitle}>How the Model Works</div>
          <div className={styles.sectionSub}>Each buyer agent has a persona type that determines channel affinity, budget sensitivity, and decision speed. The AI-Optimized mode applies MARKESTATE's pipeline outputs — precision targeting, persona-matched messaging, and budget rebalancing by lead score — to raise conversion rates at every funnel stage.</div>
          <div className={styles.mappingGrid}>
            {[
              { icon: '⬡', sim: 'Cluster Assignment', arrow: '→', ai: 'Clustering Agent', note: 'K-Means groups units into buyer segments; agents inherit cluster properties' },
              { icon: '◎', sim: 'Persona Behavior',   arrow: '→', ai: 'Persona Agent',    note: 'LLM-generated personas drive channel preference and message response rates' },
              { icon: '◆', sim: 'Channel Routing',    arrow: '→', ai: 'Strategy Agent',   note: 'Agents choose channels based on persona match; AI optimizes channel-budget split' },
              { icon: '▣', sim: 'Funnel Progression', arrow: '→', ai: 'Campaign Agent',   note: 'Weekly phase gates map to Awareness → Consideration → Decision transitions' },
              { icon: '◑', sim: 'Conversion Rate',    arrow: '→', ai: 'Analytics Agent',  note: 'AI uplift factors (+38% CPL reduction, +56% reservation rate) applied per stage' },
              { icon: '◈', sim: 'Budget Rebalancing', arrow: '→', ai: 'Lead Scoring',     note: 'Agents from HIGH-priority segments receive proportionally larger ad spend' },
            ].map((m, i) => (
              <div key={i} className={styles.mapCard}>
                <div className={styles.mapIcon}>{m.icon}</div>
                <div>
                  <div className={styles.mapSim}>{m.sim}</div>
                  <div className={styles.mapArrow}>{m.arrow}</div>
                  <div className={styles.mapAI}>{m.ai}</div>
                  <div className={styles.mapNote}>{m.note}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
