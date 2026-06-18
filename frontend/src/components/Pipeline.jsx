import { useEffect, useRef } from 'react'
import styles from './Pipeline.module.css'
import { pipeline } from '../data'

const techStack = [
  { name: "Unsupervised ML", detail: "K-Means · DBSCAN · Davies-Bouldin Index · Silhouette scoring" },
  { name: "Large Language Models", detail: "Persona generation · Content creation · Strategy reasoning" },
  { name: "RAG Pipeline", detail: "Retrieval-augmented generation for grounded market intelligence" },
  { name: "Agent Orchestration", detail: "Master orchestrator · Shared message bus · Sequential feedback loops" },
]

export default function Pipeline() {
  const rootRef = useRef(null)

  useEffect(() => {
    const els = rootRef.current?.querySelectorAll('.reveal') || []
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) }
      }),
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  return (
    <div className={styles.wrapper} ref={rootRef}>
      <div className={styles.section}>
        {/* ── HEADER ── */}
        <header className={styles.header}>
          <div className={styles.tag}>
            <span className={styles.tagDot} /> Workflow Architecture
          </div>
          <h2 className={styles.title}>
            A 4-layer <span className={styles.grad}>pipeline</span>
          </h2>
          <p className={styles.subtitle}>
            Four development phases and four operational layers transforming raw data
            into actionable, persona-targeted campaigns — orchestrated end to end.
          </p>

          <div className={styles.headStats}>
            <div className={styles.headStat}>
              <span className={styles.headStatNum}>4</span>
              <span className={styles.headStatLabel}>Operational layers</span>
            </div>
            <div className={styles.headStatDivider} />
            <div className={styles.headStat}>
              <span className={styles.headStatNum}>11</span>
              <span className={styles.headStatLabel}>Coordinated agents</span>
            </div>
            <div className={styles.headStatDivider} />
            <div className={styles.headStat}>
              <span className={styles.headStatNum}>&lt; 2 min</span>
              <span className={styles.headStatLabel}>Data to full plan</span>
            </div>
          </div>
        </header>

        {/* Pipeline flow */}
        <div className={styles.pipelineFlow}>
          {pipeline.map((p, i) => (
            <div
              key={i}
              className={`${styles.pipelineRow} reveal`}
              style={{ transitionDelay: `${i * 90}ms` }}
            >
              <div className={styles.layerCol}>
                <div className={styles.layerBadge}>
                  <span className={styles.layerBadgeNum}>{p.layer}</span>
                </div>
                {i < pipeline.length - 1 && <div className={styles.connector} />}
              </div>

              <div className={styles.pipelineCard}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardHeadText}>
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
        <div className={`${styles.techSection} reveal`}>
          <div className={styles.techLabel}>Core Technologies</div>
          <h3 className={styles.techHeading}>
            The engine <span className={styles.grad}>under the hood</span>
          </h3>
          <div className={styles.techGrid}>
            {techStack.map((t, i) => (
              <div key={i} className={styles.techCard}>
                <div className={styles.techCardGlow} />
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
