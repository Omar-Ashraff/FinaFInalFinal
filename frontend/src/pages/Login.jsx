import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { loginUser } from '../api'
import styles from './Login.module.css'
import { LogoMark } from '../components/Logo'

const ROLE_REDIRECT = {
  main_admin:   '/admin',
  admin:        '/admin',
  moderator:    '/moderator',
  company_rep:  '/rep',
  company_user: '/app',
}

const DEMO_ACCOUNTS = [
  ['admin@markestate.com', 'Admin123!', 'Main Admin'],
  ['mod@markestate.com',   'Demo123!',  'Moderator'],
  ['rep@misrprop.com',     'Demo123!',  'Company Rep'],
  ['user@misrprop.com',    'Demo123!',  'Company User'],
]

export default function Login() {
  const { login }    = useAuth()
  const navigate     = useNavigate()
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { access_token, user } = await loginUser(email, password)
      login(user, access_token)
      navigate(ROLE_REDIRECT[user.role] || '/app', { replace: true })
    } catch (err) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={styles.page}>
      {/* ── Left: cinematic brand panel ── */}
      <aside className={styles.visual}>
        <div className={styles.visualBg} />
        <div className={styles.visualScrim} />
        <div className={styles.visualInner}>
          <div className={styles.brandRow}>
            <LogoMark size={38} />
            <span className={styles.logoName}>MARKESTATE</span>
          </div>
          <h2 className={styles.visualTitle}>
            Sell the <em>persona</em>,<br />not the unit.
          </h2>
          <p className={styles.visualSub}>
            Multi-agent AI that turns raw inventory into the campaign to move Egypt's unsold stock.
          </p>
          <div className={styles.visualMeta}>NGU 2025 · Multi-Agent Marketing Framework</div>
        </div>
      </aside>

      {/* ── Right: sign-in ── */}
      <main className={styles.formSide}>
        <div className={styles.card}>
          <div className={styles.mobileBrand}>
            <LogoMark size={38} />
            <span className={styles.logoName}>MARKESTATE</span>
          </div>

          <h1 className={styles.title}>Sign in</h1>
          <p className={styles.subtitle}>Welcome back to your marketing command center.</p>

          <form onSubmit={handleSubmit}>
            <div className={styles.field}>
              <label className={styles.label}>Email</label>
              <input
                className={styles.input}
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label}>Password</label>
              <input
                className={styles.input}
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
            </div>

            {error && <div className={styles.error}>{error}</div>}

            <button className={styles.btn} type="submit" disabled={loading}>
              {loading ? 'Signing in…' : <>Sign in <span className={styles.btnArrow}>→</span></>}
            </button>

            <div className={styles.forgotRow}>
              <Link to="/forgot-password" className={styles.forgot}>Forgot password?</Link>
            </div>
          </form>

          <div className={styles.hint}>
            <div className={styles.hintTitle}>Demo accounts <span className={styles.hintNote}>— click to fill</span></div>
            {DEMO_ACCOUNTS.map(([em, pw, role]) => (
              <button
                type="button"
                key={em}
                className={styles.hintRow}
                onClick={() => { setEmail(em); setPassword(pw); setError('') }}
              >
                <span className={styles.hintEmail}>{em}</span>
                <span className={styles.hintRole}>{role}</span>
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}
