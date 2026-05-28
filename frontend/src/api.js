const BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

function authHeaders() {
  const token = localStorage.getItem('mk_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(options.headers || {}) },
    ...options,
  })
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(error.detail || `Request failed: ${res.status}`)
  }
  return res.json()
}

// ── Pipeline ──────────────────────────────────────────────────────────────────

export const checkHealth = () => request('/health')

export const runPipeline = (file, weeks = 8, config = {}) => {
  const form = new FormData()
  form.append('file', file)
  form.append('config', JSON.stringify(config))
  return fetch(`${BASE_URL}/pipeline/run?weeks=${weeks}`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  }).then(r => {
    if (!r.ok) throw new Error(`Pipeline start failed: ${r.status}`)
    return r.json()
  })
}

export const getPipelineStatus = (jobId) => request(`/pipeline/status/${jobId}`)
export const getPipelineResult = (jobId) => request(`/pipeline/result/${jobId}`)

export const sendChat = (message, context, history, apiKey) =>
  request('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, context, history, api_key: apiKey }),
  })

export async function downloadReport(jobId) {
  const res = await fetch(`${BASE_URL}/pipeline/report/${jobId}`, { headers: authHeaders() })
  if (!res.ok) throw new Error(`Report failed: ${res.statusText}`)
  const blob = await res.blob()
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = 'markestate_campaign_report.pdf'
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}

// ── Auth ───────────────────────────────────────────────────────────────────────

export const loginUser = (email, password) =>
  request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })

export const getMe = () => request('/auth/me')

// ── Admin ──────────────────────────────────────────────────────────────────────

export const adminStats         = ()       => request('/admin/stats')
export const adminUsers         = ()       => request('/admin/users')
export const adminCreateUser    = (data)   => request('/admin/users',    { method: 'POST',   body: JSON.stringify(data) })
export const adminUpdateUser    = (id, d)  => request(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(d) })
export const adminDeleteUser    = (id)     => request(`/admin/users/${id}`, { method: 'DELETE' })
export const adminCompanies     = ()       => request('/admin/companies')
export const adminCreateCompany = (data)   => request('/admin/companies', { method: 'POST',   body: JSON.stringify(data) })
export const adminAssignModerator  = (d)   => request('/admin/assign-moderator', { method: 'POST', body: JSON.stringify(d) })
export const adminRemoveAssignment = (mid, cid) => request(`/admin/assign-moderator/${mid}/${cid}`, { method: 'DELETE' })
export const adminAPIUsage      = ()       => request('/admin/api-usage')

// ── Moderator ──────────────────────────────────────────────────────────────────

export const modCompanies    = ()  => request('/moderator/companies')
export const modCompanyUsers = (id) => request(`/moderator/companies/${id}/users`)

// ── Rep ────────────────────────────────────────────────────────────────────────

export const repCompany    = ()      => request('/rep/company')
export const repUsers      = ()      => request('/rep/company/users')
export const repInviteUser = (data)  => request('/rep/company/users', { method: 'POST',  body: JSON.stringify(data) })
export const repToggleUser = (id)    => request(`/rep/company/users/${id}/toggle`, { method: 'PATCH' })
export const repRemoveUser = (id)    => request(`/rep/company/users/${id}`,        { method: 'DELETE' })
