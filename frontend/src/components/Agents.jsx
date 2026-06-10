import { useState, useEffect } from 'react'
import styles from './Agents.module.css'
import { agents } from '../data'

const CONFIGURABLE = {
  'Clustering Agent': 'clustering',
  'Strategy Agent':   'strategy',
  'Content Agent':    'content',
  'Planning Agent':   'campaign',
}

const ALL_FORMATS = [
  { key: 'video',     label: 'Video Script',      desc: '60-sec scene-by-scene breakdown' },
  { key: 'whatsapp',  label: 'WhatsApp Sequence',  desc: '3-message drip campaign' },
  { key: 'instagram', label: 'Instagram Captions', desc: '3 caption variants per persona' },
]

export default function Agents({ agentConfig, setAgentConfig, defaultConfig, setActiveNav }) {
  const [activeAgent, setActiveAgent] = useState(null)
  const [visible, setVisible]         = useState([])

  useEffect(() => {
    const timer = setTimeout(() => {
      agents.forEach((_, i) => {
        setTimeout(() => setVisible(prev => [...prev, i]), i * 80)
      })
    }, 100)
    return () => clearTimeout(timer)
  }, [])

  const cfg    = agentConfig   || defaultConfig || { clustering: { n_clusters: null }, strategy: { total_budget: null, tone: 'balanced' }, content: { formats: ['video', 'whatsapp', 'instagram'] } }
  const setCfg = setAgentConfig || (() => {})

  const setClusteringCfg = (patch) => setCfg(prev => ({ ...prev, clustering: { ...prev.clustering, ...patch } }))
  const setStrategyCfg   = (patch) => setCfg(prev => ({ ...prev, strategy:   { ...prev.strategy,   ...patch } }))
  const setContentCfg    = (patch) => setCfg(prev => ({ ...prev, content:    { ...prev.content,    ...patch } }))
  const setCampaignCfg   = (patch) => setCfg(prev => ({ ...prev, campaign:   { ...(prev.campaign || { weeks: 8 }), ...patch } }))
  const resetAll         = ()      => setCfg(defaultConfig || cfg)

  const campaignWeeks = cfg.campaign?.weeks ?? 8
  const hasCustomConfig = (
    cfg.clustering.n_clusters !== null ||
    cfg.strategy.total_budget !== null ||
    cfg.strategy.tone !== 'balanced'   ||
    cfg.content.formats.length < 3     ||
    campaignWeeks !== 8
  )

  return (
    <div className={styles.wrapper}>
      <div className={styles.section}>
        <div className={styles.tag}>System Architecture</div>
        <h2 className={styles.title}>
          10 <span className={styles.accent}>AI AGENTS</span>
        </h2>
        <p className={styles.subtitle}>
          Each agent is a specialized intelligence unit. Click any card to inspect it —
          cards marked <strong style={{ color: 'rgba(14,139,139,0.9)' }}>⚙ Configurable</strong> expose
          controls that shape the pipeline output.
        </p>

        <div className={styles.grid}>
          {agents.map((agent, i) => {
            const isConfigurable = !!CONFIGURABLE[agent.name]
            const isActive       = activeAgent === i
            return (
              <div
                key={agent.id}
                className={`${styles.card} ${isActive ? styles.selected : ''} ${isConfigurable ? styles.configurable : ''}`}
                style={{
                  '--accent': agent.color,
                  opacity:    visible.includes(i) ? 1 : 0,
                  transform:  visible.includes(i) ? 'translateY(0)' : 'translateY(20px)',
                  transition: `opacity 0.4s ease ${i * 0.06}s, transform 0.4s ease ${i * 0.06}s, border-color 0.25s, box-shadow 0.25s, background 0.25s`,
                }}
                onClick={() => setActiveAgent(isActive ? null : i)}
              >
                {isConfigurable && <div className={styles.configurableBadge}>⚙ Configurable</div>}
                <div className={styles.cardIcon} style={{ color: agent.color }}>{agent.icon}</div>
                <div className={styles.cardRole}>{agent.role}</div>
                <div className={styles.cardName}>{agent.name}</div>
                <div className={styles.cardPreview}>{agent.desc.slice(0, 85)}...</div>
              </div>
            )
          })}
        </div>

        {activeAgent !== null ? (
          <>
            {/* Standard detail panel */}
            <div className={styles.detail}>
              <div className={styles.detailLeft}>
                <div className={styles.detailMeta}>Agent {agents[activeAgent].id} · {agents[activeAgent].role}</div>
                <h3 className={styles.detailName}>{agents[activeAgent].name}</h3>
                <p className={styles.detailDesc}>{agents[activeAgent].desc}</p>
              </div>
              <div className={styles.detailRight}>
                <div className={styles.outputsLabel}>Key Outputs</div>
                {agents[activeAgent].outputs.map((o, i) => (
                  <div key={i} className={styles.outputItem}>
                    <span className={styles.arrow}>→</span><span>{o}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Clustering config ── */}
            {CONFIGURABLE[agents[activeAgent].name] === 'clustering' && (
              <div className={styles.configPanel}>
                <div className={styles.configHeader}>
                  <span className={styles.configTitle}>⚙ Clustering Configuration</span>
                  <span className={styles.configHint}>Applied on next pipeline run</span>
                </div>
                <div className={styles.configSection}>
                  <div className={styles.configLabel}>Buyer Segments</div>
                  <div className={styles.configDesc}>
                    <b>Auto</b> uses silhouette scoring to find the statistically best K.
                    Override when you know your market has a specific number of distinct buyer groups.
                  </div>
                  <div className={styles.segmentBtns}>
                    {[null, 2, 3, 4, 5, 6].map(v => (
                      <button
                        key={v ?? 'auto'}
                        className={`${styles.segmentBtn} ${cfg.clustering.n_clusters === v ? styles.segmentBtnActive : ''}`}
                        onClick={() => setClusteringCfg({ n_clusters: v })}
                      >
                        {v ?? 'Auto'}
                      </button>
                    ))}
                  </div>
                  {cfg.clustering.n_clusters && (
                    <div className={styles.configNote}>
                      Pipeline will force <strong>{cfg.clustering.n_clusters} segments</strong> — silhouette auto-search is skipped.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Strategy config ── */}
            {CONFIGURABLE[agents[activeAgent].name] === 'strategy' && (
              <div className={styles.configPanel}>
                <div className={styles.configHeader}>
                  <span className={styles.configTitle}>⚙ Strategy Configuration</span>
                  <span className={styles.configHint}>Applied on next pipeline run</span>
                </div>

                <div className={styles.configSection}>
                  <div className={styles.configLabel}>Total Marketing Budget (EGP)</div>
                  <div className={styles.configDesc}>
                    Override the auto-estimated budget. The total is split proportionally across
                    personas based on their income tier weight.
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                    <input
                      type="number"
                      className={styles.budgetInput}
                      placeholder="e.g. 500000  (leave blank = auto)"
                      min={50000}
                      step={50000}
                      value={cfg.strategy.total_budget ?? ''}
                      onChange={e => setStrategyCfg({ total_budget: e.target.value ? parseInt(e.target.value) : null })}
                    />
                    {cfg.strategy.total_budget && (
                      <button className={styles.clearBtn} onClick={() => setStrategyCfg({ total_budget: null })}>✕</button>
                    )}
                  </div>
                  {cfg.strategy.total_budget && (
                    <div className={styles.configNote}>
                      <strong>{cfg.strategy.total_budget.toLocaleString()} EGP</strong> will be distributed proportionally across all personas.
                    </div>
                  )}
                </div>

                <div className={styles.configSection}>
                  <div className={styles.configLabel}>Refine Copy (2× Claude Calls)</div>
                  <div className={styles.configDesc}>
                    After the first generation pass, Claude critiques and rewrites the Facebook Ad and Instagram Caption. Significantly better output — adds ~20 seconds to the pipeline.
                  </div>
                  <label className={`${styles.formatItem} ${cfg.strategy.refine ? styles.formatItemActive : ''}`} style={{ maxWidth: 320 }}>
                    <input type="checkbox" checked={!!cfg.strategy.refine} onChange={() => setStrategyCfg({ refine: !cfg.strategy.refine })} style={{ display: 'none' }} />
                    <span className={styles.formatCheck}>{cfg.strategy.refine ? '✓' : '○'}</span>
                    <span>
                      <span className={styles.formatLabel}>Enable copy refinement</span>
                      <span className={styles.formatDesc}>Best for final demo or client deliverables</span>
                    </span>
                  </label>
                </div>

                <div className={styles.configSection}>
                  <div className={styles.configLabel}>Messaging Tone</div>
                  <div className={styles.configDesc}>
                    Controls how Claude writes every ad copy output — from desire-driven storytelling to hard data and ROI logic.
                  </div>
                  <div className={styles.toneBtns}>
                    {[
                      { key: 'emotional', label: 'Emotional', sub: 'Dreams & lifestyle desire' },
                      { key: 'balanced',  label: 'Balanced',  sub: 'Mix of emotion + logic' },
                      { key: 'rational',  label: 'Rational',  sub: 'Data, ROI & hard facts' },
                    ].map(({ key, label, sub }) => (
                      <button
                        key={key}
                        className={`${styles.toneBtn} ${cfg.strategy.tone === key ? styles.toneBtnActive : ''}`}
                        onClick={() => setStrategyCfg({ tone: key })}
                      >
                        <span className={styles.toneBtnLabel}>{label}</span>
                        <span className={styles.toneBtnSub}>{sub}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── Campaign config ── */}
            {CONFIGURABLE[agents[activeAgent].name] === 'campaign' && (
              <div className={styles.configPanel}>
                <div className={styles.configHeader}>
                  <span className={styles.configTitle}>⚙ Campaign Configuration</span>
                  <span className={styles.configHint}>Applied on next pipeline run</span>
                </div>
                <div className={styles.configSection}>
                  <div className={styles.configLabel}>Campaign Duration (Weeks)</div>
                  <div className={styles.configDesc}>
                    Controls how many weeks the week-by-week plan spans. Shorter campaigns concentrate
                    spend into fewer phases; longer campaigns allow full Awareness → Reactivation coverage.
                  </div>
                  <div className={styles.segmentBtns}>
                    {[4, 6, 8, 10, 12].map(w => (
                      <button
                        key={w}
                        className={`${styles.segmentBtn} ${campaignWeeks === w ? styles.segmentBtnActive : ''}`}
                        onClick={() => setCampaignCfg({ weeks: w })}
                      >
                        {w}w
                      </button>
                    ))}
                  </div>
                  {campaignWeeks !== 8 && (
                    <div className={styles.configNote}>
                      Campaign plan will span <strong>{campaignWeeks} weeks</strong> instead of the default 8.
                      {campaignWeeks < 8 ? ' Phases will be compressed — ideal for a fast launch sprint.' : ' Extended coverage allows a full Awareness-to-Reactivation funnel.'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Content config ── */}
            {CONFIGURABLE[agents[activeAgent].name] === 'content' && (
              <div className={styles.configPanel}>
                <div className={styles.configHeader}>
                  <span className={styles.configTitle}>⚙ Content Configuration</span>
                  <span className={styles.configHint}>Applied on next pipeline run</span>
                </div>
                <div className={styles.configSection}>
                  <div className={styles.configLabel}>Optional Formats</div>
                  <div className={styles.configDesc}>
                    Targeting lists and phase-aware ad copy are <strong>always generated</strong>.
                    Uncheck formats you don't need — the pipeline skips those LLM calls, running faster.
                  </div>
                  <div className={styles.formatGrid}>
                    {ALL_FORMATS.map(({ key, label, desc }) => {
                      const active = cfg.content.formats.includes(key)
                      return (
                        <label key={key} className={`${styles.formatItem} ${active ? styles.formatItemActive : ''}`}>
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => {
                              const next = active
                                ? cfg.content.formats.filter(f => f !== key)
                                : [...cfg.content.formats, key]
                              setContentCfg({ formats: next })
                            }}
                            style={{ display: 'none' }}
                          />
                          <span className={styles.formatCheck}>{active ? '✓' : '○'}</span>
                          <span>
                            <span className={styles.formatLabel}>{label}</span>
                            <span className={styles.formatDesc}>{desc}</span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                  {cfg.content.formats.length === 0 && (
                    <div className={styles.configNote} style={{ borderColor: 'rgba(248,113,113,0.4)', color: '#FCA5A5', background: 'rgba(248,113,113,0.08)' }}>
                      All optional formats are off — only targeting lists and phase copy will be generated.
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <p className={styles.hint}>Click any agent card to inspect it</p>
        )}

        {/* Active config summary bar */}
        {hasCustomConfig && (
          <div className={styles.configSummary}>
            <span className={styles.configSummaryLabel}>⚙ Active Config</span>
            {cfg.clustering.n_clusters && (
              <span className={styles.configBadge}>{cfg.clustering.n_clusters} segments</span>
            )}
            {cfg.strategy.total_budget && (
              <span className={styles.configBadge}>{(cfg.strategy.total_budget / 1000).toFixed(0)}K EGP budget</span>
            )}
            {cfg.strategy.tone !== 'balanced' && (
              <span className={styles.configBadge}>{cfg.strategy.tone} tone</span>
            )}
            {cfg.content.formats.length < 3 && (
              <span className={styles.configBadge}>
                {cfg.content.formats.length === 0 ? 'No optional formats' : cfg.content.formats.join(' + ')}
              </span>
            )}
            {campaignWeeks !== 8 && (
              <span className={styles.configBadge}>{campaignWeeks}w campaign</span>
            )}
            <div style={{ flex: 1 }} />
            <button className={styles.configResetBtn} onClick={resetAll}>Reset Defaults</button>
            {setActiveNav && (
              <button className={styles.configRunBtn} onClick={() => setActiveNav('Run Pipeline')}>
                Go to Run Pipeline →
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
