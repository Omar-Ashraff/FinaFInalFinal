import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { ToastProvider } from './components/Toast.jsx'
import App from './App.jsx'
import Login from './pages/Login.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import ModeratorDashboard from './pages/moderator/ModeratorDashboard.jsx'
import RepDashboard from './pages/rep/RepDashboard.jsx'
import Lenis from 'lenis'
import './index.css'

// Buttery, video-like smooth scrolling across the whole app.
if (typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const lenis = new Lenis({
    duration: 1.1,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
  })
  const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf) }
  requestAnimationFrame(raf)
}

const ROLE_HOME = {
  main_admin:   '/admin',
  admin:        '/admin',
  moderator:    '/moderator',
  company_rep:  '/rep',
  company_user: '/app',
}

function RequireAuth({ children }) {
  const { isAuthenticated } = useAuth()
  return isAuthenticated ? children : <Navigate to="/login" replace />
}

function RequireRole({ roles, children }) {
  const { user, isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!roles.includes(user.role)) return <Navigate to={ROLE_HOME[user.role] || '/app'} replace />
  return children
}

function RootRedirect() {
  const { user, isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <Navigate to={ROLE_HOME[user.role] || '/app'} replace />
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password"  element={<ResetPassword />} />

          <Route path="/admin" element={
            <RequireRole roles={['main_admin', 'admin']}>
              <AdminDashboard />
            </RequireRole>
          } />

          <Route path="/moderator" element={
            <RequireRole roles={['main_admin', 'admin', 'moderator']}>
              <ModeratorDashboard />
            </RequireRole>
          } />

          <Route path="/rep" element={
            <RequireRole roles={['main_admin', 'admin', 'company_rep']}>
              <RepDashboard />
            </RequireRole>
          } />

          <Route path="/app" element={
            <RequireAuth>
              <App />
            </RequireAuth>
          } />

          <Route path="*" element={<RootRedirect />} />
        </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
)
