import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { fn, nombreSeguro, NIVELES, sb, TIPOS } from '../lib/supabase'
import { useSesion } from '../lib/sesion'
import { ACEPTADOS, extraerTexto } from '../lib/extraer'
import { Aviso, Cargando, Chips, Vacio } from '../components/comunes'

export default function Asignatura() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [m, setM] = useState(null)
  const [pestana, setPestana] = useState('materiales')
  const [archivos, setArchivos] = useState([])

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

  return (
    <div className="pagina">
      <Link to="/" className="volver">‹ Asignaturas</Link>
      <header>
        <h1>{a.nombre}</h1>
        <p className="sub">{a.curso}.º curso{a.cuatrimestre ? ` · ${a.cuatrimestre}.º cuatrimestre` : ''}{a.codigo_udc ? ` · ${a.codigo_udc}` : ''}</p>
      </header>
      <div className="tarjeta">
        <label>Mi objetivo</label>
        <Chips opciones={NIVELES} valor={m.nivel_objetivo} onChange={(v) => guardar({ nivel_objetivo: v })} />
        <label>Fecha del examen
          <input type="date" value={m.fecha_examen || ''} onChange={(e) => guardar({ fecha_examen: e.target.value || null })} />
        </label>
      </div>

      <Chips opciones={{ materiales: 'Materiales', archivos: `Archivos (${archivos.length})`, campus: 'Campus virtual' }} valor={pestana} onChange={setPestana} />
      {pestana === 'materiales' && <Materiales m={m} archivos={archivos} />}
      {pestana === 'archivos' && <Archivos m={m} archivos={archivos} recargar={cargar} />}
      {pestana === 'campus' && <Campus m={m} recargar={cargar} />}

      <button className="peligro" onClick={quitar}>Quitar asignatura</button>
    </div>
  )
}

