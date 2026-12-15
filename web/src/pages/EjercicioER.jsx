import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { fn, NIVELES, sb } from '../lib/supabase'
import { Aviso, Cargando, Markdown } from '../components/comunes'
import EditorER, { modeloVacio } from '../components/EditorER'

export default function EjercicioER() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [ej, setEj] = useState(null)
  const [modelo, setModelo] = useState(null)
  const [guardado, setGuardado] = useState(true)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [verSolucion, setVerSolucion] = useState(false)
  const [error, setError] = useState(null)
  const temporizador = useRef()

  useEffect(() => {
    sb.from('ejercicios_er').select('*').eq('id', id).single().then(({ data }) => {
      setEj(data)
      setModelo(data?.modelo_alumno || modeloVacio())
    })
  }, [id])

  // Guardado automático del modelo del alumno
  function cambiar(nuevo) {
    setModelo(nuevo)
    setGuardado(false)
    clearTimeout(temporizador.current)
    temporizador.current = setTimeout(async () => {
      await sb.from('ejercicios_er').update({ modelo_alumno: nuevo }).eq('id', id)
      setGuardado(true)
    }, 1200)
  }

  async function corregir() {
    setError(null)
    setCorrigiendo(true)
    try {
      const r = await fn('er', { accion: 'corregir', ejercicio_id: id, modelo })
      setEj({ ...ej, correccion: r.correccion, nota: r.nota, modelo_alumno: modelo })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setError(err)
    }
    setCorrigiendo(false)
  }

  async function borrar() {
    if (!confirm('¿Borrar este ejercicio?')) return
    await sb.from('ejercicios_er').delete().eq('id', id)
    navigate(`/asignatura/${ej.matricula_id}`)
  }

  if (!ej || !modelo) return <Cargando />
  const c = ej.correccion

  return (
    <div className="pagina">
      <Link to={`/asignatura/${ej.matricula_id}`} className="volver">‹ Modelos E-R</Link>
      <header>
        <h1>🧩 {ej.titulo}</h1>
        <p className="sub">Modelo entidad-relación · Nivel {NIVELES[ej.nivel]}</p>
      </header>

      {c && (
        <div className="tarjeta">
          <div className="fila">
            <h3>Corrección</h3>
            <h2 className={ej.nota >= 5 ? 'nota-ok' : 'nota-mal'}>{String(ej.nota).replace('.', ',')}</h2>
          </div>
          <p>{c.resumen}</p>
          {c.aciertos?.length > 0 && (
            <details open><summary>✅ Bien hecho ({c.aciertos.length})</summary>
              <ul>{c.aciertos.map((a, i) => <li key={i}>{a}</li>)}</ul>
            </details>
          )}
          {c.errores?.length > 0 && (
            <details open><summary>❌ A mejorar ({c.errores.length})</summary>
              {c.errores.map((e, i) => (
                <p key={i} className="fuente"><strong>{e.elemento}:</strong> {e.problema}<br /><small>💡 {e.sugerencia}</small></p>
              ))}
            </details>
          )}
        </div>
      )}

      <details className="tarjeta" open={!c}>
        <summary><strong>📄 Enunciado</strong></summary>
        <Markdown texto={ej.enunciado} />
        {ej.url_video && <p className="nota">Basado en <a href={ej.url_video} target="_blank" rel="noreferrer">este vídeo</a>.</p>}
      </details>

      <div className="fila">
        <h3>Tu modelo</h3>
        <small className="nota">{guardado ? 'Guardado ✓' : 'Guardando…'}</small>
      </div>
      <EditorER modelo={modelo} onChange={cambiar} />

      <Aviso error={error} />
      <button className="primario" onClick={corregir} disabled={corrigiendo || !modelo.entidades.length}>
        {corrigiendo ? 'Corrigiendo…' : '✔️ Corregir mi modelo'}
      </button>

      <button className="secundario" onClick={() => setVerSolucion(!verSolucion)}>
        {verSolucion ? 'Ocultar solución' : '👀 Ver solución'}
      </button>
      {verSolucion && (
        <div className="tarjeta">
          <h3>Solución propuesta</h3>
          <p className="nota">Puede haber otras soluciones correctas: la corrección las tiene en cuenta.</p>
          <EditorER modelo={ej.solucion} soloLectura alto="50vh" />
          {ej.solucion.explicacion && <Markdown texto={ej.solucion.explicacion} />}
        </div>
      )}

      <div className="dos">
        <button className="secundario" onClick={() => { if (confirm('¿Borrar tu modelo y empezar de cero?')) cambiar(modeloVacio()) }}>Empezar de nuevo</button>
        <button className="peligro" onClick={borrar}>Borrar ejercicio</button>
      </div>
    </div>
  )
}
