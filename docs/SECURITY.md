# MARKESTATE — Security Measures & Rate Limiting

A consolidated reference of every security control in the platform: authentication,
authorization, rate limiting, input validation, data scoping, and the known
limitations. Every item below maps to real code in the repository.

---

## 1. Summary table

| Category | Control | Where |
|---|---|---|
| Authentication | JWT (HS256, 24 h), bcrypt password hashing | `auth_utils.py` |
| Session revocation | `token_version` claim invalidates all old tokens | `auth_utils.py`, `models.py` |
| Brute-force defense | Dual login rate limit (per-IP + per-email) | `rate_limit.py`, `routers/auth.py` |
| API abuse defense | Sliding-window limits on pipeline / chat / agents | `rate_limit.py`, `main.py` |
| Input validation | Pydantic validators (email, password, role, name) | `schemas.py` |
| Upload safety | Extension allowlist, size cap, filename sanitization | `main.py` |
| Authorization | 5-role RBAC, dependency guards | `auth_utils.py`, routers |
| Data isolation | Every query scoped by company_id / role | all routers |
| Run access control | `_can_view_job` scoping on result + report + PDF | `main.py` |
| Account enumeration | Forgot-password returns 200 regardless | `routers/auth.py` |
| Password reset | Single-use tokens, 1 h expiry, session invalidation | `routers/auth.py` |
| CORS | Explicit origin allowlist | `main.py` |
| Frontend session | Auto-logout + redirect on any 401 | `frontend/src/api.js` |
| Secrets | JWT secret + API key from `.env` (gitignored) | `.env`, `auth_utils.py` |

---

## 2. Authentication

### 2.1 Password storage
- Hashed with **bcrypt** via `passlib` (`CryptContext(schemes=["bcrypt"])`).
- Plaintext passwords are never stored or logged.
- Verification is constant-time through passlib.

### 2.2 JSON Web Tokens
- Algorithm **HS256**, signed with `JWT_SECRET` from the environment.
- Lifetime **24 hours** (`TOKEN_HOURS = 24`), `exp` claim enforced on decode.
- Claims: `sub` (user id), `role`, `tv` (token version).
- Transported as a `Bearer` token in the `Authorization` header.
- `HTTPBearer(auto_error=False)` so unauthenticated requests get a clean 401, not a
  framework error.

### 2.3 JWT secret hardening
- Read from `JWT_SECRET` env var; `load_dotenv()` runs at the top of `main.py` so it
  is loaded before `auth_utils` reads it.
- On import, the app **warns loudly** if the secret is the insecure default or shorter
  than 32 chars, with the exact command to generate a strong one.
- A strong 64-hex-char secret is provisioned in `backend/.env` (gitignored).

### 2.4 Session revocation (token versioning)
The single most important non-obvious control. Each user row has a `token_version`
integer; every issued token embeds it as the `tv` claim. On every authenticated
request, `get_current_user` compares the token's `tv` to the user's current
`token_version` and rejects on mismatch.

Bumping `token_version` instantly invalidates **all** outstanding tokens for that
user. It is bumped on:
- **Logout** (`POST /auth/logout`)
- **Password reset** (`POST /auth/reset-password`)
- **Admin password change** (`PATCH /admin/users/{id}` with a new password)

This gives stateless JWTs a working server-side "kill switch" without a session store.

---

## 3. Rate limiting

### 3.1 Mechanism
A **sliding-window, in-memory** limiter (`rate_limit.py`). For each (bucket, key) it
keeps a list of request timestamps, evicts entries older than the window, and rejects
with **HTTP 429** plus a human-readable retry time (`"Try again in 4m 12s"`) once the
count reaches the limit.

```
_check(bucket, key):
    drop timestamps older than window
    if count >= limit:  raise 429 with remaining wait
    append now
```

### 3.2 Configured limits

| Bucket | Limit | Window | Keyed by | Protects |
|---|---|---|---|---|
| `login_ip` | 20 | 15 min | client IP | login brute-force from one source |
| `login_email` | 10 | 15 min | target email | password-spray against one account |
| `pipeline` | 10 | 1 hour | user id or IP | expensive pipeline runs + `/agents/*` |
| `chat` | 60 | 1 hour | user id or IP | LLM chat cost abuse |

### 3.3 Keying strategy
- **Authenticated endpoints** (`check_limit`): keyed by `user_id` when present,
  otherwise falling back to client IP. So a logged-in user's quota follows them across
  devices, and anonymous callers are limited by IP.
- **Login** (`check_login_limit`): runs **two** independent checks per attempt, IP and
  email, **before any database work**, so the limiter itself can't be used to probe
  whether an account exists or to hammer the password hash.

### 3.4 Coverage
Rate limiting is applied to: `POST /auth/login`, `POST /pipeline/run`, all
`POST /agents/*` standalone endpoints, and `POST /chat`. Stats are exposed (counts
only, no keys) via `GET /health/detailed` for admins.

---

## 4. Input validation

Pydantic v2 validators reject bad input before it reaches business logic
(`schemas.py`):

| Field | Rule |
|---|---|
| email | lowercased, trimmed, regex `^[^@\s]+@[^@\s]+\.[^@\s]+$` |
| password | minimum 8 characters (create + update + reset) |
| role | allowlist: main_admin / admin / moderator / company_rep / company_user |
| name | non-empty after trim |
| lead stage | allowlist of the 7 funnel stages |
| unit status | allowlist: available / reserved / sold (single + bulk) |
| pipeline visibility | allowlist: private / company |

---

## 5. File upload safety

`POST /pipeline/run` enforces (`main.py`):

