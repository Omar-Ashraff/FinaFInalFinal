import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { useDarkMode } from '../../auth/useDarkMode'
import { repCompany, repUsers, repInviteUser, repToggleUser, repRemoveUser, logoutUser } from '../../api'
import { useToast, ConfirmButton } from '../../components/Toast'
import AccountSettings from '../../components/AccountSettings'
import styles from './RepDashboard.module.css'

function InviteModal({ onClose, onSave }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'company_user' })
  const [err, setErr]   = useState('')
  const [saving, setSaving] = useState(false)
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))

  const save = async () => {
    if (!form.name || !form.email || !form.password) return setErr('All fields required')
    setSaving(true)
    setErr('')
    try { await onSave(form); onClose() }
    catch (e) { setErr(e.message) }
    finally { setSaving(false) }
  }

  return (
    <div className={styles.overlay} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal}>
        <div className={styles.modalTitle}>Invite Team Member</div>
        {[['Full Name', 'name', 'text', 'Jane Smith'],
          ['Email', 'email', 'email', 'jane@company.com'],
          ['Password', 'password', 'password', 'Temp password'],
        ].map(([l, k, t, p]) => (
          <div className={styles.formField} key={k}>
            <label className={styles.formLabel}>{l}</label>
            <input className={styles.formInput} type={t} placeholder={p} value={form[k]} onChange={set(k)} />
          </div>
        ))}
        <div className={styles.formField}>
          <label className={styles.formLabel}>Role</label>
          <select className={styles.formSelect} value={form.role} onChange={set('role')}>
            <option value="company_user">Company User</option>
            <option value="company_rep">Company Rep</option>
          </select>
        </div>
        {err && <div className={styles.errorMsg}>{err}</div>}
        <div className={styles.modalActions}>
          <button className={styles.btnOutline} onClick={onClose}>Cancel</button>
          <button className={`${styles.btnPrimary}`} onClick={save} disabled={saving}>
            {saving ? 'Inviting…' : 'Send Invite'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function RepDashboard() {
  const { user, logout } = useAuth()
  const toast            = useToast()
  const navigate         = useNavigate()
  const { dark, toggle: toggleDark } = useDarkMode()

  const [company,  setCompany]  = useState(null)
  const [users,    setUsers]    = useState([])
  const [loading,  setLoading]  = useState(true)
  const [showInvite, setShowInvite] = useState(false)

  useEffect(() => {
    Promise.all([repCompany(), repUsers()])
      .then(([co, us]) => { setCompany(co); setUsers(us) })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const doLogout = () => { logoutUser().catch(() => {}); logout(); navigate('/login') }

  const handleToggle = async (id) => {
    try {
      const updated = await repToggleUser(id)
      setUsers(us => us.map(u => u.id === id ? { ...u, is_active: updated.is_active } : u))
    } catch (e) {
      toast.error('Could not update member: ' + e.message)
    }
  }

  const handleRemove = async (id, name) => {
    try {
      await repRemoveUser(id)
      setUsers(us => us.filter(u => u.id !== id))
      toast.success(`${name} removed from the team`)
    } catch (e) {
      toast.error('Could not remove member: ' + e.message)
    }
  }

  const ROLE_LABEL = { company_rep: 'Rep', company_user: 'User' }
  const TIER_BADGE = { starter: styles.badgeStarter, pro: styles.badgePro, enterprise: styles.badgeEnterprise }

  const pct = company ? Math.min(100, (company.api_calls_used / company.api_calls_limit) * 100) : 0

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.logoBox}>M</div>
          <span className={styles.brand}>MARKESTATE</span>
          <span className={styles.rolePill}>Company Rep</span>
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
        {loading ? (
          <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>Loading…</div>
        ) : (
          <>
            <div className={styles.topGrid}>
              {/* Company overview */}
              <div className={styles.companyCard}>
                <div className={styles.companyCardTitle}>Your Company</div>
                <div className={styles.companyName}>{company?.name}</div>
                <div className={styles.companyStatus}>{company?.subscription_status}</div>

                {[
                  ['Plan',       <span className={`${styles.badge} ${TIER_BADGE[company?.subscription_tier] || ''}`}>{company?.subscription_tier}</span>],
                  ['Status',     <span className={`${styles.badge} ${company?.subscription_status === 'active' ? styles.badgeActive : styles.badgeSuspended}`}>{company?.subscription_status}</span>],
                  ['Team Size',  `${company?.user_count} members`],
                  ['Billing',    company?.billing_email || '—'],
                ].map(([label, val]) => (
                  <div className={styles.companyRow} key={label}>
                    <span className={styles.companyRowLabel}>{label}</span>
                    <span className={styles.companyRowVal}>{val}</span>
                  </div>
                ))}

                <div className={styles.usageMeter}>
                  <div className={styles.usageMeterLabel}>
                    <span>API Calls Used</span>
                    <span>{company?.api_calls_used} / {company?.api_calls_limit}</span>
                  </div>
                  <div className={styles.meter}>
                    <div className={styles.meterFill} style={{ width: `${pct}%`, background: pct > 85 ? '#F87171' : undefined }} />
                  </div>
                </div>

                <button className={styles.pipelineBtn} onClick={() => navigate('/app')}>
                  → Open Pipeline App
                </button>
              </div>

              {/* Billing */}
              <div className={styles.billingCard}>
                <div className={styles.billingTitle}>Billing & Subscription</div>
                {[
                  ['Current Plan',    company?.subscription_tier],
                  ['Billing Email',   company?.billing_email || 'Not set'],
                  ['API Calls Limit', `${company?.api_calls_limit} / month`],
                  ['Next Renewal',    'Contact admin'],
                  ['Account Since',   company?.created_at ? new Date(company.created_at).toLocaleDateString() : '—'],
                ].map(([label, val]) => (
                  <div className={styles.billingRow} key={label}>
                    <span className={styles.billingLabel}>{label}</span>
                    <span className={styles.billingVal}>{val}</span>
                  </div>
                ))}
                <div style={{ marginTop: 16, fontSize: 12, color: 'var(--text-muted)' }}>
                  To upgrade your plan or update billing, contact your MARKESTATE account manager.
                </div>
              </div>
            </div>

            {/* Team management */}
            <div className={styles.teamSection}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Team Members ({users.length})</h2>
                <button className={styles.btnPrimary} onClick={() => setShowInvite(true)}>
                  + Invite Member
                </button>
              </div>

              {users.length === 0 ? (
                <div className={styles.emptyState}>No team members yet. Invite your first user!</div>
              ) : (
                <table>
                  <thead>
                    <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr>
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
                        <td>
                          <div style={{ display: 'flex', gap: 8 }}>
                            {u.id !== user?.id && (
                              <>
                                <button className={styles.toggleBtn} onClick={() => handleToggle(u.id)}>
                                  {u.is_active ? 'Deactivate' : 'Activate'}
                                </button>
                                <ConfirmButton className={styles.removeBtn} confirmLabel="Confirm?"
                                  title={`Remove ${u.name}`} onConfirm={() => handleRemove(u.id, u.name)}>
                                  Remove
                                </ConfirmButton>
                              </>
                            )}
                            {u.id === user?.id && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>You</span>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>

      {showInvite && (
        <InviteModal
          onClose={() => setShowInvite(false)}
          onSave={async payload => {
            await repInviteUser(payload)
            setUsers(await repUsers())
          }}
        />
      )}
    </div>
  )
}
