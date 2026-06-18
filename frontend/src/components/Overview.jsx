import { useEffect, useRef } from 'react'
import styles from './Overview.module.css'
import { teamMembers } from '../data'

const stats = [
  { value: 'EGP 563B', label: 'Unsold inventory in play', sub: 'the market we exist to move' },
  { value: '11', label: 'Coordinated AI agents', sub: 'ingestion → campaign → report' },
  { value: '20,000', label: 'Units analysed per run', sub: 'clustered, scored, prioritised' },
  { value: '< 2 min', label: 'Raw data to full plan', sub: 'personas, budget, calendar, ads' },
]

// Abstract persona cards — no photography. Each gets a distinct gradient.
const personas = [
  { initial: 'Y', tag: 'Young Professional', line: 'First home, flexible plans, prime location.', grad: 'linear-gradient(135deg,#2563EB,#06B6D4)' },
  { initial: 'F', tag: 'Growing Family',     line: 'Space, schools, safety — room to grow.',     grad: 'linear-gradient(135deg,#10B981,#06B6D4)' },
  { initial: 'S', tag: 'Senior Professional',line: 'Upgrade, ROI, quality finishes.',            grad: 'linear-gradient(135deg,#6366F1,#2563EB)' },
  { initial: 'I', tag: 'The Investor',       line: 'Yield, appreciation, payment leverage.',      grad: 'linear-gradient(135deg,#06B6D4,#10B981)' },
]

const steps = [
  ['01', 'Ingest & cluster', 'Upload your inventory. ML groups it into real buyer segments by price, place, finishing and how long it has sat unsold.'],
  ['02', 'Build the persona', 'An LLM profiles each segment into a buyer you can market to — who they are, what moves them, where they are.'],
  ['03', 'Prioritise the stuck', 'Segments are ranked by the capital tied up in unsold, aging stock — so budget hits the inventory that needs to move.'],
  ['04', 'Ship the campaign', 'A week-by-week plan with ready-to-send ad copy, targeting and email — every number grounded in your real data.'],
]

