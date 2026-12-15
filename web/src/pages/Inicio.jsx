import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { sb, NIVELES } from '../lib/supabase'
import { useSesion } from '../lib/sesion'
import { Aviso, Cargando, Chips, Vacio } from '../components/comunes'

const CURSOS = { 1: '1.º', 2: '2.º', 3: '3.º', 4: '4.º' }

export default function Inicio() {
  const { perfil } = useSesion()
  const [curso, setCurso] = useState(null)
  const [matriculas, setMatriculas] = useState(null)
  const [anadiendo, setAnadiendo] = useState(false)

  useEffect(() => {
    if (perfil && curso === null) setCurso(String(perfil.curso_actual || 1))
  }, [perfil, curso])

  async function cargar() {
    const { data } = await sb.from('matriculas')
      .select('id, nivel_objetivo, fecha_examen, asignaturas(id, nombre, curso, cuatrimestre)')
      .order('creada_en')
    setMatriculas(data || [])
  }
  useEffect(() => { cargar() }, [])

  if (!matriculas || !curso) return <Cargando />
  const delCurso = matriculas.filter((m) => String(m.asignaturas.curso) === curso)

  return (
    <div className="pagina">
      <header>
        <h1>Hola{perfil?.nombre ? `, ${perfil.nombre}` : ''} 👋</h1>
        <p className="sub">Grado en CAFD · UDC</p>
      </header>
      <Chips opciones={Object.fromEntries(Object.entries(CURSOS).map(([k, v]) => [k, `${v} curso`]))} valor={curso} onChange={setCurso} />

      <div className="lista">
        {delCurso.length === 0 && <Vacio>Aún no tienes asignaturas de {CURSOS[curso]} curso.</Vacio>}
        {delCurso.map((m) => (
          <Link key={m.id} to={`/asignatura/${m.id}`} className="tarjeta fila">
            <div>
              <strong>{m.asignaturas.nombre}</strong>
              <small>
                {m.asignaturas.cuatrimestre ? `${m.asignaturas.cuatrimestre}.º cuatrimestre · ` : ''}
                Objetivo: {NIVELES[m.nivel_objetivo]}
                {m.fecha_examen ? ` · Examen ${new Date(m.fecha_examen).toLocaleDateString('es-ES')}` : ''}
              </small>
            </div>
            <span>›</span>
          </Link>
        ))}
      </div>

      {anadiendo
        ? <AnadirAsignatura curso={curso} yaTengo={matriculas.map((m) => m.asignaturas.id)} onFin={() => { setAnadiendo(false); cargar() }} />
        : <button className="primario" onClick={() => setAnadiendo(true)}>+ Añadir asignatura de {CURSOS[curso]}</button>}
    </div>
  )
}

function AnadirAsignatura({ curso, yaTengo, onFin }) {
  const [catalogo, setCatalogo] = useState(null)
  const [nivel, setNivel] = useState('notable')
  const [nueva, setNueva] = useState({ nombre: '', codigo_udc: '', cuatrimestre: '1', creditos_ects: '6' })
  const [error, setError] = useState(null)

  useEffect(() => {
    sb.from('asignaturas').select('id, nombre, cuatrimestre').eq('curso', curso).order('nombre')
      .then(({ data }) => setCatalogo((data || []).filter((a) => !yaTengo.includes(a.id))))
  }, [curso])

  async function matricular(asignatura_id) {
    const { error } = await sb.from('matriculas').insert({ asignatura_id, nivel_objetivo: nivel })
    if (error) return setError(error)
    onFin()
  }

  async function crear(e) {
    e.preventDefault()
    const { data: tit } = await sb.from('titulaciones').select('id').limit(1).single()
    const { data, error } = await sb.from('asignaturas').insert({
      titulacion_id: tit.id, nombre: nueva.nombre.trim(), codigo_udc: nueva.codigo_udc || null,
      curso: Number(curso), cuatrimestre: Number(nueva.cuatrimestre), creditos_ects: Number(nueva.creditos_ects) || null,
    }).select().single()
    if (error) return setError(error)
    matricular(data.id)
  }

  return (
    <div className="tarjeta">
      <h3>Añadir asignatura</h3>
      <label>Nivel al que quieres prepararla</label>
      <Chips opciones={NIVELES} valor={nivel} onChange={setNivel} />
      <Aviso error={error} />
      {catalogo === null ? <Cargando /> : catalogo.length > 0 && (
        <>
          <p className="sub">Asignaturas ya creadas por otros alumnos de este curso:</p>
          {catalogo.map((a) => (
            <div key={a.id} className="fila">
              <span>{a.nombre}</span>
              <button className="secundario" onClick={() => matricular(a.id)}>Añadir</button>
            </div>
          ))}
        </>
      )}
      <form onSubmit={crear}>
        <p className="sub">¿No está? Créala:</p>
        <label>Nombre<input value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} required placeholder="Fisiología del ejercicio" /></label>
        <div className="dos">
          <label>Código UDC<input value={nueva.codigo_udc} onChange={(e) => setNueva({ ...nueva, codigo_udc: e.target.value })} placeholder="Opcional" /></label>
          <label>Cuatrimestre
            <select value={nueva.cuatrimestre} onChange={(e) => setNueva({ ...nueva, cuatrimestre: e.target.value })}>
              <option value="1">1.º</option><option value="2">2.º</option>
            </select>
          </label>
        </div>
        <div className="dos">
          <button className="primario">Crear y añadir</button>
          <button type="button" className="secundario" onClick={onFin}>Cancelar</button>
        </div>
      </form>
    </div>
  )
}
