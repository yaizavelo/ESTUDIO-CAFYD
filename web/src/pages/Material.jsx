import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { fn, NIVELES, sb, TIPOS } from '../lib/supabase'
import { Aviso, Cargando, Markdown, Vacio } from '../components/comunes'
import RepasoTarjetas from '../components/RepasoTarjetas'
import { atascado } from './Asignatura'

export default function Material() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [mat, setMat] = useState(null)
  const [fuentes, setFuentes] = useState([])
  const estadoRef = useRef(null)
  estadoRef.current = mat?.estado

  async function cargar() {
    const { data } = await sb.from('materiales')
      .select('*, matriculas(id, fecha_examen, asignaturas(nombre)), material_archivo(archivo_id, archivos(nombre))')
      .eq('id', id).single()
    setMat(data)
    const { data: f } = await sb.from('material_fuente').select('fragmento_usado, fuentes_externas(titulo, doi_o_url, tipo)').eq('material_id', id)
    setFuentes(f || [])
  }

  useEffect(() => {
    cargar()
    // Avisar en cuanto termine la generación
    const canal = sb.channel(`material-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'materiales', filter: `id=eq.${id}` }, () => cargar())
      .subscribe()
    const intervalo = setInterval(() => { if (estadoRef.current === 'generando') cargar() }, 8000)
    return () => { sb.removeChannel(canal); clearInterval(intervalo) }
  }, [id])

  const [regenerando, setRegenerando] = useState(false)
  async function regenerar() {
    setRegenerando(true)
    try {
      const r = await fn('generar-material', {
        matricula_id: mat.matriculas.id, tipo: mat.tipo, nivel: mat.nivel_preparacion, titulo: mat.titulo,
        archivo_ids: mat.material_archivo.map((x) => x.archivo_id),
      })
      await sb.from('materiales').delete().eq('id', mat.id)
      navigate(`/material/${r.material_id}`, { replace: true })
    } catch (err) {
      alert(err.message)
    }
    setRegenerando(false)
  }

  async function borrar() {
    if (!confirm('¿Borrar este material?')) return
    await sb.from('materiales').delete().eq('id', id)
    navigate(`/asignatura/${mat.matriculas.id}`)
  }

  if (!mat) return <Cargando />

  return (
    <div className="pagina">
      <Link to={`/asignatura/${mat.matriculas.id}`} className="volver">‹ {mat.matriculas.asignaturas.nombre}</Link>
      <header className="hero" style={{ '--grad': `linear-gradient(135deg, ${TIPOS[mat.tipo].color}, color-mix(in srgb, ${TIPOS[mat.tipo].color} 55%, #ff4fa3))` }}>
        <span className="hero-etiqueta">{TIPOS[mat.tipo].icono} {TIPOS[mat.tipo].nombre}</span>
        <h1>{mat.titulo}</h1>
        <p className="hero-dato">Nivel {NIVELES[mat.nivel_preparacion]}{mat.version > 1 ? ` · versión ${mat.version}` : ''}</p>
      </header>

      {mat.estado === 'generando' && !atascado(mat) && (
        <div className="tarjeta"><Cargando texto="Preparando tu material con tus archivos y buscando pinceladas en fuentes fiables. Suele tardar 1–3 minutos; puedes salir y volver." /></div>
      )}
      {(mat.estado === 'error' || atascado(mat)) && (
        <>
          <Aviso error={`No se pudo generar: ${mat.error || 'se quedó a medias'}`} />
          <button className="primario" onClick={regenerar} disabled={regenerando}>{regenerando ? 'Enviando…' : '🔄 Volver a generarlo'}</button>
        </>
      )}

      {mat.estado === 'listo' && (
        <>
          <Link className="primario boton" to={`/material/${id}/profesor`}>🧑‍🏫 Preguntar al profesor virtual</Link>
          {mat.tipo === 'apuntes' && <Apuntes mat={mat} onGuardado={cargar} />}
          {mat.tipo === 'podcast' && <Podcast guion={mat.contenido} />}
          {(mat.tipo === 'test' || mat.tipo === 'desarrollo') && <Cuestionario mat={mat} />}
          {mat.tipo === 'flashcards' && <Flashcards mat={mat} />}

          {fuentes.length > 0 && (
            <div className="tarjeta">
              <h3>Pinceladas y fuentes</h3>
              {fuentes.map((f, i) => (
                <p key={i} className="fuente">
                  <a href={f.fuentes_externas.doi_o_url} target="_blank" rel="noreferrer">{f.fuentes_externas.titulo}</a>
                  <small> · {f.fuentes_externas.tipo === 'cientifico' ? 'científico' : 'divulgación'}</small>
                  {f.fragmento_usado && <span><br />{f.fragmento_usado}</span>}
                </p>
              ))}
            </div>
          )}
          <p className="nota">Hecho con: {mat.material_archivo.map((x) => x.archivos?.nombre).filter(Boolean).join(', ')}</p>
        </>
      )}
      <button className="peligro" onClick={borrar}>Borrar material</button>
    </div>
  )
}

function Apuntes({ mat, onGuardado }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(mat.contenido || '')
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    setGuardando(true)
    await sb.from('materiales').update({ contenido: texto, version: mat.version + 1 }).eq('id', mat.id)
    setGuardando(false)
    setEditando(false)
    onGuardado()
  }

  return (
    <div className="tarjeta">
      <div className="dos">
        {editando
          ? <><button className="primario" onClick={guardar} disabled={guardando}>Guardar</button><button className="secundario" onClick={() => { setTexto(mat.contenido); setEditando(false) }}>Cancelar</button></>
          : <button className="secundario" onClick={() => setEditando(true)}>✏️ Editar apuntes</button>}
      </div>
      {editando
        ? <textarea className="editor" value={texto} onChange={(e) => setTexto(e.target.value)} />
        : <Markdown texto={mat.contenido} />}
    </div>
  )
}

function Podcast({ guion }) {
  const lineas = (guion || '').split('\n')
    .map((l) => l.match(/^\s*\*\*(Ana|Pablo):\*\*\s*(.+)/))
    .filter(Boolean)
    .map((m) => ({ voz: m[1], texto: m[2] }))
  const [actual, setActual] = useState(-1)
  const [velocidad, setVelocidad] = useState(1)
  const parar = useRef(false)

  function voces() {
    const todas = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('es'))
    return { Ana: todas[0], Pablo: todas[1] || todas[0] }
  }

  function decir(i) {
    if (parar.current || i >= lineas.length) { setActual(-1); return }
    setActual(i)
    const u = new SpeechSynthesisUtterance(lineas[i].texto.replace(/\[\d+\]/g, ''))
    const v = voces()[lineas[i].voz]
    if (v) u.voice = v
    u.lang = 'es-ES'
    u.rate = velocidad
    u.pitch = lineas[i].voz === 'Ana' ? 1.1 : 0.9
    u.onend = () => decir(i + 1)
    speechSynthesis.speak(u)
  }

  function play(desde = 0) {
    speechSynthesis.cancel()
    parar.current = false
    decir(desde)
  }
  function stop() {
    parar.current = true
    speechSynthesis.cancel()
    setActual(-1)
  }
  useEffect(() => () => speechSynthesis.cancel(), [])

  if (!lineas.length) return <Markdown texto={guion} />
  return (
    <div className="tarjeta">
      <div className="dos">
        {actual < 0 ? <button className="primario" onClick={() => play(0)}>▶️ Escuchar</button> : <button className="secundario" onClick={stop}>⏹ Parar</button>}
        <select value={velocidad} onChange={(e) => setVelocidad(Number(e.target.value))}>
          <option value={0.9}>0,9×</option><option value={1}>1×</option><option value={1.2}>1,2×</option><option value={1.5}>1,5×</option>
        </select>
      </div>
      <p className="nota">Se lee con las voces de tu dispositivo. Toca una frase para empezar desde ahí.</p>
      {lineas.map((l, i) => (
        <p key={i} className={`linea ${l.voz.toLowerCase()} ${i === actual ? 'sonando' : ''}`} onClick={() => play(i)}>
          <strong>{l.voz}:</strong> {l.texto}
        </p>
      ))}
    </div>
  )
}

function Cuestionario({ mat }) {
  const [preguntas, setPreguntas] = useState(null)
  const [respuestas, setRespuestas] = useState({})
  const [resultado, setResultado] = useState(null)
  const [intentos, setIntentos] = useState([])
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(null)
  const inicio = useRef(Date.now())

  async function cargar() {
    const { data } = await sb.from('preguntas').select('*, opciones(id, texto, orden)').eq('material_id', mat.id).order('orden')
    setPreguntas((data || []).map((p) => ({ ...p, opciones: (p.opciones || []).sort((a, b) => a.orden - b.orden) })))
    const { data: i } = await sb.from('intentos').select('fecha, nota').eq('material_id', mat.id).order('fecha', { ascending: false }).limit(5)
    setIntentos(i || [])
  }
  useEffect(() => { cargar() }, [mat.id])

  async function corregir() {
    setOcupado(true)
    setError(null)
    try {
      const r = await fn('corregir', {
        material_id: mat.id,
        tiempo: Math.round((Date.now() - inicio.current) / 1000),
        respuestas: Object.entries(respuestas).map(([pregunta_id, respuesta_dada]) => ({ pregunta_id, respuesta_dada })),
      })
      setResultado(r)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      cargar()
    } catch (err) {
      setError(err)
    }
    setOcupado(false)
  }

  function repetir() {
    setResultado(null)
    setRespuestas({})
    inicio.current = Date.now()
  }

  if (!preguntas) return <Cargando />
  if (!preguntas.length) return <Vacio>Este cuestionario no tiene preguntas.</Vacio>
  const porPregunta = Object.fromEntries((resultado?.resultado || []).map((r) => [r.pregunta_id, r]))

  return (
    <>
      {resultado && (
        <div className="tarjeta centro">
          <h2 className={resultado.nota >= 5 ? 'nota-ok' : 'nota-mal'}>{Number(resultado.nota).toFixed(2).replace('.', ',')}</h2>
          <p>{resultado.nota >= 9 ? '¡Nivel matrícula!' : resultado.nota >= 7 ? '¡Notable!' : resultado.nota >= 5 ? 'Aprobado, ¡a por más!' : 'Toca repasar un poco más'}</p>
          <button className="secundario" onClick={repetir}>Repetir</button>
        </div>
      )}
      {!resultado && intentos.length > 0 && (
        <p className="nota">Notas anteriores: {intentos.map((i) => String(i.nota).replace('.', ',')).join(' · ')}</p>
      )}
      {preguntas.map((p, n) => {
        const r = porPregunta[p.id]
        return (
          <div key={p.id} className={`tarjeta ${r ? (r.es_correcta ? 'acierto' : 'fallo') : ''}`}>
            <p><strong>{n + 1}.</strong> {p.enunciado}</p>
            {p.tipo === 'test' ? p.opciones.map((o) => (
              <label key={o.id} className="opcion">
                <input type="radio" name={p.id} disabled={!!resultado} checked={respuestas[p.id] === o.id}
                  onChange={() => setRespuestas({ ...respuestas, [p.id]: o.id })} />
                {o.texto}
              </label>
            )) : (
              <textarea rows={6} disabled={!!resultado} placeholder="Escribe tu respuesta como en el examen…"
                value={respuestas[p.id] || ''} onChange={(e) => setRespuestas({ ...respuestas, [p.id]: e.target.value })} />
            )}
            {r && (
              <div className="correccion">
                {p.tipo === 'desarrollo' && <p><strong>Puntuación: {String(r.puntuacion).replace('.', ',')}/10</strong></p>}
                {r.correccion_ia && <p>{r.correccion_ia}</p>}
                {p.tipo === 'desarrollo' && p.respuesta_modelo && (
                  <details><summary>Ver respuesta modelo</summary><Markdown texto={p.respuesta_modelo} /></details>
                )}
              </div>
            )}
          </div>
        )
      })}
      <Aviso error={error} />
      {!resultado && (
        <button className="primario" onClick={corregir} disabled={ocupado}>
          {ocupado ? 'Corrigiendo…' : 'Corregir'}
        </button>
      )}
    </>
  )
}

function Flashcards({ mat }) {
  const [tarjetas, setTarjetas] = useState(null)
  const [repasando, setRepasando] = useState(false)

  async function cargar() {
    const { data } = await sb.from('flashcards').select('*').eq('material_id', mat.id).order('proximo_repaso')
    setTarjetas(data || [])
  }
  useEffect(() => { cargar() }, [mat.id])

  if (!tarjetas) return <Cargando />
  const hoy = new Date().toISOString().slice(0, 10)
  const pendientes = tarjetas.filter((t) => t.proximo_repaso <= hoy)

  if (repasando) {
    return <RepasoTarjetas tarjetas={pendientes.length ? pendientes : tarjetas} fechaExamen={mat.matriculas.fecha_examen}
      onFin={() => { setRepasando(false); cargar() }} />
  }
  return (
    <div className="tarjeta">
      <p>{tarjetas.length} tarjetas · <strong>{pendientes.length} para hoy</strong></p>
      <button className="primario" onClick={() => setRepasando(true)}>
        {pendientes.length ? `Repasar las ${pendientes.length} de hoy` : 'Repasar todas igualmente'}
      </button>
      <details>
        <summary>Ver todas</summary>
        {tarjetas.map((t) => (
          <p key={t.id} className="fuente"><strong>{t.anverso}</strong><br />{t.reverso}<br /><small>Caja {t.caja_repaso} · próximo repaso {new Date(t.proximo_repaso).toLocaleDateString('es-ES')}</small></p>
        ))}
      </details>
    </div>
  )
}
