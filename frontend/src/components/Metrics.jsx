import styles from './Metrics.module.css'
import { risks } from '../data'

const kpiStats = [
  { value: "4", label: "Eval Dimensions", sub: "End-to-end coverage" },
  { value: "0.5+", label: "Silhouette Target", sub: "Cluster separation" },
  { value: "<5min", label: "1000 Units", sub: "Processing time" },
  { value: "91%", label: "LLM Quality", sub: "Human-rated output" },
]

const evalCategories = [
  {
    title: "Clustering Quality",
    desc: "Measures how well units are separated into meaningful market segments.",
    metrics: [
      { name: "Silhouette Score", target: "> 0.5 target", bar: 67 },
      { name: "Davies-Bouldin Index", target: "Minimized", bar: 78 },
    ],
  },
  {
    title: "Persona Accuracy",
    desc: "Validates that AI-assigned personas match real buyer behavior patterns.",
    metrics: [
      { name: "Expert Validation", target: "Panel reviewed", bar: 88 },
      { name: "A/B Testing", target: "Live campaigns", bar: 72 },
    ],
  },
  {
    title: "System Performance",
    desc: "Ensures the platform handles enterprise-scale inventories efficiently.",
    metrics: [
      { name: "Processing Time (1000 units)", target: "< 5 minutes", bar: 85 },
      { name: "LLM Response Quality", target: "Human-rated", bar: 91 },
    ],
  },
  {
    title: "Campaign Performance",
    desc: "Tracks lead generation and revenue outcomes from AI-generated campaigns.",
    metrics: [
      { name: "Conversion Rate Lift", target: "vs. baseline", bar: 64 },
      { name: "CPA Efficiency", target: "Cost per acquisition", bar: 76 },
    ],
  },
]

export default function Metrics() {
  return (
    <div className={styles.wrapper}>
      <div className={styles.section}>
        <div className={styles.tag}>Evaluation Framework</div>
        <h2 className={styles.title}>
          PERFORMANCE <span className={styles.accent}>METRICS</span>
        </h2>
        <p className={styles.subtitle}>
          Four evaluation dimensions ensure MARKESTATE delivers measurable,
          reliable marketing outcomes at every stage.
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
          {evalCategories.map((cat, i) => (
            <div key={i} className={styles.evalCard}>
              <h3 className={styles.evalTitle}>{cat.title}</h3>
              <p className={styles.evalDesc}>{cat.desc}</p>
              {cat.metrics.map((m, j) => (
                <div key={j} className={styles.metric}>
                  <div className={styles.metricHeader}>
                    <span className={styles.metricName}>{m.name}</span>
                    <span className={styles.metricTarget}>{m.target}</span>
                  </div>
                  <div className={styles.barTrack}>
                    <div className={styles.barFill} style={{ width: `${m.bar}%` }} />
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
