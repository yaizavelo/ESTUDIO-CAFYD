import { NavLink, Route, Routes } from 'react-router-dom'
import { useSesion } from './lib/sesion'
import { Cargando } from './components/comunes'
import Login from './pages/Login'
import Inicio from './pages/Inicio'
import Asignatura from './pages/Asignatura'
import Material from './pages/Material'
import Profesor from './pages/Profesor'
import Repaso from './pages/Repaso'
import Perfil from './pages/Perfil'
import EjercicioER from './pages/EjercicioER'

export default function App() {
  const { sesion } = useSesion()
  if (sesion === undefined) return <Cargando />
  if (!sesion) return <Login />

  return (
    <div className="app">
      <main>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/asignatura/:id" element={<Asignatura />} />
          <Route path="/material/:id" element={<Material />} />
          <Route path="/material/:id/profesor" element={<Profesor />} />
          <Route path="/repaso" element={<Repaso />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="/er/:id" element={<EjercicioER />} />
        </Routes>
      </main>
      <nav className="barra">
        <NavLink to="/" end>📚<span>Asignaturas</span></NavLink>
        <NavLink to="/repaso">🔁<span>Repaso</span></NavLink>
        <NavLink to="/perfil">👤<span>Perfil</span></NavLink>
      </nav>
    </div>
  )
}