| Control | Value |
|---|---|
| Extension allowlist | `.csv`, `.xlsx`, `.xls` only → 400 otherwise |
| Size cap | `MAX_UPLOAD_MB` (default **20 MB**) → 413 otherwise |
| Filename sanitization | `pathlib.Path(...).name` strips any path components |
| Run-name cap | trimmed to 80 chars |

Size is checked after reading bytes against the configured byte cap; the extension
check happens before the read.

---

## 6. Authorization (RBAC)

### 6.1 Roles
`main_admin`, `admin`, `moderator`, `company_rep`, `company_user`.

### 6.2 Dependency guards
Reusable FastAPI dependencies enforce role at the route level:

```
require_admin       = main_admin, admin
require_main_admin  = main_admin
require_moderator   = main_admin, admin, moderator
require_rep         = main_admin, admin, company_rep
```

### 6.3 Privilege-escalation guards
- Only **main_admin** can create or assign admin-level roles (a plain admin cannot
  mint another admin).
- main_admin accounts cannot be modified by non-main-admins, and cannot be deleted at
  all.
- Reps can only create `company_user` / `company_rep` within their own company.
- Users cannot deactivate or remove themselves (no self-lockout).

### 6.4 Capability matrix

| Capability | main_admin | admin | moderator | company_rep | company_user |
|---|:-:|:-:|:-:|:-:|:-:|
| Manage admin accounts | ✓ | — | — | — | — |
| Manage users / companies | ✓ | ✓ | — | — | — |
| Assign moderators | ✓ | ✓ | — | — | — |
| Platform analytics + health | ✓ | ✓ | — | — | — |
| View assigned companies (read-only) | ✓ | ✓ | ✓ | — | — |
| Manage own company team | ✓ | ✓ | — | ✓ | — |
| Run pipeline | ✓ | ✓ | ✓ | ✓ | ✓ |
| See all company runs | ✓ | ✓ | assigned | own company | shared only |
| Share / unshare a run | ✓ | ✓ | — | ✓ | — |
| CRM write | ✓ | ✓ | — | ✓ | own leads |
| Units write | ✓ | ✓ | — | ✓ | — (read) |

---

## 7. Data isolation & object-level access

### 7.1 Tenant scoping
Every data query is filtered by `company_id` and/or role. A `company_user` sees only
their own leads; reps and moderators are bounded to their company / assigned
companies; cross-tenant reads are not possible through the API.

### 7.2 Pipeline run access control
`GET /pipeline/result/{id}`, `GET /pipeline/report/{id}` and the PDF endpoint all run
through `_can_view_job(user, job, db)`, which mirrors the scoping of
`/pipeline/history`:

```
anonymous run (no user_id/company_id)      → public
owner (job.user_id == user.id)             → allow
main_admin / admin                         → allow
company_rep   → allow if job.company_id == user.company_id
moderator     → allow if assigned to job.company_id
company_user  → allow only if same company AND visibility == "company"
otherwise                                  → 403
```

This closed a real hole: before the fix, anyone with a job UUID could fetch another
company's full campaign result and PDF. Now access is enforced per object, and the
share toggle (`PATCH /pipeline/{id}/visibility`) is itself restricted to
reps/admins.

---

## 8. Account enumeration & password reset

- **Forgot-password** always returns the same 200 message
  ("If that email exists, a reset link has been sent.") whether or not the email
  exists, so it cannot be used to discover registered accounts.
- Reset tokens are `secrets.token_urlsafe(32)`, **single-use**, expire in **1 hour**,
  and any prior unused tokens for that user are invalidated when a new one is issued.
- Completing a reset bumps `token_version`, logging out every existing session.
- Without SMTP configured, the reset link is returned as a `dev_link` for local
  testing only.

---

## 9. Transport & frontend

- **CORS**: explicit origin allowlist (`localhost`/`127.0.0.1` on ports 5173 and
  3000), `allow_credentials=True`. Not a wildcard.
- **Frontend session handling** (`api.js`): any `401` on an authenticated request
  clears the stored token + user and redirects to `/login`, so an expired or revoked
  token never leaves the user on a silently-broken screen. The login request itself is
  excluded from this auto-logout.
- Tokens are stored in `localStorage` (`mk_token`, `mk_user`).

---

## 10. Secrets management

| Secret | Source | Notes |
|---|---|---|
| `JWT_SECRET` | `backend/.env` | 64 hex chars; import-time warning if weak/default |
| `ANTHROPIC_API_KEY` | `backend/.env` | LLM calls; absence triggers rule-based fallback |
| SMTP creds (optional) | `backend/.env` | reset emails; absent → dev link returned |

`.env` and `*.db` are gitignored. An `.env.example` documents the required keys
without values.

---

## 11. Known limitations & hardening roadmap

Honest disclosure for the defense, and the production path:

| Limitation | Impact | Production fix |
|---|---|---|
| Rate limiter is **in-memory, per-process** | Resets on restart; not shared across workers | Move to Redis-backed limiter |
| Tokens in `localStorage` | Readable by JS (XSS exposure) | httpOnly secure cookies + CSRF token |
| No refresh-token rotation | 24 h tokens valid until expiry/revocation | Short access + rotating refresh tokens |
| SQLite single-file DB | Single-writer, no row-level security | PostgreSQL with connection pooling |
| No audit log | Admin actions not recorded | Append-only audit trail table |
| No 2FA | Password-only auth | TOTP / WebAuthn second factor |
| CORS allows localhost only | Dev-oriented | Environment-driven origin list per deploy |

---

*Generated from source analysis of `auth_utils.py`, `routers/auth.py`, `rate_limit.py`,
`main.py`, `schemas.py`, `models.py`, and `frontend/src/api.js`.*
