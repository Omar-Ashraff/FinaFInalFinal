import { useEffect, useState } from 'react'
import styles from './Simulation.module.css'
import NetLogoSandbox from './NetLogoSandbox'
import { getPipelineHistory, getPipelineResult } from '../api'

export default function SimulationTab({ result, onApplyScenario }) {
  // No run in this browser session (e.g. after a reload)? Load the latest
  // saved run so the sandbox shows the real campaign, not sample data.
  const [fallback, setFallback] = useState(null)
  useEffect(() => {
    if (result?.sim_payload || fallback) return
    getPipelineHistory()
      .then(h => (h && h.length ? getPipelineResult(h[0].job_id) : null))
      .then(r => { if (r?.sim_payload) setFallback(r) })
      .catch(() => {})   // not logged in / no backend -> sample data stays
  }, [result, fallback])

  const simPayload = result?.sim_payload || fallback?.sim_payload
  return (
    <div className={styles.page}>
      {/* Hero */}
      <div className={styles.hero}>
        <div className={styles.heroGlow} />
        <div className={styles.heroInner}>
          <div className={styles.tag}><span className={styles.tagDot} />NetLogo Agent-Based Model</div>
          <h1 className={styles.heroTitle}>Decision<br /><span className={styles.accent}>Sandbox</span></h1>
          <p className={styles.heroSub}>
            A live NetLogo model fed by <strong>your actual pipeline run</strong> — real unit counts per segment,
            your channel-budget split, and segment priority weights. Drag the model's sliders to shift budget
            between channels, prioritize a segment, or switch <strong>AI-targeted</strong> vs <strong>Blanket</strong> targeting,
            and watch inventory clearance, cost per reservation and wasted-lead rate respond. Outcomes emerge
            from the lead–unit matching mechanic; nothing is hardcoded.
          </p>
        </div>
      </div>

      <div className={styles.section}>
        <NetLogoSandbox simPayload={simPayload} onApplyScenario={onApplyScenario} />

        {/* How the model maps to the pipeline */}
        <div style={{ marginTop: 48, borderTop: '1px solid var(--border)', paddingTop: 40 }}>
          <div className={styles.sectionTitle}>How the Model Reads Your Run</div>
          <div className={styles.sectionSub}>
            Every quantity in the sandbox is derived from the pipeline result (sim_payload) — it works identically
            on rule-based (no API key) runs because it only needs your data, not the LLM.
          </div>
          <div className={styles.mappingGrid}>
            {[
              { icon: '⬡', sim: 'Unit inventory per zone',   arrow: '→', ai: 'Clustering Agent', note: 'Each zone holds units proportional to the real unit_count of that segment' },
              { icon: '◈', sim: 'Lead spawn rate per channel', arrow: '→', ai: 'Strategy budgets', note: 'Leads per channel ∝ channel budget ÷ benchmark CPL — your overrides included' },
              { icon: '◎', sim: 'Lead segment interest',     arrow: '→', ai: 'Lead Scoring',     note: 'AI-targeted mode draws segment interest from priority weights × channel affinity' },
              { icon: '◑', sim: 'Conversion probability',    arrow: '→', ai: 'Editable assumption', note: 'Base rate is a slider; multiplied by how well the source channel matches the segment' },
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
