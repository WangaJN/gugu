import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import './i18n/index.ts' // set up translations before anything draws
import './pwa/install.ts' // start listening for "can install" early
import './index.css'
import { PatientApp } from './patient/PatientApp.tsx'
import { SetupScreen } from './patient/screens/SetupScreen.tsx'

// LAZY LOADING: the dashboard's code (charts, tables…) is only downloaded
// when someone opens /admin. Grandma's phone never downloads it.
// (This is about speed, NOT security — security is enforced by the database.)
const AdminApp = lazy(() => import('./admin/AdminApp.tsx'))

// ROUTING: which component to show for which web address.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PatientApp />} />
        <Route path="/setup" element={<SetupScreen />} />
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<p className="admin-loading">Loading dashboard…</p>}>
              <AdminApp />
            </Suspense>
          }
        />
        <Route path="*" element={<PatientApp />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
