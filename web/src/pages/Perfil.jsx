import { useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { useSesion } from '../lib/sesion'
import { Cargando, Chips } from '../components/comunes'

export default function Perfil() {
  const { perfil, recargarPerfil } = useSesion()
  const [datos, setDatos] = useState(null)
  const [guardado, setGuardado] = useState(false)

  useEffect(() => { if (perfil) setDatos(perfil) }, [perfil])
  if (!datos) return <Cargando />

  async function guardar(e) {
    e.preventDefault()
    await sb.from('perfiles').update({ nombre: datos.nombre, apellidos: datos.apellidos, curso_actual: Number(datos.curso_actual) || null }).eq('id', datos.id)
    setGuardado(true)
    recargarPerfil()
    setTimeout(() => setGuardado(false), 2000)
  }

  return (
    <div className="pagina">
      <header className="hero curso-2"><span className="hero-etiqueta">Tu cuenta</span><h1>👤 {datos.nombre || 'Perfil'}</h1><p className="hero-dato">{datos.email_udc}</p></header>
      <form className="tarjeta" onSubmit={guardar}>
        <label>Nombre<input value={datos.nombre || ''} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} /></label>
        <label>Apellidos<input value={datos.apellidos || ''} onChange={(e) => setDatos({ ...datos, apellidos: e.target.value })} /></label>
        <label>Curso actual</label>
        <Chips opciones={{ 1: '1.º', 2: '2.º', 3: '3.º', 4: '4.º' }} valor={String(datos.curso_actual || '')} onChange={(v) => setDatos({ ...datos, curso_actual: v })} />
        <button className="primario">{guardado ? 'Guardado ✓' : 'Guardar'}</button>
      </form>
      <div className="tarjeta">
        <h3>Privacidad</h3>
        <p className="nota">Tus archivos, apuntes y conversaciones son privados: solo tú puedes verlos. Los materiales de tus profesores que subas no se comparten con nadie más. Puedes borrar cualquier archivo o asignatura cuando quieras.</p>
      </div>
      <button className="secundario" onClick={() => sb.auth.signOut()}>Cerrar sesión</button>
    </div>
  )
}
