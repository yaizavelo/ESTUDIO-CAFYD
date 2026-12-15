import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fn, sb } from '../lib/supabase'
import { Aviso, Cargando, Markdown } from '../components/comunes'

export default function Profesor() {
  const { id } = useParams()
  const [mat, setMat] = useState(null)
  const [conv, setConv] = useState(null)
  const [mensajes, setMensajes] = useState([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [error, setError] = useState(null)
  const fin = useRef()

  useEffect(() => {
    (async () => {
      const { data } = await sb.from('materiales').select('id, titulo').eq('id', id).single()
      setMat(data)
      // Retomar la última conversación sobre este material
      const { data: c } = await sb.from('conversaciones').select('id').eq('material_id', id)
        .order('fecha_inicio', { ascending: false }).limit(1).maybeSingle()
      if (c) {
        setConv(c.id)
        const { data: m } = await sb.from('mensajes').select('*').eq('conversacion_id', c.id).order('fecha')
        setMensajes(m || [])
      }
    })()
  }, [id])

  useEffect(() => { fin.current?.scrollIntoView({ behavior: 'smooth' }) }, [mensajes, pensando])

  async function enviar(e) {
    e.preventDefault()
    const pregunta = texto.trim()
    if (!pregunta) return
    setTexto('')
    setError(null)
    setMensajes((m) => [...m, { rol: 'alumno', contenido: pregunta }])
    setPensando(true)
    try {
      const r = await fn('profesor', { material_id: id, conversacion_id: conv, mensaje: pregunta })
      setConv(r.conversacion_id)
      setMensajes((m) => [...m, { rol: 'profesor', contenido: r.respuesta, fuentes_citadas: r.fuentes }])
    } catch (err) {
      setError(err)
    }
    setPensando(false)
  }

  if (!mat) return <Cargando />
  return (
    <div className="pagina chat">
      <Link to={`/material/${id}`} className="volver">‹ {mat.titulo}</Link>
      <header>
        <h1>🧑‍🏫 Profesor virtual</h1>
        <div className="dos">
          <p className="sub">Responde con tus apuntes y te dice de dónde sale cada cosa.</p>
          {conv && <button className="secundario" onClick={() => { setConv(null); setMensajes([]) }}>Nueva</button>}
        </div>
      </header>
      <div className="mensajes">
        {mensajes.length === 0 && (
          <div className="sugerencias">
            {['Explícame lo más importante de este tema', '¿Qué suelen preguntar en el examen?', 'Ponme un ejemplo práctico en el deporte'].map((s) => (
              <button key={s} className="chip" onClick={() => setTexto(s)}>{s}</button>
            ))}
          </div>
        )}
        {mensajes.map((m, i) => (
          <div key={i} className={`burbuja ${m.rol}`}>
            {m.rol === 'profesor' ? <Markdown texto={m.contenido} /> : m.contenido}
            {m.fuentes_citadas?.length > 0 && <small className="citas">📎 {m.fuentes_citadas.join(' · ')}</small>}
          </div>
        ))}
        {pensando && <div className="burbuja profesor"><Cargando texto="Pensando…" /></div>}
        <Aviso error={error} />
        <div ref={fin} />
      </div>
      <form className="caja-chat" onSubmit={enviar}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Pregunta sobre tus apuntes…" />
        <button className="primario" disabled={pensando}>Enviar</button>
      </form>
    </div>
  )
}
