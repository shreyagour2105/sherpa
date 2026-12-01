import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CadLessonWorkspace } from './features/player/CadLessonWorkspace'
import { CataloguePage } from './pages/CataloguePage'
import { LandingPage } from './pages/LandingPage'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/courses" element={<CataloguePage />} />
        <Route path="/lessons/cad-sketch-extrude" element={<CadLessonWorkspace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
