import { Navigate, Route, Routes } from 'react-router'
import type { ReactNode } from 'react'
import './admin.css'
import { AdminAuthProvider, useAdminAuth } from './auth.tsx'
import { AdminLayout } from './AdminLayout.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { RegisterPage } from './pages/RegisterPage.tsx'
import { WaitingPage } from './pages/WaitingPage.tsx'
import { DashboardPage } from './pages/DashboardPage.tsx'
import { ReadingsPage } from './pages/ReadingsPage.tsx'
import { ReadingDetailPage } from './pages/ReadingDetailPage.tsx'
import { TrendsPage } from './pages/TrendsPage.tsx'
import { RemindersPage } from './pages/RemindersPage.tsx'
import { PatientPage } from './pages/PatientPage.tsx'
import { PeoplePage } from './pages/PeoplePage.tsx'
import { ImportPage } from './pages/ImportPage.tsx'
import { FlagsPage } from './pages/FlagsPage.tsx'

// A PROTECTED ROUTE: only shows its page to an approved caregiver.
// (The database enforces the same rules on every request regardless.)
function RequireCaregiver({ children }: { children: ReactNode }) {
  const auth = useAdminAuth()
  if (auth.loading) return <p className="admin-loading">Loading…</p>
  if (!auth.session) return <Navigate to="/admin/login" replace />
  if (!auth.profile || auth.profile.kind === 'patient' || auth.profile.status !== 'active' || !auth.patientId) {
    return <WaitingPage />
  }
  return <>{children}</>
}

function RequireOwner({ children }: { children: ReactNode }) {
  const auth = useAdminAuth()
  if (!auth.isOwner) {
    return <p className="admin-notice">Only the owner can open this page.</p>
  }
  return <>{children}</>
}

export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route
          element={
            <RequireCaregiver>
              <AdminLayout />
            </RequireCaregiver>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="readings" element={<ReadingsPage />} />
          <Route path="readings/:readingId" element={<ReadingDetailPage />} />
          <Route path="trends" element={<TrendsPage />} />
          <Route path="flags" element={<FlagsPage />} />
          <Route path="reminders" element={<RemindersPage />} />
          <Route path="patient" element={<RequireOwner><PatientPage /></RequireOwner>} />
          <Route path="people" element={<RequireOwner><PeoplePage /></RequireOwner>} />
          <Route path="import" element={<RequireOwner><ImportPage /></RequireOwner>} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AdminAuthProvider>
  )
}
