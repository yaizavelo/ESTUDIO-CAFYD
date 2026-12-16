import { useState } from 'react'
import { sb } from '../lib/supabase'

// Repetición espaciada (sistema Leitner): cada caja duplica el intervalo.
// Si hay fecha de examen, el intervalo nunca pasa de la mitad de los días que quedan.
const DIAS_CAJA = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 }

function proximaFecha(caja, fechaExamen) {
  let dias = DIAS_CAJA[caja]
  if (fechaExamen) {
    const quedan = Math.ceil((new Date(fechaExamen) - new Date()) / 86400000)
    if (quedan > 0) dias = Math.max(1, Math.min(dias, Math.floor(quedan / 2)))
  }
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return d.toISOString().slice(0, 10)
}

export default function RepasoTarjetas({ tarjetas, fechaExamen, onFin }) {
  const [i, setI] = useState(0)
  const [girada, setGirada] = useState(false)
  const [resumen, setResumen] = useState({ bien: 0, mal: 0 })

  if (i >= tarjetas.length) {
    return (
      <div className="tarjeta centro">
        <h3>¡Repaso terminado! 🎉</h3>
        <p>{resumen.bien} sabidas · {resumen.mal} por reforzar</p>
        <button className="primario" onClick={onFin}>Volver</button>
      </div>
    )
  }
  const t = tarjetas[i]

  async function responder(resultado) {
    const caja = resultado === 'mal' ? 1 : resultado === 'duda' ? t.caja_repaso : Math.min(5, t.caja_repaso + 1)
    const examen = fechaExamen ?? t.materiales?.matriculas?.fecha_examen
    await sb.from('flashcards').update({
      caja_repaso: caja, proximo_repaso: proximaFecha(caja, examen),
      aciertos: (t.aciertos || 0) + (resultado === 'bien' ? 1 : 0),
      fallos: (t.fallos || 0) + (resultado === 'mal' ? 1 : 0),
    }).eq('id', t.id)
    setResumen({ bien: resumen.bien + (resultado === 'bien' ? 1 : 0), mal: resumen.mal + (resultado === 'mal' ? 1 : 0) })
    setGirada(false)
    setI(i + 1)
  }

  return (
    <div>
      <p className="sub centro">{i + 1} / {tarjetas.length}{t.materiales?.titulo ? ` · ${t.materiales.titulo}` : ''}</p>
      <div className={girada ? 'flash girada' : 'flash'} onClick={() => setGirada(!girada)}>
        <div className="cara">{girada ? t.reverso : t.anverso}</div>
        <small>{girada ? 'Respuesta' : 'Toca para ver la respuesta'}</small>
      </div>
      {girada && (
        <div className="tres">
          <button className="mal" onClick={() => responder('mal')}>No la sabía</button>
          <button className="duda" onClick={() => responder('duda')}>Dudé</button>
          <button className="bien" onClick={() => responder('bien')}>La sabía</button>
        </div>
      )}
    </div>
  )
}
