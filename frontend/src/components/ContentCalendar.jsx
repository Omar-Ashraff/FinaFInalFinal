import { useState, useEffect, useCallback } from 'react'
import { getPipelineHistory, getPipelineResult } from '../api'

const PHASE_COLOR_MAP = {
  Awareness:     '#3B82F6',
  Consideration: '#F59E0B',
  Decision:      '#10B981',
  Retention:     '#8B5CF6',
}

function getPhaseColor(phase) {
  if (!phase) return 'var(--accent)'
  for (const [key, color] of Object.entries(PHASE_COLOR_MAP)) {
    if (phase.toLowerCase().includes(key.toLowerCase())) return color
  }
  return 'var(--accent)'
}

function buildPlainText(weeklyPlan) {
  return weeklyPlan
    .map((week) => {
      const strategies = week.strategies || week.channels || []
      const channels = [...new Set(strategies.map((s) => s.channel || s.name).filter(Boolean))]
      const personas = week.persona_breakdown || week.personas || []
      let text = `=== Week ${week.week} — ${week.phase || ''} ===\n`
      if (week.theme) text += `Theme: ${week.theme}\n`
      if (channels.length) text += `Channels: ${channels.join(', ')}\n`
      if (week.creative_brief) text += `Brief: ${week.creative_brief}\n`
      const actions = week.action_items || week.actions || []
      if (actions.length) {
        text += `Actions:\n${actions.map((a) => `  - ${a}`).join('\n')}\n`
      }
      if (personas.length) {
        text += `Personas:\n`
        personas.forEach((p) => {
          text += `  [${p.persona || p.name}] Budget: ${p.budget || '—'} | Channels: ${(p.channels || []).join(', ')} | Goal: ${p.objective || p.goal || '—'}\n`
        })
      }
      return text
    })
    .join('\n')
}

