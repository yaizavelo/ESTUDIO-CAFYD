import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { fn, nombreSeguro, NIVELES, sb, TIPOS } from '../lib/supabase'
import { useSesion } from '../lib/sesion'
import { ACEPTADOS, extraerTexto } from '../lib/extraer'
import { Aviso, Cargando, Chips, Vacio } from '../components/comunes'
import ModelosER from '../components/ModelosER'
import { colorAsignatura, emojiAsignatura, NIVELES_EMOJI } from '../lib/estilo'
import AspectosMejorar from '../components/AspectosMejorar'
import Preparacion from '../components/Preparacion'
import { diasHasta } from '../lib/progreso'

export default function Asignatura() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [m, setM] = useState(null)
  const [pestana, setPestana] = useState('materiales')
  const [archivos, setArchivos] = useState([])

  const [indice, setIndice] = useState(0)
  useEffect(() => {
    // Mismo orden que en la portada, para que el color coincida
    sb.from('matriculas').select('id').order('creada_en').then(({ data }) => setIndice(Math.max(0, (data || []).findIndex((x) => x.id === id))))
  }, [id])

  async function cargar() {
    const { data } = await sb.from('matriculas')
      .select('*, asignaturas(*)').eq('id', id).single()
    setM(data)
    const { data: a } = await sb.from('archivos').select('*').eq('matricula_id', id).order('fecha_subida', { ascending: false })
    setArchivos(a || [])
  }
  useEffect(() => { cargar() }, [id])

  async function guardar(cambios) {
    setM({ ...m, ...cambios })
    await sb.from('matriculas').update(cambios).eq('id', id)
  }

  async function quitar() {
    if (!confirm('¿Quitar esta asignatura? Se borrarán tus archivos y materiales de ella.')) return
    const rutas = archivos.map((a) => a.ruta_storage)
    if (rutas.length) await sb.storage.from('archivos').remove(rutas)
    await sb.from('matriculas').delete().eq('id', id)
    navigate('/')
  }

  if (!m) return <Cargando />
  const a = m.asignaturas
  const esTecnologia = /tecnolog/i.test(a.nombre)

  return (
    <div className="pagina">
      <Link to="/" className="volver">‹ Asignaturas</Link>
      <header className="hero" style={{ '--grad': colorAsignatura(indice)['--g'] }}>
        <span className="hero-etiqueta">{a.curso}.º curso{a.cuatrimestre ? ` · ${a.cuatrimestre}.º cuatrimestre` : ''}</span>
        <h1>{emojiAsignatura(a.nombre)} {a.nombre}</h1>
        {m.fecha_examen && diasHasta(m.fecha_examen) >= 0 && (
          <p className="hero-dato">⏳ {diasHasta(m.fecha_examen) === 0 ? '¡El examen es hoy!' : `Faltan ${diasHasta(m.fecha_examen)} días para el examen`}</p>
        )}
      </header>
      <div className="tarjeta">
        <label>🎯 Mi objetivo</label>
        <Chips opciones={NIVELES_EMOJI} valor={m.nivel_objetivo} onChange={(v) => guardar({ nivel_objetivo: v })} />
        <label>📅 Fecha del examen
          <input type="date" value={m.fecha_examen || ''} onChange={(e) => guardar({ fecha_examen: e.target.value || null })} />
        </label>
      </div>

      <Preparacion key={`${m.nivel_objetivo}-${m.fecha_examen}`} m={m} onIrMejorar={() => setPestana('mejorar')} />

      <Chips opciones={{
        materiales: '✨ Materiales',
        mejorar: '🎯 A mejorar',
        ...(esTecnologia ? { er: '🧩 Modelos E-R' } : {}),
        archivos: `📂 Archivos (${archivos.length})`,
      }} valor={pestana} onChange={setPestana} />
      {pestana === 'materiales' && <Materiales m={m} archivos={archivos} />}
      {pestana === 'archivos' && <Archivos m={m} archivos={archivos} recargar={cargar} />}
      {pestana === 'er' && esTecnologia && <ModelosER m={m} archivos={archivos} />}
      {pestana === 'mejorar' && <AspectosMejorar m={m} archivos={archivos} />}

      <button className="peligro" onClick={quitar}>Quitar asignatura</button>
    </div>
  )
}

