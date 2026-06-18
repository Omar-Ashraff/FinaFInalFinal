const BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

function authHeaders() {
  const token = localStorage.getItem('mk_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// Token expired or revoked — clear the session and send the user back to login.
function handleSessionExpired() {
  localStorage.removeItem('mk_token')
  localStorage.removeItem('mk_user')
  if (window.location.pathname !== '/login') {
    window.location.assign('/login')
  }
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(options.headers || {}) },
    ...options,
  })
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login') && localStorage.getItem('mk_token')) {
      handleSessionExpired()
    }
    const error = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(error.detail || `Request failed: ${res.status}`)
  }
  return res.json()
}

// ── Pipeline ──────────────────────────────────────────────────────────────────

export const checkHealth = () => request('/health')

export const runPipeline = (file, weeks = 8, config = {}, name = '') => {
  const form = new FormData()
  form.append('file', file)
  form.append('config', JSON.stringify(config))
  if (name) form.append('name', name)
  return fetch(`${BASE_URL}/pipeline/run?weeks=${weeks}`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  }).then(async r => {
    if (!r.ok) {
      const error = await r.json().catch(() => ({}))
      throw new Error(error.detail || `Pipeline start failed: ${r.status}`)
    }
    return r.json()
  })
}

export const getPipelineStatus = (jobId) => request(`/pipeline/status/${jobId}`)
export const getPipelineResult = (jobId) => request(`/pipeline/result/${jobId}`)

export const getPipelineHistory = () => request('/pipeline/history')

export const sendChat = (message, context, history, apiKey) =>
  request('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, context, history, api_key: apiKey }),
  })

export function streamChat(message, context, history, apiKey, onChunk, onDone, onError) {
  const BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
  const token = localStorage.getItem('mk_token')
  fetch(`${BASE_URL}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, context, history, api_key: apiKey }),
  }).then(res => {
    if (!res.ok) return res.json().then(e => { throw new Error(e.detail || `Error ${res.status}`) })
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    function pump() {
      reader.read().then(({ done, value }) => {
        if (done) { onDone(); return }
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop()
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const data = JSON.parse(line.slice(6))
            if (data.done) { onDone(); return }
            if (data.text) onChunk(data.text)
          } catch { /* partial */ }
        }
        pump()
      }).catch(onError)
    }
    pump()
  }).catch(onError)
}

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

// ── Result editing & regeneration (v7) ──────────────────────────────────────────

export const patchResult = (jobId, result) =>
  request(`/pipeline/result/${jobId}`, { method: 'PATCH', body: JSON.stringify({ result }) })

export const getOriginalResult = (jobId) => request(`/pipeline/result/${jobId}?original=true`)

export const regenerateCopy = (jobId, projectBrief) =>
  request(`/pipeline/regenerate/${jobId}`, { method: 'POST', body: JSON.stringify({ project_brief: projectBrief }) })

export const getRegenerateStatus = (jobId) => request(`/pipeline/regenerate/status/${jobId}`)

export const approveReview = (jobId, edits = {}) =>
  request(`/pipeline/review/${jobId}`, { method: 'POST', body: JSON.stringify(edits) })

export async function fetchReportBlob(jobId) {
  const res = await fetch(`${BASE_URL}/pipeline/report/${jobId}`, { headers: authHeaders() })
  if (!res.ok) throw new Error(`Report failed: ${res.statusText}`)
  return res.blob()
}

// ── Auth ───────────────────────────────────────────────────────────────────────

export const loginUser = (email, password) =>
  request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })

export const getMe = () => request('/auth/me')

export const logoutUser = () => request('/auth/logout', { method: 'POST' })

export const updateMe = (data) => request('/auth/me', { method: 'PATCH', body: JSON.stringify(data) })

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
export const adminHealth        = ()       => request('/health/detailed')

// ── Moderator ──────────────────────────────────────────────────────────────────

export const modCompanies    = ()  => request('/moderator/companies')
export const modCompanyUsers = (id) => request(`/moderator/companies/${id}/users`)

// ── Rep ────────────────────────────────────────────────────────────────────────

export const repCompany    = ()      => request('/rep/company')
export const repUsers      = ()      => request('/rep/company/users')
export const repInviteUser = (data)  => request('/rep/company/users', { method: 'POST',  body: JSON.stringify(data) })
export const repToggleUser = (id)    => request(`/rep/company/users/${id}/toggle`, { method: 'PATCH' })
export const repRemoveUser = (id)    => request(`/rep/company/users/${id}`,        { method: 'DELETE' })

// ── Password reset ─────────────────────────────────────────────────────────────

export const forgotPassword  = (email)                => request('/auth/forgot-password',  { method: 'POST', body: JSON.stringify({ email }) })
export const resetPassword   = (token, new_password)  => request('/auth/reset-password',   { method: 'POST', body: JSON.stringify({ token, new_password }) })

// ── Pipeline visibility ────────────────────────────────────────────────────────

export const setPipelineVisibility = (jobId, visibility) =>
  request(`/pipeline/${jobId}/visibility?visibility=${encodeURIComponent(visibility)}`, { method: 'PATCH' })

// ── Leads (CRM) ────────────────────────────────────────────────────────────────

export const getLeads    = ()          => request('/leads')
export const createLead  = (data)      => request('/leads',     { method: 'POST',   body: JSON.stringify(data) })
export const updateLead  = (id, data)  => request(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
export const deleteLead  = (id)        => request(`/leads/${id}`, { method: 'DELETE' })

// ── Property Units ─────────────────────────────────────────────────────────────

export const getUnits         = ()          => request('/units')
export const createUnit       = (data)      => request('/units',      { method: 'POST',   body: JSON.stringify(data) })
export const bulkCreateUnits  = (units)     => request('/units/bulk', { method: 'POST',   body: JSON.stringify({ units }) })
export const updateUnit       = (id, data)  => request(`/units/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
export const deleteUnit       = (id)        => request(`/units/${id}`, { method: 'DELETE' })

// ── Campaign Performance ───────────────────────────────────────────────────────

export const getPerformance    = (jobId)              => request(`/performance/${jobId}`)
export const upsertWeekActual  = (jobId, week, data)  => request(`/performance/${jobId}/${week}`, { method: 'PUT', body: JSON.stringify(data) })
