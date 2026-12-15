import { useEffect, useState } from 'react'
import { fn, sb } from '../lib/supabase'
import { useSesion } from '../lib/sesion'
import { Aviso, Cargando, Chips } from '../components/comunes'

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
      <header><h1>👤 Perfil</h1><p className="sub">{datos.email_udc}</p></header>
      <form className="tarjeta" onSubmit={guardar}>
        <label>Nombre<input value={datos.nombre || ''} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} /></label>
        <label>Apellidos<input value={datos.apellidos || ''} onChange={(e) => setDatos({ ...datos, apellidos: e.target.value })} /></label>
        <label>Curso actual</label>
        <Chips opciones={{ 1: '1.º', 2: '2.º', 3: '3.º', 4: '4.º' }} valor={String(datos.curso_actual || '')} onChange={(v) => setDatos({ ...datos, curso_actual: v })} />
        <button className="primario">{guardado ? 'Guardado ✓' : 'Guardar'}</button>
      </form>
      <CampusVirtual conectado={perfil.campus_conectado} onCambio={recargarPerfil} />
      <div className="tarjeta">
        <h3>Privacidad</h3>
        <p className="nota">Tus archivos, apuntes y conversaciones son privados: solo tú puedes verlos. Los materiales del campus son de tus profesores, así que no se comparten con nadie más. Puedes borrar cualquier archivo o asignatura cuando quieras.</p>
      </div>
      <button className="secundario" onClick={() => sb.auth.signOut()}>Cerrar sesión</button>
    </div>
  )
}

function CampusVirtual({ conectado, onCambio }) {
  const [modo, setModo] = useState('token')
  const [token, setToken] = useState('')
  const [usuario, setUsuario] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [ok, setOk] = useState('')

  async function conectar(e) {
    e.preventDefault()
    setError(null)
    setOcupado(true)
    try {
      const r = await fn('campus', modo === 'token' ? { accion: 'conectar', token } : { accion: 'conectar', usuario, contrasena })
      setOk(`Conectado como ${r.nombre}`)
      setContrasena('')
      onCambio()
    } catch (err) {
      setError(err)
    }
    setOcupado(false)
  }

  async function desconectar() {
    await fn('campus', { accion: 'desconectar' })
    setOk('')
    onCambio()
  }

  return (
    <div className="tarjeta">
      <h3>🎓 Campus virtual UDC</h3>
      {conectado ? (
        <>
          <p className="ok">{ok || 'Cuenta conectada'}</p>
          <p className="nota">Desde cada asignatura, en «Campus virtual», puedes sincronizar bibliografía, infografías, lecturas y archivos.</p>
          <button className="secundario" onClick={desconectar}>Desconectar</button>
        </>
      ) : (
        <form onSubmit={conectar}>
          <Chips opciones={{ token: 'Con clave de seguridad', usuario: 'Con usuario y contraseña' }} valor={modo} onChange={setModo} />
          {modo === 'token' ? (
            <>
              <p className="nota">En <a href="https://udconline.udc.gal/user/managetoken.php" target="_blank" rel="noreferrer">udconline.udc.gal › Preferencias › Claves de seguridad</a>, copia la clave del servicio «Moodle mobile web service» y pégala aquí. La clave de «RSS» no sirve.</p>
              <label>Clave<input value={token} onChange={(e) => setToken(e.target.value)} required /></label>
            </>
          ) : (
            <>
              <p className="nota">Tu contraseña se usa una sola vez para obtener una clave de acceso y no se guarda. Si la UDC usa inicio de sesión único, esta opción puede no funcionar: usa la clave de seguridad.</p>
              <label>Usuario UDC (prueba también con el correo completo)<input value={usuario} onChange={(e) => setUsuario(e.target.value)} required /></label>
              <label>Contraseña<input type="password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} required /></label>
            </>
          )}
          <Aviso error={error} />
          <button className="primario" disabled={ocupado}>{ocupado ? 'Conectando…' : 'Conectar'}</button>
        </form>
      )}
    </div>
  )
}