export default function Overview({ setActiveNav }) {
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

      {/* ── HERO ── */}
      <section className={styles.hero}>
        <div className={styles.heroBg} />
        <div className={styles.heroScrim} />
        <div className={styles.heroGlow} />
        <div className={styles.heroInner}>
          <div className={styles.eyebrow}>
            <span className={styles.eyebrowDot} /> NGU 2025 · Multi-Agent AI for Real Estate
          </div>
          <h1 className={styles.heroTitle}>
            Sell the <span className={styles.grad}>persona</span>,<br />not the unit.
          </h1>
          <p className={styles.heroLede}>
            MARKESTATE turns a developer's raw inventory into a full, data-driven marketing plan —
            finding the buyers behind <strong>Egypt's unsold stock</strong> and the exact campaign to move it.
          </p>
          <div className={styles.ctaRow}>
            <button className={styles.btnPrimary} onClick={() => setActiveNav('Demo')}>
              Run the live pipeline <span className={styles.btnArrow}>→</span>
            </button>
            <button className={styles.btnGhost} onClick={() => setActiveNav('Agents')}>
              Explore the agents
            </button>
          </div>
        </div>
        <button
          className={styles.scrollCue}
          onClick={() => window.scrollTo({ top: window.innerHeight * 0.92, behavior: 'smooth' })}
          aria-label="Scroll down"
        >
          <span>scroll</span><span className={styles.scrollLine} />
        </button>
      </section>

      {/* ── STATS BAND ── */}
      <section className={styles.statsBand}>
        {stats.map((s, i) => (
          <div key={i} className={`${styles.statItem} reveal`} style={{ transitionDelay: `${i * 90}ms` }}>
            <div className={styles.statValue}>{s.value}</div>
            <div className={styles.statLabel}>{s.label}</div>
            <div className={styles.statSub}>{s.sub}</div>
          </div>
        ))}
      </section>

      {/* ── THESIS ── */}
      <section className={styles.thesis}>
        <div className={`${styles.thesisEyebrow} reveal`}>The problem we exist for</div>
        <h2 className={`${styles.thesisTitle} reveal`}>
          Egypt is holding a mountain of <span className={styles.grad}>unsold</span> property. MARKESTATE finds who buys it.
        </h2>
        <p className={`${styles.thesisBody} reveal`}>
          Billions in finished and off-plan units sit idle while developers market every unit the same way.
          Our agents read the inventory the way a sharp sales lead would — <strong>which stock is stuck,
          who it's really for, and where to spend first</strong> — then write the plan to clear it.
        </p>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className={styles.steps}>
        <div className={styles.sectionHead}>
          <div className={`${styles.sectionLabel} reveal`}>How it works</div>
          <h2 className={`${styles.sectionTitle} reveal`}>Four steps, eleven agents, one plan</h2>
        </div>
        <div className={styles.stepGrid}>
          {steps.map(([n, t, d], i) => (
            <div key={n} className={`${styles.stepCard} reveal`} style={{ transitionDelay: `${i * 70}ms` }}>
              <div className={styles.stepNum}>{n}</div>
              <div className={styles.stepTitle}>{t}</div>
              <div className={styles.stepDesc}>{d}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── EDITORIAL BAND ── */}
      <section className={styles.editorial}>
        <div className={`${styles.editorialImg} reveal`} />
        <div className={`${styles.editorialText} reveal`}>
          <div className={styles.sectionLabel}>From data to doorstep</div>
          <h2 className={styles.editorialTitle}>Every output is built to be acted on Monday morning.</h2>
          <p className={styles.editorialBody}>
            Personas, budgets, a week-by-week calendar, ready-to-ship ad copy and targeting lists —
            each grounded in your real numbers, each pointing at the inventory that actually needs to move.
          </p>
        </div>
      </section>

      {/* ── PERSONAS (abstract, no photos) ── */}
      <section className={styles.personasSection}>
        <div className={styles.sectionHead}>
          <div className={`${styles.sectionLabel} reveal`}>The buyers behind the data</div>
          <h2 className={`${styles.sectionTitle} reveal`}>Four people, not four thousand listings</h2>
        </div>
        <div className={styles.personaGrid}>
          {personas.map((p, i) => (
            <div key={i} className={`${styles.personaCard} reveal`} style={{ transitionDelay: `${i * 80}ms` }}>
              <div className={styles.personaAvatar} style={{ background: p.grad }}>{p.initial}</div>
              <div className={styles.personaTag}>{p.tag}</div>
              <div className={styles.personaLine}>{p.line}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── PROBLEM / SOLUTION ── */}
      <section className={styles.psSection}>
        <div className={styles.psCol}>
          <div className={`${styles.sectionLabel} reveal`} style={{ color: 'var(--accent)' }}>Marketing today</div>
          <h2 className={`${styles.sectionTitle} reveal`}>Still done by gut, one size for all</h2>
          <div className={styles.problemList}>
            {[
              'One generic campaign sprayed across every unit',
              'No read on which stalled stock to push first',
              'Zero personalization for different buyer types',
              'Gut-feel budgets, not data-driven allocation',
              'No week-by-week plan tied to real demand',
            ].map((p, i) => (
              <div key={i} className={`${styles.problemItem} reveal`} style={{ transitionDelay: `${i * 60}ms` }}>
                <span className={styles.iconBad}>✕</span><span>{p}</span>
              </div>
            ))}
          </div>
        </div>
        <div className={styles.psCol}>
          <div className={`${styles.sectionLabel} reveal`} style={{ color: 'var(--gold)' }}>With MARKESTATE</div>
          <h2 className={`${styles.sectionTitle} reveal`}>Coordinated agents, end to end</h2>
          <div className={styles.solutionList}>
            {[
              ['Lifecycle clustering', 'Real buyer segments — by price, place, finishing and how long stock has sat unsold.'],
              ['Persona generation', 'A buyer you can actually market to — who they are and what moves them.'],
              ['Stuck-inventory scoring', 'Fund the personas holding the most aging, unsold capital first.'],
              ['Campaign & content', 'A weekly roadmap with copy, targeting and email — grounded in your numbers.'],
            ].map(([t, d], i) => (
              <div key={i} className={`${styles.solutionItem} reveal`} style={{ transitionDelay: `${i * 60}ms` }}>
                <div className={styles.solutionNum}>{String(i + 1).padStart(2, '0')}</div>
                <div>
                  <div className={styles.solutionTitle}>{t}</div>
                  <div className={styles.solutionDesc}>{d}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CLOSING CTA ── */}
      <section className={styles.closer}>
        <div className={styles.closerGlow} />
        <div className={styles.closerInner}>
          <h2 className={`${styles.closerTitle} reveal`}>See it run on real inventory.</h2>
          <p className={`${styles.closerSub} reveal`}>Upload a units file and watch eleven agents turn it into a campaign.</p>
          <button className={`${styles.btnPrimary} reveal`} onClick={() => setActiveNav('Demo')}>
            Run the pipeline <span className={styles.btnArrow}>→</span>
          </button>
          <div className={`${styles.team} reveal`}>
            {teamMembers.map((name) => (
              <span key={name} className={styles.teamName}>{name}</span>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
