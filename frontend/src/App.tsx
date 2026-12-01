import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { AboutPage } from './pages/AboutPage'
import { CataloguePage } from './pages/CataloguePage'
import { CourseDetailPage } from './pages/CourseDetailPage'
import { GeneratePage } from './pages/GeneratePage'
import { LandingPage } from './pages/LandingPage'
import { LearnPage } from './pages/LearnPage'
import { NotFoundPage } from './pages/NotFoundPage'

/** Old links (/lessons/:id) keep working. */
function LegacyLessonRedirect() {
  const { lessonId } = useParams()
  return <Navigate to={`/learn/${lessonId ?? ''}`} replace />
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/courses" element={<CataloguePage />} />
        <Route path="/courses/:courseId" element={<CourseDetailPage />} />
        <Route path="/learn/:lessonId" element={<LearnPage />} />
        <Route path="/lessons/:lessonId" element={<LegacyLessonRedirect />} />
        <Route path="/generate" element={<GeneratePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
