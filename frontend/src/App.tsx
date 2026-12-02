import { PathsPage } from './pages/PathsPage'
import { MyLearningPage } from './pages/MyLearningPage'
import { BadgesPage } from './pages/BadgesPage'
import { SettingsPage } from './pages/SettingsPage'
import type React from 'react'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { PageViewTracker } from './components/PageViewTracker'
import { AboutPage } from './pages/AboutPage'
import { CataloguePage } from './pages/CataloguePage'
import { CourseDetailPage } from './pages/CourseDetailPage'
import { GeneratePage } from './pages/GeneratePage'
import { LandingPage } from './pages/LandingPage'
import { DashboardPage } from './pages/DashboardPage'
import { LabPage, LearnPage } from './pages/LearnPage'
import { PracticePage } from './pages/PracticePage'
import { AuthProvider } from './features/auth/AuthContext'
import { AccountPage } from './pages/AccountPage'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ObservabilityPage } from './pages/ObservabilityPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { TermsPage } from './pages/TermsPage'

/** Old links (/lessons/:id) keep working. */
function LegacyLessonRedirect() {
  const { lessonId } = useParams()
  return <Navigate to={`/learn/${lessonId ?? ''}`} replace />
}

/** Static offline preview (VITE_PREVIEW=1): in-page routing, because the host frame has no URL routing. */
const PREVIEW = import.meta.env.VITE_PREVIEW === '1'
const PREVIEW_START = import.meta.env.VITE_PREVIEW_START || '/'
function Router({ children }: { children: React.ReactNode }) {
  return PREVIEW ? <MemoryRouter initialEntries={[PREVIEW_START]}>{children}</MemoryRouter> : <BrowserRouter>{children}</BrowserRouter>
}
if (PREVIEW && typeof document !== 'undefined') document.documentElement.style.setProperty('--preview-banner', '28px')

function PreviewBanner() {
  return (
    <p className="flex h-7 items-center justify-center overflow-hidden bg-[var(--warn-bg)] px-4 text-center text-xs text-[var(--warn-ink)]">
      Offline preview · no Sherpa server is connected, so Ecto answers, hints and lesson generation use reviewed offline content
      and voice is captions only.
    </p>
  )
}

export function App() {
  return (
    <AuthProvider>
      <Router>
        {PREVIEW && <PreviewBanner />}
        <PageViewTracker />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/courses" element={<CataloguePage />} />
          <Route path="/courses/:courseId" element={<CourseDetailPage />} />
          <Route path="/learn/:lessonId" element={<LearnPage />} />
          <Route path="/lab/:lessonId" element={<LabPage />} />
          <Route path="/practice/:courseId" element={<PracticePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/paths" element={<PathsPage />} />
          <Route path="/my-learning" element={<MyLearningPage />} />
          <Route path="/badges" element={<BadgesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/lessons/:lessonId" element={<LegacyLessonRedirect />} />
          <Route path="/generate" element={<GeneratePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/admin/observability" element={<ObservabilityPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Router>
    </AuthProvider>
  )
}

export default App
