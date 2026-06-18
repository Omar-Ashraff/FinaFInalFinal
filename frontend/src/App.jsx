import { useState, useRef, useEffect } from 'react'
import { patchResult } from './api'
import Navbar from './components/Navbar'
import Overview from './components/Overview'
import Pipeline from './components/Pipeline'
import Agents from './components/Agents'
import Demo from './components/Demo'
import Metrics from './components/Metrics'
import SimulationTab from './components/SimulationTab'
import RunHistory from './components/RunHistory'
import Tools from './components/Tools'

export default function App() {
  const [activeNav, setActiveNav] = useState('Overview')
  const [darkMode, setDarkMode]   = useState(() => {
    const saved = localStorage.getItem('markestate_dark_mode')
    return saved === 'true'
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  const toggleDark = (next) => {
    setDarkMode(next)
    localStorage.setItem('markestate_dark_mode', next)
    document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light')
  }

  // ── Demo state lifted here so it persists across tab switches ──
  const [demoFile, setDemoFile]               = useState(null)
  const [demoJobId, setDemoJobId]             = useState(null)
  const [demoStatus, setDemoStatus]           = useState('idle')
  const [demoStepIdx, setDemoStepIdx]         = useState(-1)
  const [demoStepMsgs, setDemoStepMsgs]       = useState({})
  const [demoResult, setDemoResult]           = useState(null)
  const [demoError, setDemoError]             = useState(null)
  const [demoWeeks, setDemoWeeks]             = useState(8)
  const [demoRunName, setDemoRunName]         = useState('')
  const [demoInspected, setDemoInspected]     = useState(null)
  const [demoBackend, setDemoBackend]         = useState(null)
  const demoPollRef = useRef(null)

  const DEFAULT_AGENT_CONFIG = {
    review_mode:   false,
    clustering:    { n_clusters: null },
    strategy:      { total_budget: null, tone: 'balanced', refine: false },
    content:       { formats: ['video', 'whatsapp', 'instagram'] },
    campaign:      { weeks: 8 },
    project_brief: {
      developer: '', project_name: '', location: '',
      project_type: '', usps: '', payment_plan: '',
      delivery: '', starting_price: '',
      language: '', brand_voice: '', audience_notes: '',
      competitors: '', avoid: '',
    },
  }
  const [agentConfig, setAgentConfig]       = useState(DEFAULT_AGENT_CONFIG)
  const [baselineResult, setBaselineResult] = useState(null)
  const [baselineLabel, setBaselineLabel]   = useState('')

  const demoProps = {
    file: demoFile, setFile: setDemoFile,
    jobId: demoJobId, setJobId: setDemoJobId,
    status: demoStatus, setStatus: setDemoStatus,
    currentStepIdx: demoStepIdx, setCurrentStepIdx: setDemoStepIdx,
    stepMessages: demoStepMsgs, setStepMessages: setDemoStepMsgs,
    result: demoResult, setResult: setDemoResult,
    error: demoError, setError: setDemoError,
    weeks: demoWeeks, setWeeks: setDemoWeeks,
    inspectedStep: demoInspected, setInspectedStep: setDemoInspected,
    backendStatus: demoBackend, setBackendStatus: setDemoBackend,
    runName: demoRunName, setRunName: setDemoRunName,
    pollRef: demoPollRef,
  }

  // Sandbox scenario -> plan. Scales each strategy's channel budgets so the
  // global per-channel totals match the scenario, then persists as a user override.
  const applyScenario = async (targetChannels) => {
    if (!demoResult || !demoJobId || demoJobId === 'sample-demo') return
    const current = {}
    for (const s of demoResult.strategies || [])
      for (const [c, a] of Object.entries(s.budget_allocation || {}))
        current[c] = (current[c] || 0) + a
    const strategies = (demoResult.strategies || []).map(s => {
      const alloc = Object.fromEntries(Object.entries(s.budget_allocation || {}).map(([c, a]) =>
        [c, Math.round(a * ((targetChannels[c] ?? current[c] ?? 1) / (current[c] || 1)))]))
      const total = Object.values(alloc).reduce((x, y) => x + y, 0)
      return { ...s, budget_allocation: alloc, total_budget: total,
               est_leads: Math.floor(total / Math.max(s.avg_cpl || 1000, 1)) }
    })
    const next = { ...demoResult, strategies }
    setDemoResult(next)
    await patchResult(demoJobId, next)
  }

  const renderPage = () => {
    switch (activeNav) {
      case 'Overview':     return <Overview setActiveNav={setActiveNav} />
      case 'Pipeline':     return <Pipeline />
      case 'Agents':       return <Agents agentConfig={agentConfig} setAgentConfig={setAgentConfig} defaultConfig={DEFAULT_AGENT_CONFIG} setActiveNav={setActiveNav} />
      case 'Run Pipeline': return <Demo {...demoProps} agentConfig={agentConfig} setAgentConfig={setAgentConfig} baselineResult={baselineResult} setBaselineResult={setBaselineResult} baselineLabel={baselineLabel} setBaselineLabel={setBaselineLabel} />
      case 'Simulation':   return (
        <SimulationTab
          result={demoResult}
          onApplyScenario={demoResult && demoJobId && demoJobId !== 'sample-demo' ? applyScenario : undefined}
        />
      )
      case 'Run History':  return <RunHistory setActiveNav={setActiveNav} setResult={setDemoResult} setJobId={setDemoJobId} setStatus={setDemoStatus} setCurrentStepIdx={setDemoStepIdx} setStepMessages={setDemoStepMsgs} />
      case 'Tools':        return <Tools />
      case 'Metrics':      return <Metrics />
      default:             return <Overview setActiveNav={setActiveNav} />
    }
  }

  return (
    <>
      <Navbar
        activeNav={activeNav}
        setActiveNav={setActiveNav}
        darkMode={darkMode}
        setDarkMode={toggleDark}
      />
      <main>{renderPage()}</main>
      <footer style={{
        borderTop: '1px solid var(--border)',
        padding: '28px 60px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        background: 'var(--bg-mid)',
        marginTop: 80,
        flexWrap: 'wrap',
        gap: 16,
        transition: 'background 0.25s, border-color 0.25s',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 20, height: 20,
            background: 'var(--accent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10, fontWeight: 700, color: '#fff',
          }}>M</div>
          <span style={{
            fontFamily: "'Bebas Neue', sans-serif",
            fontSize: 16, letterSpacing: '0.12em',
            color: 'var(--text-primary)',
          }}>MARKESTATE</span>
        </div>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Multi-Agent Marketing Framework · NGU 2025
        </span>
        <span style={{ fontSize: 12, color: 'var(--text-muted)', opacity: 0.5 }}>
          LLMs + Unsupervised ML + Agent-Based Simulation
        </span>
      </footer>
    </>
  )
}