function Materiales({ m, archivos }) {
  const navigate = useNavigate()
  const [lista, setLista] = useState(null)
  const [creando, setCreando] = useState(false)
  const [tipos, setTipos] = useState(['apuntes'])
  const [nivel, setNivel] = useState(m.nivel_objetivo)
  const [titulo, setTitulo] = useState('')
  const [elegidos, setElegidos] = useState([])
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState('')

  async function cargarLista() {
    const { data } = await sb.from('materiales').select('id, tipo, titulo, nivel_preparacion, estado, fecha_creacion')
      .eq('matricula_id', m.id).order('fecha_creacion', { ascending: false })
    setLista(data || [])
  }
  useEffect(() => { cargarLista() }, [m.id])
  useEffect(() => { setElegidos(archivos.map((a) => a.id)) }, [archivos])
  // Mientras haya materiales generándose, refrescar la lista
  useEffect(() => {
    if (!lista?.some((x) => x.estado === 'generando' && !atascado(x))) return
    const t = setInterval(cargarLista, 8000)
    return () => clearInterval(t)
  }, [lista])

  const alternar = (t) => setTipos(tipos.includes(t) ? tipos.filter((x) => x !== t) : [...tipos, t])

  async function generar(e) {
    e.preventDefault()
    setError(null)
    const ids = []
    try {
      setOcupado('🧠 La IA está leyendo tus archivos y decidiendo cuántos materiales hacen falta…')
      const { materiales } = await fn('generar-material', {
        accion: 'planificar', matricula_id: m.id, tipos, nivel, archivo_ids: elegidos,
      })
      for (const [i, p] of materiales.entries()) {
        setOcupado(`✨ Creando ${i + 1} de ${materiales.length}: ${TIPOS[p.tipo]?.icono ?? ''} ${p.titulo || TIPOS[p.tipo]?.nombre}`)
        const r = await fn('generar-material', {
          matricula_id: m.id, tipo: p.tipo, nivel, archivo_ids: elegidos, enfoque: p.enfoque || undefined,
          titulo: [titulo, p.titulo || (materiales.length > 1 ? TIPOS[p.tipo]?.nombre : '')].filter(Boolean).join(' · '),
        })
        ids.push(r.material_id)
        // Un pequeño respiro entre peticiones para no saturar el servidor ni el límite de la IA
        if (i < materiales.length - 1) await new Promise((res) => setTimeout(res, 4000))
      }
      if (ids.length === 1) return navigate(`/material/${ids[0]}`)
      setCreando(false)
      setTitulo('')
      cargarLista()
    } catch (err) {
      setError(err)
      cargarLista()
    }
    setOcupado('')
  }

  return (
    <>
      {!creando && (
        <button className="primario grande" disabled={!archivos.length} onClick={() => setCreando(true)}>
          ✨ Crear material de estudio
        </button>
      )}
      {!archivos.length && <Vacio>Sube primero tus apuntes en «Archivos» (puedes descargarlos de udconline).</Vacio>}
      {creando && (
        <form className="tarjeta" onSubmit={generar}>
          <h3>Nuevo material</h3>
          <label>¿Qué quieres crear? <small className="nota">Puedes elegir varios. La IA decide cuántos de cada uno hacen falta (por ejemplo, un podcast por tema).</small></label>
          <div className="tipos-grid">
            {Object.entries(TIPOS).map(([k, t]) => (
              <button type="button" key={k} className={`tipo-tile ${tipos.includes(k) ? 'activo' : ''}`}
                style={{ '--c': t.color }} onClick={() => alternar(k)} aria-pressed={tipos.includes(k)}>
                <span className="tipo-icono">{t.icono}</span>
                <span>{t.nombre}</span>
                {tipos.includes(k) && <span className="tipo-check">✓</span>}
              </button>
            ))}
          </div>
          <label>Nivel de preparación</label>
          <Chips opciones={NIVELES_EMOJI} valor={nivel} onChange={setNivel} />
          <label>Título (opcional)<input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Tema 3 · Sistema cardiovascular" /></label>
          <label>Archivos que se usan</label>
          <div className="checks">
            {archivos.map((a) => (
              <label key={a.id} className="check">
                <input type="checkbox" checked={elegidos.includes(a.id)}
                  onChange={(e) => setElegidos(e.target.checked ? [...elegidos, a.id] : elegidos.filter((x) => x !== a.id))} />
                {a.nombre}
              </label>
            ))}
          </div>
          <Aviso error={error} />
          {ocupado && <Cargando texto={ocupado} />}
          <div className="dos">
            <button className="primario" disabled={!!ocupado || !elegidos.length || !tipos.length}>
              ✨ Generar
            </button>
            <button type="button" className="secundario" onClick={() => setCreando(false)}>Cancelar</button>
          </div>
        </form>
      )}
      <div className="lista">
        {lista === null ? <Cargando /> : lista.map((x) => (
          <Link key={x.id} to={`/material/${x.id}`} className="tarjeta fila material" style={{ '--c': TIPOS[x.tipo].color }}>
            <span className="tile-icono">{TIPOS[x.tipo].icono}</span>
            <div>
              <strong>{x.titulo}</strong>
              <small>
                {TIPOS[x.tipo].nombre} · {NIVELES[x.nivel_preparacion]}
                {x.estado === 'generando' && !atascado(x) && <span className="insignia generando">generando…</span>}
                {(x.estado === 'error' || atascado(x)) && <span className="insignia error">error</span>}
              </small>
            </div>
            <span className="flecha">›</span>
          </Link>
        ))}
      </div>
    </>
  )
}

