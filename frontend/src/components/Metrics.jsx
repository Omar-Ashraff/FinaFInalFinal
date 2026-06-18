import { useState, useEffect } from 'react'
import styles from './Metrics.module.css'
import { risks } from '../data'
import { getPipelineHistory, getPipelineResult } from '../api'

// Dimensions we can measure live from a run vs. those that are evaluation
// targets (require studies we frame honestly, never fabricate).
const evalCategories = (m) => [
  {
    title: "Clustering Quality",
    desc: "How cleanly units separate into market segments — computed by the algorithm on every run.",
    metrics: [
      { name: "Silhouette Score", target: "> 0.5 target",
        measured: m.silhouette != null ? m.silhouette.toFixed(2) : null,
        bar: m.silhouette != null ? Math.round(m.silhouette * 100) : null },
      { name: "Davies-Bouldin Index", target: "lower is better",
        measured: m.dbi != null ? m.dbi.toFixed(2) : null,
        bar: m.dbi != null ? Math.max(8, Math.round(100 - m.dbi * 45)) : null },
    ],
  },
  {
    title: "Segments Found",
    desc: "Distinct buyer segments K-Means discovered in your latest inventory.",
    metrics: [
      { name: "Clusters", target: "auto-selected K",
        measured: m.clusters != null ? String(m.clusters) : null,
        bar: m.clusters != null ? Math.min(100, m.clusters * 20) : null },
      { name: "Personas Generated", target: "one per segment",
        measured: m.personas != null ? String(m.personas) : null,
        bar: m.personas != null ? Math.min(100, m.personas * 20) : null },
    ],
  },
  {
    title: "Persona Accuracy",
    desc: "Validating AI personas against real buyer behavior — our planned evaluation, not yet measured.",
    metrics: [
      { name: "Expert Validation", target: "Target: panel review", measured: null, bar: null },
      { name: "A/B Testing",       target: "Target: live campaigns", measured: null, bar: null },
    ],
  },
  {
    title: "Campaign Performance",
    desc: "Projected uplift from the analytics model (illustrative benchmarks, not a guaranteed forecast).",
    metrics: [
      { name: "Conversion Rate Lift", target: "Projection vs. baseline", measured: null, bar: null },
      { name: "CPA Efficiency",       target: "Projection: cost per lead", measured: null, bar: null },
    ],
  },
]

export default function Metrics() {
  const [m, setM] = useState({ silhouette: null, dbi: null, clusters: null, personas: null, hasRun: false })

  useEffect(() => {
    getPipelineHistory()
      .then(h => (h && h.length ? getPipelineResult(h[0].job_id) : null))
      .then(r => {
        if (!r) return
        const c0 = (r.clusters && r.clusters[0]) || {}
        setM({
          silhouette: typeof c0.silhouette_score === 'number' ? c0.silhouette_score : null,
          dbi:        typeof c0.davies_bouldin === 'number' ? c0.davies_bouldin : null,
          clusters:   Array.isArray(r.clusters) ? r.clusters.length : null,
          personas:   Array.isArray(r.personas) ? r.personas.length : null,
          hasRun:     true,
        })
      })
      .catch(() => {})
  }, [])

  const kpiStats = [
    { value: "4", label: "Eval Dimensions", sub: "End-to-end coverage" },
    { value: m.silhouette != null ? m.silhouette.toFixed(2) : "0.5+",
      label: m.silhouette != null ? "Silhouette (measured)" : "Silhouette Target", sub: "Cluster separation" },
    { value: m.clusters != null ? String(m.clusters) : "Auto",
      label: "Segments Found", sub: "K-Means, latest run" },
    { value: "< 5 min", label: "1000 Units", sub: "Processing target" },
  ]

  const cats = evalCategories(m)

  return (
    <div className={styles.wrapper}>
      <div className={styles.section}>
        <div className={styles.tag}>Evaluation Framework</div>
        <h2 className={styles.title}>
          PERFORMANCE <span className={styles.accent}>METRICS</span>
        </h2>
        <p className={styles.subtitle}>
          {m.hasRun
            ? "Measured values are pulled live from your latest pipeline run. Dimensions without a measured value show our evaluation target."
            : "Run the pipeline to populate measured values. Until then, each dimension shows its evaluation target."}
        </p>

        <div className={styles.kpiBand}>
          {kpiStats.map((k, i) => (
            <div key={i} className={styles.kpiCard}>
              <div className={styles.kpiValue}>{k.value}</div>
              <div className={styles.kpiLabel}>{k.label}</div>
              <div className={styles.kpiSub}>{k.sub}</div>
            </div>
          ))}
        </div>

        <div className={styles.sectionHead}>
          <div className={styles.sectionLabel}>Evaluation Dimensions</div>
          <h3 className={styles.sectionTitle}>How we measure success</h3>
        </div>

        <div className={styles.evalGrid}>
          {cats.map((cat, i) => (
            <div key={i} className={styles.evalCard}>
              <h3 className={styles.evalTitle}>{cat.title}</h3>
              <p className={styles.evalDesc}>{cat.desc}</p>
              {cat.metrics.map((mm, j) => (
                <div key={j} className={styles.metric}>
                  <div className={styles.metricHeader}>
                    <span className={styles.metricName}>{mm.name}</span>
                    <span className={styles.metricTarget}>
                      {mm.measured != null
                        ? <strong style={{ color: 'var(--accent)' }}>{mm.measured} · measured</strong>
                        : mm.target}
                    </span>
                  </div>
                  <div className={styles.barTrack}>
                    {mm.bar != null
                      ? <div className={styles.barFill} style={{ width: `${mm.bar}%` }} />
                      : <div className={styles.barFill} style={{ width: '100%', opacity: 0.12 }} />}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Risk table */}
        <div className={styles.riskSection}>
          <div className={styles.riskLabel}>Risk Mitigation Strategies</div>
          <div className={styles.riskTable}>
            <div className={styles.riskHeader}>
              <span>Risk</span>
              <span>Mitigation Strategy</span>
            </div>
            {risks.map((r, i) => (
              <div key={i} className={`${styles.riskRow} ${i % 2 !== 0 ? styles.riskRowAlt : ''}`}>
                <span className={styles.riskName}>{r.risk}</span>
                <span className={styles.riskMit}>{r.mit}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
