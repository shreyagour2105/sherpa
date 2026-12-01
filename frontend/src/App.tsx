import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CadLessonWorkspace } from './features/player/CadLessonWorkspace'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/lessons/cad-sketch-extrude" replace />} />
        <Route path="/lessons/cad-sketch-extrude" element={<CadLessonWorkspace />} />
        <Route path="*" element={<Navigate to="/lessons/cad-sketch-extrude" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
