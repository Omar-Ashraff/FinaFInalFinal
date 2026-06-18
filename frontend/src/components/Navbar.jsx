import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import styles from './Navbar.module.css'
import { navItems } from '../data'
import { logoutUser } from '../api'
import { LogoMark } from './Logo'
import AccountSettings from './AccountSettings'

export default function Navbar({ activeNav, setActiveNav, darkMode, setDarkMode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const toggle = () => {
    const next = !darkMode
    setDarkMode(next)
    document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light')
  }

  const doLogout = () => {
    logoutUser().catch(() => {})   // revoke JWT server-side; ignore failures
    logout()
    navigate('/login')
  }

  return (
    <nav className={styles.nav}>
      <div className={styles.brand}>
        <LogoMark size={32} />
        <span className={styles.brandName}>MARKESTATE</span>
        <span className={styles.brandSub}>Multi-Agent AI</span>
      </div>

      <div className={styles.links}>
        {navItems.map(item => (
          <button
            key={item}
            className={`${styles.navItem} ${activeNav === item ? styles.active : ''}`}
            onClick={() => setActiveNav(item)}
          >
            {item}
          </button>
        ))}
      </div>

      <div className={styles.right}>
        <button className={styles.themeToggle} onClick={toggle} title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
          <span className={styles.themeIcon}>{darkMode ? '○' : '●'}</span>
          <div className={`${styles.themeBtn} ${darkMode ? styles.dark : ''}`} />
          <span className={styles.themeIcon}>{darkMode ? '●' : '○'}</span>
        </button>

        <div className={styles.status}>
          <div className={styles.statusDot} />
          <span className={styles.statusText}>System Active</span>
        </div>

        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 8, paddingLeft: 12, borderLeft: '1px solid var(--border)' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{user.name}</span>
            <AccountSettings />
            <button
              onClick={doLogout}
              style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 3, color: 'var(--text-muted)', fontSize: 11, padding: '3px 8px', cursor: 'pointer', fontFamily: 'inherit' }}
            >
              Sign out
            </button>
          </div>
        )}
      </div>
    </nav>
  )
}
