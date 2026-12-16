import { useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { Cargando, Vacio } from '../components/comunes'
import RepasoTarjetas from '../components/RepasoTarjetas'

export default function Repaso() {
  const [tarjetas, setTarjetas] = useState(null)
  const [examenes, setExamenes] = useState([])
  const [repasando, setRepasando] = useState(false)

  async function cargar() {
    const hoy = new Date().toISOString().slice(0, 10)
    const { data } = await sb.from('flashcards')
      .select('*, materiales(titulo, matriculas(fecha_examen, asignaturas(nombre)))')
      .lte('proximo_repaso', hoy).order('proximo_repaso').limit(200)
    setTarjetas(data || [])
    const { data: ex } = await sb.from('matriculas').select('fecha_examen, asignaturas(nombre)')
      .gte('fecha_examen', hoy).order('fecha_examen').limit(5)
    setExamenes(ex || [])
  }
  useEffect(() => { cargar() }, [])

  if (!tarjetas) return <Cargando />
  if (repasando) return <div className="pagina"><RepasoTarjetas tarjetas={tarjetas} onFin={() => { setRepasando(false); cargar() }} /></div>

  return (
    <div className="pagina">
      <header className="hero curso-3"><span className="hero-etiqueta">Repetición espaciada</span><h1>🔁 Repaso de hoy</h1><p className="hero-dato">Pocas tarjetas cada día = memoria a largo plazo 🧠</p></header>
      {examenes.length > 0 && (
        <div className="tarjeta">
          <h3>Próximos exámenes</h3>
          {examenes.map((e, i) => {
            const dias = Math.ceil((new Date(e.fecha_examen) - new Date()) / 86400000)
            return <p key={i} className="fila"><span>{e.asignaturas.nombre}</span><strong>{dias <= 0 ? 'hoy' : `en ${dias} días`}</strong></p>
          })}
        </div>
      )}
      {tarjetas.length === 0
        ? <Vacio>No tienes tarjetas pendientes hoy. Crea flashcards desde cualquier asignatura.</Vacio>
        : <button className="primario" onClick={() => setRepasando(true)}>Repasar {tarjetas.length} tarjetas</button>}
    </div>
  )
}
