import { useState } from 'react'
import { sb } from '../lib/supabase'
import { Aviso } from '../components/comunes'

export default function Login() {
  const [modo, setModo] = useState('entrar')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState(null)
  const [info, setInfo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    setError(null)
    setInfo('')
    if (!/@(udc\.es|udc\.gal)$/i.test(email.trim())) return setError('Usa tu correo de la UDC (@udc.es o @udc.gal)')
    setOcupado(true)
    try {
      if (modo === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pass })
        if (error) throw error
      } else {
        const { error } = await sb.auth.signUp({
          email: email.trim(), password: pass,
          options: { data: { nombre }, emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        setInfo('Te hemos enviado un correo para confirmar la cuenta. Ábrelo y vuelve aquí para entrar.')
      }
    } catch (err) {
      setError(err.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos' : err)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="login">
      <div className="logo">🏃‍♀️📚</div>
      <h1>Estudio CAFD</h1>
      <p className="sub">Apuntes, test y profesor virtual para el Grado en Ciencias de la Actividad Física y del Deporte · UDC</p>
      <form onSubmit={enviar} className="tarjeta">
        {modo === 'registro' && (
          <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} required /></label>
        )}
        <label>Correo UDC<input type="email" placeholder="nombre.apellido@udc.es" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Contraseña<input type="password" minLength={8} value={pass} onChange={(e) => setPass(e.target.value)} required /></label>
        <Aviso error={error} />
        {info && <div className="ok">{info}</div>}
        <button className="primario" disabled={ocupado}>{modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}</button>
        <button type="button" className="enlace" onClick={() => setModo(modo === 'entrar' ? 'registro' : 'entrar')}>
          {modo === 'entrar' ? '¿Primera vez? Crea tu cuenta' : 'Ya tengo cuenta'}
        </button>
      </form>
      <p className="nota">Esta contraseña es solo de esta app. La conexión con el campus virtual se hace después, desde Perfil.</p>
    </div>
  )
}
