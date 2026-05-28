import styles from './Pipeline.module.css'
import { pipeline } from '../data'

const techStack = [
  { name: "Unsupervised ML", detail: "K-Means · DBSCAN · Davies-Bouldin Index · Silhouette scoring" },
  { name: "Large Language Models", detail: "Persona generation · Content creation · Strategy reasoning" },
  { name: "RAG Pipeline", detail: "Retrieval-augmented generation for grounded market intelligence" },
  { name: "Agent Orchestration", detail: "Master orchestrator · Shared message bus · Sequential feedback loops" },
]

export default function Pipeline() {
  return (
    <div className={styles.wrapper}>
      <div className={styles.section}>
        <div className={styles.tag}>Workflow Architecture</div>
        <h2 className={styles.title}>
          4-LAYER <span className={styles.accent}>PIPELINE</span>
        </h2>
        <p className={styles.subtitle}>
          Four development phases and four operational layers transforming raw data
          into actionable, persona-targeted campaigns.
        </p>

        {/* Pipeline flow */}
        <div className={styles.pipelineFlow}>
          {pipeline.map((p, i) => (
            <div key={i} className={styles.pipelineRow}>
              <div className={styles.layerCol}>
                <div className={styles.layerBadge}>{p.layer}</div>
                {i < pipeline.length - 1 && <div className={styles.connector} />}
              </div>

              <div className={styles.pipelineCard}>
                <div className={styles.cardHeader}>
                  <div>
                    <div className={styles.cardLayer}>Layer {p.layer}</div>
                    <h3 className={styles.cardTitle}>{p.title}</h3>
                    <p className={styles.cardDesc}>{p.desc}</p>
                  </div>
                  <div className={styles.cardIcon}>{p.icon}</div>
                </div>

                <div className={styles.techTags}>
                  {p.tech.map(t => (
                    <span key={t} className={styles.techTag}>{t}</span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Tech stack */}
        <div className={styles.techSection}>
          <div className={styles.techLabel}>Core Technologies</div>
          <div className={styles.techGrid}>
            {techStack.map((t, i) => (
              <div key={i} className={styles.techCard}>
                <div className={styles.techName}>{t.name}</div>
                <div className={styles.techDetail}>{t.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