function Materiales({ m, archivos }) {
  const navigate = useNavigate()
  const [lista, setLista] = useState(null)
  const [creando, setCreando] = useState(false)
  const [tipo, setTipo] = useState('apuntes')
  const [nivel, setNivel] = useState(m.nivel_objetivo)
  const [titulo, setTitulo] = useState('')
  const [elegidos, setElegidos] = useState([])
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    sb.from('materiales').select('id, tipo, titulo, nivel_preparacion, estado, fecha_creacion')
      .eq('matricula_id', m.id).order('fecha_creacion', { ascending: false })
      .then(({ data }) => setLista(data || []))
  }, [m.id])
  useEffect(() => { setElegidos(archivos.map((a) => a.id)) }, [archivos])

  async function generar(e) {
    e.preventDefault()
    setError(null)
    setOcupado(true)
    try {
      const r = await fn('generar-material', { matricula_id: m.id, tipo, nivel, titulo, archivo_ids: elegidos })
      navigate(`/material/${r.material_id}`)
    } catch (err) {
      setError(err)
      setOcupado(false)
    }
  }

  return (
    <>
      {!creando && (
        <button className="primario" disabled={!archivos.length} onClick={() => setCreando(true)}>
          ✨ Crear material de estudio
        </button>
      )}
      {!archivos.length && <Vacio>Sube primero tus apuntes en «Archivos» o impórtalos del campus virtual.</Vacio>}
      {creando && (
        <form className="tarjeta" onSubmit={generar}>
          <h3>Nuevo material</h3>
          <label>Tipo</label>
          <Chips opciones={TIPOS} valor={tipo} onChange={setTipo} />
          <label>Nivel de preparación</label>
          <Chips opciones={NIVELES} valor={nivel} onChange={setNivel} />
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
          <div className="dos">
            <button className="primario" disabled={ocupado || !elegidos.length}>{ocupado ? 'Enviando…' : 'Generar'}</button>
            <button type="button" className="secundario" onClick={() => setCreando(false)}>Cancelar</button>
          </div>
        </form>
      )}
      <div className="lista">
        {lista === null ? <Cargando /> : lista.map((x) => (
          <Link key={x.id} to={`/material/${x.id}`} className="tarjeta fila">
            <div>
              <strong>{TIPOS[x.tipo].icono} {x.titulo}</strong>
              <small>{TIPOS[x.tipo].nombre} · {NIVELES[x.nivel_preparacion]}{x.estado === 'generando' ? ' · generando…' : x.estado === 'error' ? ' · error' : ''}</small>
            </div>
            <span>›</span>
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

const TIPOS_RECURSO = { bibliografia: '📚 Bibliografía', infografia: '🖼️ Infografías', lectura: '📖 Lecturas', archivo: '📄 Archivos', enlace: '🔗 Enlaces' }

function Campus({ m, recargar }) {
  const { perfil } = useSesion()
  const [recursos, setRecursos] = useState(null)
  const [cursos, setCursos] = useState(null)
  const [estado, setEstado] = useState('')
  const [error, setError] = useState(null)
  const a = m.asignaturas

  async function cargar() {
    const { data } = await sb.from('recursos_campus').select('*').eq('asignatura_id', a.id)
      .order('destacado', { ascending: false }).order('titulo')
    setRecursos(data || [])
  }
  useEffect(() => { cargar() }, [a.id])

  async function accion(texto, f) {
    setError(null)
    setEstado(texto)
    try { await f() } catch (err) { setError(err) }
    setEstado('')
  }

  if (!perfil?.campus_conectado) {
    return <div className="tarjeta"><p>Conecta tu cuenta del campus virtual para traer bibliografía, infografías, lecturas y archivos de esta asignatura.</p><Link className="primario boton" to="/perfil">Conectar en Perfil</Link></div>
  }

  const verCursos = () => accion('Buscando tus cursos…', async () => setCursos((await fn('campus', { accion: 'cursos' })).cursos))
  const vincular = (c) => accion('Vinculando…', async () => {
    const { data, error } = await sb.from('asignaturas').update({ id_curso_moodle: c.id }).eq('id', a.id).select()
    if (error) throw error
    if (!data?.length) throw new Error('Solo quien creó la asignatura en la app puede vincularla. Pídeselo o crea la tuya propia.')
    setCursos(null)
    recargar()
  })
  const sincronizar = () => accion('Sincronizando con el campus…', async () => { await fn('campus', { accion: 'sincronizar', asignatura_id: a.id }); await cargar() })
  const importar = (r) => accion(`Importando ${r.titulo}…`, async () => {
    const { archivo } = await fn('campus', { accion: 'importar', recurso_id: r.id, matricula_id: m.id })
    // Leer el texto en el dispositivo para que la IA trabaje más rápido
    const { data } = await sb.storage.from('archivos').download(archivo.ruta_storage)
    if (data) {
      const texto = await extraerTexto(new File([data], archivo.nombre, { type: archivo.tipo_mime || data.type }))
      if (texto) await sb.from('archivos').update({ texto_extraido: texto }).eq('id', archivo.id)
    }
    recargar()
  })
  const abrir = (r) => window.open(r.url_moodle.replace('/webservice/pluginfile.php', '/pluginfile.php'), '_blank')

  return (
    <>
      {!a.id_curso_moodle ? (
        <div className="tarjeta">
          <p>Esta asignatura aún no está vinculada a su curso del campus virtual.</p>
          {!cursos && <button className="primario" onClick={verCursos}>Elegir curso del campus</button>}
          {cursos?.map((c) => (
            <div key={c.id} className="fila"><span>{c.nombre}</span><button className="secundario" onClick={() => vincular(c)}>Vincular</button></div>
          ))}
        </div>
      ) : (
        <button className="primario" onClick={sincronizar} disabled={!!estado}>🔄 Sincronizar con el campus</button>
      )}
      {estado && <Cargando texto={estado} />}
      <Aviso error={error} />
      {recursos && recursos.length === 0 && a.id_curso_moodle && <Vacio>Pulsa «Sincronizar» para traer los recursos.</Vacio>}
      {recursos && Object.entries(TIPOS_RECURSO).map(([t, nombre]) => {
        const grupo = recursos.filter((r) => r.tipo === t)
        if (!grupo.length) return null
        return (
          <div key={t} className="lista">
            <h3>{nombre}</h3>
            {grupo.map((r) => (
              <div key={r.id} className={r.destacado ? 'tarjeta fila destacado' : 'tarjeta fila'}>
                <div className="clicable" onClick={() => abrir(r)}>
                  <strong>{r.destacado ? '⭐ ' : ''}{r.titulo}</strong>
                </div>
                {r.nombre_fichero && <button className="secundario" disabled={!!estado} onClick={() => importar(r)}>Importar</button>}
              </div>
            ))}
          </div>
        )
      })}
    </>
  )
}
