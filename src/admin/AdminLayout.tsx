import { NavLink, Outlet } from 'react-router'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useAdminAuth } from './auth.tsx'

// The frame around every dashboard page: navigation + the page (<Outlet/>).
export function AdminLayout() {
  const auth = useAdminAuth()
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  const links = [
    { to: '/admin', label: 'Dashboard', end: true },
    { to: '/admin/readings', label: 'Readings' },
    { to: '/admin/trends', label: 'Trends' },
    { to: '/admin/flags', label: 'Flags' },
    { to: '/admin/reminders', label: 'Reminders' },
    ...(auth.isOwner
      ? [
          { to: '/admin/patient', label: 'Patient & phone' },
          { to: '/admin/people', label: 'People' },
          { to: '/admin/import', label: 'Import' },
        ]
      : []),
  ]

  return (
    <div className="admin">
      <a className="skip-link" href="#admin-main">
        Skip to content
      </a>
      <header className="admin-header">
        <strong className="admin-brand">Gugu · Caregiver dashboard</strong>
        <nav aria-label="Dashboard sections">
          <ul className="admin-nav">
            {links.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} end={link.end}>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="admin-user">
          <span>
            {auth.profile?.displayName || auth.profile?.email} ({auth.role})
          </span>
          <button type="button" className="btn btn--ghost" onClick={() => void auth.signOut()}>
            Sign out
          </button>
        </div>
      </header>

      {needRefresh && (
        <div className="admin-banner" role="status">
          A new version of the dashboard is ready.{' '}
          <button type="button" className="btn" onClick={() => void updateServiceWorker(true)}>
            Update now
          </button>
        </div>
      )}

      <main id="admin-main" className="admin-main">
        <Outlet />
      </main>
    </div>
  )
}
