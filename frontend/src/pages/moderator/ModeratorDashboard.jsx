import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDarkMode } from '../../auth/useDarkMode'
import { modCompanies, modCompanyUsers } from '../../api'
import styles from './ModeratorDashboard.module.css'

export default function ModeratorDashboard() {
  const { user, logout } = useAuth()
  const navigate         = useNavigate()
  const { dark, toggle: toggleDark } = useDarkMode()

  const [companies, setCompanies] = useState([])
  const [selected,  setSelected]  = useState(null)
  const [users,     setUsers]     = useState([])
  const [loading,   setLoading]   = useState(true)
  const [usersLoading, setUsersLoading] = useState(false)

  useEffect(() => {
    modCompanies()
      .then(setCompanies)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const selectCompany = async (co) => {
    if (selected?.id === co.id) { setSelected(null); setUsers([]); return }
    setSelected(co)
    setUsersLoading(true)
    try {
      setUsers(await modCompanyUsers(co.id))
    } catch (e) { console.error(e) }
    finally { setUsersLoading(false) }
  }

  const doLogout = () => { logout(); navigate('/login') }

  const ROLE_LABEL = { company_rep: 'Rep', company_user: 'User', moderator: 'Moderator', admin: 'Admin', main_admin: 'Main Admin' }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.logoBox}>M</div>
          <span className={styles.brand}>MARKESTATE</span>
          <span className={styles.rolePill}>Moderator Portal</span>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.userName}>{user?.name}</span>
          <button className={styles.themeBtn} onClick={toggleDark} title="Toggle dark mode">
            {dark ? '○' : '●'}
          </button>
          <button className={styles.logoutBtn} onClick={doLogout}>Sign Out</button>
        </div>
      </header>

      <div className={styles.content}>
        <h1 className={styles.pageTitle}>Assigned Companies</h1>
        <p className={styles.pageSubtitle}>Monitor company activity — read-only access</p>

        {loading ? (
          <div className={styles.loading}>Loading companies…</div>
        ) : companies.length === 0 ? (
          <div className={styles.emptyState}>No companies assigned yet. Contact an admin to get assigned.</div>
        ) : (
          <div className={styles.companyGrid}>
            {companies.map(co => {
              const pct = co.api_calls_limit ? Math.min(100, (co.api_calls_used / co.api_calls_limit) * 100) : 0
              return (
                <div
                  key={co.id}
                  className={`${styles.companyCard} ${selected?.id === co.id ? styles.selected : ''}`}
                  onClick={() => selectCompany(co)}
                >
                  <div className={styles.companyName}>{co.name}</div>
                  <div className={styles.companyMeta}>
                    {co.subscription_tier} · {co.subscription_status}
                  </div>
                  <div className={styles.companyStats}>
                    <div className={styles.companyStat}>
                      <span className={styles.companyStatVal}>{co.user_count}</span>
                      Users
                    </div>
                    <div className={styles.companyStat}>
                      <span className={styles.companyStatVal}>{co.api_calls_used}</span>
                      API Calls
                    </div>
                  </div>
                  <div className={styles.meter}>
                    <div className={styles.meterFill} style={{ width: `${pct}%` }} />
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                    {co.api_calls_used} / {co.api_calls_limit} monthly calls used
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {selected && (
          <div className={styles.detailPanel}>
            <div className={styles.detailHeader}>
              <span className={styles.detailTitle}>
                {selected.name} — Team ({users.length} members)
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className={styles.readonlyNote}>👁 Read-only view</span>
                <button className={styles.detailClose} onClick={() => { setSelected(null); setUsers([]) }}>✕</button>
              </div>
            </div>

            {usersLoading ? (
              <div className={styles.loading}>Loading users…</div>
            ) : users.length === 0 ? (
              <div className={styles.emptyState}>No users in this company yet.</div>
            ) : (
              <table>
                <thead>
                  <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id}>
                      <td style={{ fontWeight: 600 }}>{u.name}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{u.email}</td>
                      <td>
                        <span className={`${styles.badge} ${u.role === 'company_rep' ? styles.badgeRep : styles.badgeUser}`}>
                          {ROLE_LABEL[u.role] || u.role}
                        </span>
                      </td>
                      <td>
                        <span className={`${styles.badge} ${u.is_active ? styles.badgeActive : styles.badgeInactive}`}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