export default function ContentCalendar() {
  const [history, setHistory] = useState([])
  const [selectedJobId, setSelectedJobId] = useState('')
  const [result, setResult] = useState(null)
  const [expandedWeek, setExpandedWeek] = useState(null)
  const [loadingResult, setLoadingResult] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [errorHistory, setErrorHistory] = useState(null)
  const [errorResult, setErrorResult] = useState(null)
  const [copied, setCopied] = useState(false)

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
    setExpandedWeek(null)
    try {
      const res = await getPipelineResult(jobId)
      setResult(res)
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

  const weeklyPlan =
    result?.campaign_plan?.weekly_plan ||
    result?.weekly_plan ||
    result?.campaign_plan?.weeks ||
    []

  // Build phase legend from actual data
  const phases = weeklyPlan.reduce((acc, week) => {
    const phase = week.phase
    if (!phase) return acc
    if (!acc[phase]) acc[phase] = { color: getPhaseColor(phase), weeks: [] }
    acc[phase].weeks.push(week.week)
    return acc
  }, {})

  const handleCopy = () => {
    const text = buildPlainText(weeklyPlan)
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  const toggleWeek = (wn) => {
    setExpandedWeek((prev) => (prev === wn ? null : wn))
  }

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 6,
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            fontFamily: "'Bebas Neue', sans-serif",
            fontSize: 22,
            color: 'var(--accent)',
            letterSpacing: '0.1em',
          }}
        >
          CONTENT CALENDAR
        </div>
        {weeklyPlan.length > 0 && (
          <button
            onClick={handleCopy}
            style={{
              background: copied ? '#059669' : 'var(--bg-mid)',
              border: '1px solid var(--border)',
              borderRadius: 3,
              padding: '7px 14px',
              fontSize: 11,
              cursor: 'pointer',
              fontFamily: 'inherit',
              color: copied ? '#fff' : 'var(--text-muted)',
              letterSpacing: '0.04em',
              transition: 'background 0.2s, color 0.2s',
            }}
          >
            {copied ? 'Copied ✓' : 'Copy Schedule'}
          </button>
        )}
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 24, lineHeight: 1.5 }}>
        Visual week-by-week content schedule. Click any week card to expand details.
      </p>

      {/* Run selector */}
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

      {!selectedJobId && !loadingHistory && (
        <div
          style={{
            textAlign: 'center',
            padding: '60px 20px',
            color: 'var(--text-muted)',
            fontSize: 13,
          }}
        >
          Select a pipeline run above to view the content calendar.
        </div>
      )}

      {!loadingResult && result && weeklyPlan.length > 0 && (
        <>
          {/* Phase legend */}
          {Object.keys(phases).length > 0 && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 10,
                marginBottom: 24,
                padding: '12px 16px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: 4,
                alignItems: 'center',
              }}
            >
              <span
                style={{
                  fontSize: 10,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  fontWeight: 700,
                  marginRight: 4,
                }}
              >
                Phases:
              </span>
              {Object.entries(phases).map(([phase, info]) => {
                const weekNums = info.weeks
                const rangeLabel =
                  weekNums.length === 1
                    ? `Wk ${weekNums[0]}`
                    : `Wk ${Math.min(...weekNums)}–${Math.max(...weekNums)}`
                return (
                  <div
                    key={phase}
                    style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  >
                    <div
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 2,
                        background: info.color,
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        fontSize: 11,
                        color: 'var(--text-secondary)',
                        fontWeight: 600,
                      }}
                    >
                      {phase}
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      ({rangeLabel})
                    </span>
                  </div>
                )
              })}
            </div>
          )}

          {/* Calendar grid — 3 columns */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 14,
            }}
          >
            {weeklyPlan.map((week) => {
              const phaseColor = getPhaseColor(week.phase)
              const strategies = week.strategies || week.channels || []
              const channels = [
                ...new Set(
                  strategies.map((s) => s.channel || s.name).filter(Boolean)
                ),
              ]
              const isExpanded = expandedWeek === week.week
              const personas = week.persona_breakdown || week.personas || []
              const actionItems = week.action_items || week.actions || []

              return (
                <div key={week.week}>
                  {/* Week card */}
                  <div
                    onClick={() => toggleWeek(week.week)}
                    style={{
                      background: 'var(--bg-card)',
                      border: isExpanded
                        ? `1px solid ${phaseColor}55`
                        : '1px solid var(--border)',
                      borderTop: `3px solid ${phaseColor}`,
                      borderRadius: isExpanded ? '4px 4px 0 0' : 4,
                      padding: '14px 16px',
                      cursor: 'pointer',
                      transition: 'box-shadow 0.15s',
                      boxShadow: isExpanded ? `0 0 0 1px ${phaseColor}33` : 'none',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginBottom: 6,
                        alignItems: 'center',
                      }}
                    >
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          color: 'var(--text-muted)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.1em',
                        }}
                      >
                        Week {week.week}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{ fontSize: 10, color: phaseColor, fontWeight: 700 }}
                        >
                          {week.phase}
                        </span>
                        <span
                          style={{
                            fontSize: 10,
                            color: 'var(--text-muted)',
                            display: 'inline-block',
                            transition: 'transform 0.15s',
                            transform: isExpanded ? 'rotate(180deg)' : 'none',
                          }}
                        >
                          ▾
                        </span>
                      </div>
                    </div>

                    {week.theme && (
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 13,
                          color: 'var(--text-primary)',
                          marginBottom: 8,
                          lineHeight: 1.4,
                        }}
                      >
                        {week.theme}
                      </div>
                    )}

                    {channels.length > 0 && (
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {channels.map((ch) => (
                          <span
                            key={ch}
                            style={{
                              fontSize: 9,
                              background: 'var(--bg-mid)',
                              color: 'var(--text-muted)',
                              padding: '2px 6px',
                              borderRadius: 10,
                            }}
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    )}

                    {strategies.length > 0 && (
                      <div style={{ marginTop: 8, fontSize: 10, color: 'var(--text-muted)' }}>
                        {strategies.length} strateg{strategies.length === 1 ? 'y' : 'ies'}
                        {personas.length > 0 &&
                          ` · ${personas.length} persona${personas.length === 1 ? '' : 's'}`}
                      </div>
                    )}
                  </div>

                  {/* Expanded detail panel */}
                  {isExpanded && (
                    <div
                      style={{
                        background: 'var(--bg)',
                        border: `1px solid ${phaseColor}33`,
                        borderTop: 'none',
                        borderRadius: '0 0 4px 4px',
                        padding: '16px',
                      }}
                    >
                      {/* Creative brief */}
                      {week.creative_brief && (
                        <div style={{ marginBottom: 14 }}>
                          <div
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: 'var(--text-muted)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.07em',
                              marginBottom: 6,
                            }}
                          >
                            Creative Brief
                          </div>
                          <p
                            style={{
                              fontSize: 12,
                              color: 'var(--text-secondary)',
                              lineHeight: 1.65,
                              margin: 0,
                            }}
                          >
                            {week.creative_brief}
                          </p>
                        </div>
                      )}

                      {/* Action items */}
                      {actionItems.length > 0 && (
                        <div style={{ marginBottom: 14 }}>
                          <div
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: 'var(--text-muted)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.07em',
                              marginBottom: 6,
                            }}
                          >
                            Action Items
                          </div>
                          <ul style={{ margin: 0, paddingLeft: 16 }}>
                            {actionItems.map((item, i) => (
                              <li
                                key={i}
                                style={{
                                  fontSize: 12,
                                  color: 'var(--text-secondary)',
                                  lineHeight: 1.7,
                                  marginBottom: 2,
                                }}
                              >
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Strategies */}
                      {strategies.length > 0 && (
                        <div style={{ marginBottom: personas.length > 0 ? 14 : 0 }}>
                          <div
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: 'var(--text-muted)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.07em',
                              marginBottom: 8,
                            }}
                          >
                            Strategies
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {strategies.map((s, i) => (
                              <div
                                key={i}
                                style={{
                                  background: 'var(--bg-card)',
                                  border: '1px solid var(--border)',
                                  borderRadius: 3,
                                  padding: '8px 10px',
                                  display: 'flex',
                                  gap: 10,
                                  alignItems: 'flex-start',
                                  flexWrap: 'wrap',
                                }}
                              >
                                {(s.channel || s.name) && (
                                  <span
                                    style={{
                                      fontSize: 10,
                                      fontWeight: 700,
                                      color: phaseColor,
                                      background: phaseColor + '18',
                                      padding: '2px 8px',
                                      borderRadius: 10,
                                      flexShrink: 0,
                                    }}
                                  >
                                    {s.channel || s.name}
                                  </span>
                                )}
                                {s.budget && (
                                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                    Budget: {s.budget}
                                  </span>
                                )}
                                {s.kpi && (
                                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                    KPI: {s.kpi}
                                  </span>
                                )}
                                {s.content_type && (
                                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                    {s.content_type}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Persona breakdown */}
                      {personas.length > 0 && (
                        <div>
                          <div
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: 'var(--text-muted)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.07em',
                              marginBottom: 8,
                            }}
                          >
                            Persona Breakdown
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {personas.map((p, i) => {
                              const personaChannels = Array.isArray(p.channels)
                                ? p.channels
                                : p.channels
                                ? [p.channels]
                                : []
                              return (
                                <div
                                  key={i}
                                  style={{
                                    background: 'var(--bg-card)',
                                    border: '1px solid var(--border)',
                                    borderLeft: `3px solid var(--accent)`,
                                    borderRadius: 3,
                                    padding: '8px 10px',
                                  }}
                                >
                                  <div
                                    style={{
                                      fontSize: 12,
                                      fontWeight: 700,
                                      color: 'var(--accent)',
                                      marginBottom: 4,
                                    }}
                                  >
                                    {p.persona || p.name || `Persona ${i + 1}`}
                                  </div>
                                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                                    {p.budget && (
                                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                        Budget: {p.budget}
                                      </span>
                                    )}
                                    {personaChannels.length > 0 && (
                                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                        Channels: {personaChannels.join(', ')}
                                      </span>
                                    )}
                                    {(p.objective || p.goal) && (
                                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                        Goal: {p.objective || p.goal}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