function Archivos({ m, archivos, recargar }) {
  const { sesion } = useSesion()
  const input = useRef()
  const [progreso, setProgreso] = useState('')
  const [error, setError] = useState(null)

  async function subir(files) {
    setError(null)
    try {
      for (const [i, file] of [...files].entries()) {
        setProgreso(`Subiendo ${i + 1} de ${files.length}: ${file.name}`)
        const ruta = `${sesion.user.id}/${m.id}/${crypto.randomUUID()}-${nombreSeguro(file.name)}`
        const { error: e1 } = await sb.storage.from('archivos').upload(ruta, file, { contentType: file.type || undefined })
        if (e1) throw e1
        setProgreso(`Leyendo ${file.name}…`)
        const texto = await extraerTexto(file)
        const { error: e2 } = await sb.from('archivos').insert({
          matricula_id: m.id, nombre: file.name, tipo_mime: file.type || null, ruta_storage: ruta,
          origen: 'subido', texto_extraido: texto || null,
        })
        if (e2) throw e2
      }
    } catch (err) {
      setError(err)
    }
    setProgreso('')
    recargar()
  }

  async function borrar(a) {
    if (!confirm(`¿Borrar «${a.nombre}»?`)) return
    await sb.storage.from('archivos').remove([a.ruta_storage])
    await sb.from('archivos').delete().eq('id', a.id)
    recargar()
  }

  async function abrir(a) {
    const { data } = await sb.storage.from('archivos').createSignedUrl(a.ruta_storage, 300)
    if (data) window.open(data.signedUrl, '_blank')
  }

  return (
    <>
      <input ref={input} type="file" multiple accept={ACEPTADOS} hidden onChange={(e) => subir(e.target.files)} />
      <button className="primario" disabled={!!progreso} onClick={() => input.current.click()}>⬆️ Subir archivos</button>
      <p className="nota">PDF, Word (.docx), texto o fotos de apuntes. Las presentaciones de PowerPoint, expórtalas antes a PDF.</p>
      {progreso && <Cargando texto={progreso} />}
      <Aviso error={error} />
      <div className="lista">
        {archivos.length === 0 && <Vacio>Todavía no hay archivos.</Vacio>}
        {archivos.map((a) => (
          <div key={a.id} className="tarjeta fila">
            <div onClick={() => abrir(a)} className="clicable">
              <strong>{a.origen === 'campus' ? '🎓' : '📄'} {a.nombre}</strong>
              <small>{a.origen === 'campus' ? 'Del campus virtual' : 'Subido por ti'}{a.texto_extraido ? '' : ' · la IA leerá el archivo completo'}</small>
            </div>
            <button className="icono" onClick={() => borrar(a)} aria-label="Borrar">🗑️</button>
          </div>
        ))}
      </div>
    </>
  )
}

// Una generación que lleva más de 15 minutos se ha quedado colgada
export const atascado = (x) => x.estado === 'generando' && Date.now() - new Date(x.fecha_creacion) > 15 * 60 * 1000
