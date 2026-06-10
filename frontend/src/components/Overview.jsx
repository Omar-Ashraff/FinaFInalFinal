import styles from './Overview.module.css'
import { teamMembers } from '../data'

const stats = [
  { label: "Units Processed", value: "1,200+", sub: "< 5 min processing" },
  { label: "Silhouette Score", value: "> 0.5", sub: "Clustering quality target" },
  { label: "Personas Generated", value: "4", sub: "Young Pro · Family · Investor · Luxury" },
  { label: "Campaign Weeks", value: "4–12", sub: "Full automated roadmap" },
]

const problems = [
  "One generic campaign for all units",
  "No prioritization of which units to advertise first",
  "No personalization for different buyer types",
  "No data-driven decision making",
  "No weekly planning based on demand or seasonality",
]

const solutions = [
  "AI Unit Clustering: groups units into meaningful segments",
  "Persona Generation via LLM reasoning per cluster",
  "RAG-powered Market Research & competitor analysis",
  "Campaign Planning: week-by-week automated roadmap",
  "Content Agent: ad copy, captions, video scripts per persona",
]

export default function Overview({ setActiveNav }) {
  return (
    <div className={styles.wrapper}>
      {/* Hero */}
      <div className={styles.hero}>
        <div className={styles.bgGlow} />
        <div className={styles.bgGlowBottom} />

        <div className={styles.heroContent}>
          <div className={styles.tag}>NGU Graduation Project · 2025</div>

          <h1 className={styles.heroTitle}>
            MARK<span className={styles.accent}>ESTATE</span>
          </h1>

          <p className={styles.heroSubtitle}>
            Multi-Agent Marketing Framework for Real Estate Business
          </p>

          <p className={styles.heroDesc}>
            An AI-powered system that automatically analyzes real estate inventory
            and generates a full, data-driven marketing plan , including persona
            clustering, market research, unit prioritization, campaign scheduling,
            and content strategy.
          </p>

          <div className={styles.heroCtas}>
            <button className={styles.btnPrimary} onClick={() => setActiveNav('Run Pipeline')}>
              Run Demo Pipeline
            </button>
            <button className={styles.btnSecondary} onClick={() => setActiveNav('Agents')}>
              Explore Agents
            </button>
          </div>

          <div className={styles.team}>
            {teamMembers.map(name => (
              <div key={name} className={styles.teamMember}>
                <div className={styles.teamLabel}>Team Member</div>
                <div className={styles.teamName}>{name}</div>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.archLines}>
          {[120, 200, 160, 240, 100].map((h, i) => (
            <div key={i} className={styles.archLine} style={{ height: h, opacity: 0.2 + i * 0.1 }} />
          ))}
        </div>
      </div>

      {/* Stats bar */}
      <div className={styles.statsBar}>
        {stats.map((s, i) => (
          <div key={i} className={styles.statItem}>
            <div className={styles.statValue}>{s.value}</div>
            <div className={styles.statLabel}>{s.label}</div>
            <div className={styles.statSub}>{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Problem / Solution */}
      <div className={styles.section}>
        <div className={styles.twoCol}>
          <div>
            <div className={styles.sectionLabel} style={{ color: 'var(--accent)' }}>The Problem</div>
            <h2 className={styles.sectionTitle}>Marketing Still Happens Manually</h2>
            <div className={styles.list}>
              {problems.map((p, i) => (
                <div key={i} className={styles.listItem}>
                  <span className={styles.iconBad}>✗</span>
                  <span>{p}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className={styles.sectionLabel} style={{ color: '#4ADE80' }}>The Solution</div>
            <h2 className={styles.sectionTitle}>Coordinated AI Agents, End-to-End</h2>
            <div className={styles.list}>
              {solutions.map((s, i) => (
                <div key={i} className={styles.listItem}>
                  <span className={styles.iconGood}>✓</span>
                  <span>{s}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
