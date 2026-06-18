import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDarkMode } from '../../auth/useDarkMode'
import { modCompanies, modCompanyUsers, getPipelineHistory, logoutUser } from '../../api'
import { useToast } from '../../components/Toast'
import AccountSettings from '../../components/AccountSettings'
import styles from './ModeratorDashboard.module.css'

const ROLE_LABEL = { company_rep: 'Rep', company_user: 'User', moderator: 'Moderator', admin: 'Admin', main_admin: 'Main Admin' }

export default function ModeratorDashboard() {
  const { user, logout } = useAuth()
  const toast            = useToast()
  const navigate         = useNavigate()
  const { dark, toggle: toggleDark } = useDarkMode()

  const [companies, setCompanies] = useState([])
  const [runs,      setRuns]      = useState([])
  const [selected,  setSelected]  = useState(null)
  const [users,     setUsers]     = useState([])
  const [loading,   setLoading]   = useState(true)
  const [usersLoading, setUsersLoading] = useState(false)

  useEffect(() => {
    Promise.all([
      modCompanies().catch(e => { toast.error('Could not load companies: ' + e.message); return [] }),
      getPipelineHistory().catch(() => []),
    ]).then(([cos, hist]) => {
      setCompanies(cos)
      setRuns(hist)
      setLoading(false)
      // Auto-open the team view when there is exactly one assigned company
      if (cos.length === 1) selectCompany(cos[0])
    })
  }, [])

  const selectCompany = async (co) => {
    setSelected(prev => (prev?.id === co.id ? prev : co))
    setUsersLoading(true)
    try {
      setUsers(await modCompanyUsers(co.id))
    } catch (e) {
      toast.error('Could not load team: ' + e.message)
    } finally {
      setUsersLoading(false)
    }
  }

  const doLogout = () => { logoutUser().catch(() => {}); logout(); navigate('/login') }

  const totalUsers = companies.reduce((s, c) => s + (c.user_count || 0), 0)
  const totalCalls = companies.reduce((s, c) => s + (c.api_calls_used || 0), 0)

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
          <AccountSettings className={styles.logoutBtn} label="Account" />
          <button className={styles.logoutBtn} onClick={doLogout}>Sign Out</button>
        </div>
      </header>

      <div className={styles.content}>
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.pageTitle}>Company Oversight</h1>
            <p className={styles.pageSubtitle}>Read-only monitoring of your assigned client companies</p>
          </div>
          {!loading && companies.length > 0 && (
            <div className={styles.statStrip}>
              <div className={styles.stat}>
                <span className={styles.statVal}>{companies.length}</span>
                {companies.length === 1 ? 'Company' : 'Companies'}
              </div>
              <div className={styles.stat}>
                <span className={styles.statVal}>{totalUsers}</span>
                Team members
              </div>
              <div className={styles.stat}>
                <span className={styles.statVal}>{runs.length}</span>
                Completed runs
              </div>
              <div className={styles.stat}>
                <span className={styles.statVal}>{totalCalls}</span>
                API calls
              </div>
            </div>
          )}
        </div>

        {loading ? (
          <div className={styles.loading}>Loading companies…</div>
        ) : companies.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyTitle}>No companies assigned yet</div>
            An admin assigns companies to moderators from the Admin Portal.
            Once assigned, their teams, usage, and pipeline runs appear here.
          </div>
        ) : (
          <div className={styles.companyList}>
            {companies.map(co => {
              const pct = co.api_calls_limit ? Math.min(100, (co.api_calls_used / co.api_calls_limit) * 100) : 0
              const isSel = selected?.id === co.id
              return (
                <div key={co.id} className={styles.companyBlock}>
                  <button
                    className={`${styles.companyRow} ${isSel ? styles.selected : ''}`}
                    onClick={() => selectCompany(co)}
                  >
                    <div className={styles.companyId}>
                      <span className={styles.companyName}>{co.name}</span>
                      <span className={styles.companyMeta}>
                        <span className={`${styles.badge} ${styles[`tier_${co.subscription_tier}`] || styles.badgeUser}`}>
                          {co.subscription_tier}
                        </span>
                        <span className={`${styles.badge} ${co.subscription_status === 'active' ? styles.badgeActive : styles.badgeInactive}`}>
                          {co.subscription_status}
                        </span>
                      </span>
                    </div>
                    <div className={styles.companyNumbers}>
                      <div className={styles.stat}>
                        <span className={styles.statVal}>{co.user_count}</span>
                        Users
                      </div>
                      <div className={styles.usageCell}>
                        <div className={styles.usageLabel}>
                          {co.api_calls_used} / {co.api_calls_limit} monthly calls
                        </div>
                        <div className={styles.meter}>
                          <div className={styles.meterFill} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <span className={styles.chevron}>{isSel ? '▾' : '▸'}</span>
                    </div>
                  </button>

                  {isSel && (
                    <div className={styles.detailPanel}>
                      <div className={styles.detailHeader}>
                        <span className={styles.detailTitle}>Team · {users.length} {users.length === 1 ? 'member' : 'members'}</span>
                        <span className={styles.readonlyNote}>Read-only view</span>
                      </div>
                      {usersLoading ? (
                        <div className={styles.loading}>Loading team…</div>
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
              )
            })}
          </div>
        )}

        {!loading && companies.length > 0 && (
          <div className={styles.runsSection}>
            <h2 className={styles.sectionTitle}>Recent Pipeline Runs</h2>
            {runs.length === 0 ? (
              <div className={styles.emptyState}>
                No completed pipeline runs yet for your assigned companies.
                Runs appear here once a company team completes one.
              </div>
            ) : (
              <table>
                <thead>
                  <tr><th>Run</th><th>Dataset</th><th>Campaign</th><th>Completed</th><th>Visibility</th></tr>
                </thead>
                <tbody>
                  {runs.slice(0, 10).map(r => (
                    <tr key={r.job_id}>
                      <td style={{ fontWeight: 600 }}>
                        {r.name || <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontStyle: 'italic' }}>Unnamed run</span>}
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{r.filename || '—'}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{r.weeks} weeks</td>
                      <td style={{ color: 'var(--text-muted)' }}>
                        {r.completed_at
                          ? new Date(r.completed_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
                          : '—'}
                      </td>
                      <td>
                        <span className={`${styles.badge} ${r.visibility === 'company' ? styles.badgeActive : styles.badgeUser}`}>
                          {r.visibility === 'company' ? 'Shared' : 'Private'}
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
