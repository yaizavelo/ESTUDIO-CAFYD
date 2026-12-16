import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fn, sb } from '../lib/supabase'
import { Aviso, Cargando, Vacio } from './comunes'

// Reúne tus resultados (test, desarrollo, flashcards y modelos E-R) por tema
// y señala en qué temas fallas más, para que sepas qué repasar.
async function analizar(matriculaId) {
  const [{ data: respuestas }, { data: tarjetas }, { data: ers }] = await Promise.all([
    sb.from('respuestas')
      .select('es_correcta, puntuacion, preguntas!inner(tema, enunciado, tipo, material_id, materiales!inner(matricula_id, titulo))')
      .eq('preguntas.materiales.matricula_id', matriculaId),
    sb.from('flashcards')
      .select('anverso, aciertos, fallos, material_id, materiales!inner(matricula_id, titulo)')
      .eq('materiales.matricula_id', matriculaId)
      .or('aciertos.gt.0,fallos.gt.0'),
    sb.from('ejercicios_er').select('id, titulo, nota, correccion').eq('matricula_id', matriculaId).not('nota', 'is', null),
  ])

  const temas = {}
  const tema = (nombre) => (temas[nombre] ??= { nombre, puntos: 0, intentos: 0, fuentes: {}, fallos: [], materialId: null })
  const sumar = (t, puntos, fuente, fallo, materialId) => {
    t.puntos += puntos
    t.intentos += 1
    t.fuentes[fuente] = (t.fuentes[fuente] || 0) + 1
    if (fallo && t.fallos.length < 4 && !t.fallos.includes(fallo)) t.fallos.push(fallo)
    if (materialId && !t.materialId) t.materialId = materialId
  }

  for (const r of respuestas || []) {
    const p = r.preguntas
    const t = tema((p.tema || p.materiales.titulo || 'General').trim())
    const puntos = p.tipo === 'test' ? (r.es_correcta ? 1 : 0) : Math.min(1, (Number(r.puntuacion) || 0) / 10)
    sumar(t, puntos, p.tipo === 'test' ? 'preguntas de test' : 'preguntas de desarrollo', puntos < 0.6 ? p.enunciado : null, p.material_id)
  }
  for (const f of tarjetas || []) {
    const t = tema((f.materiales.titulo || 'Flashcards').trim())
    const total = f.aciertos + f.fallos
    t.puntos += f.aciertos
    t.intentos += total
    t.fuentes.flashcards = (t.fuentes.flashcards || 0) + 1
    if (f.fallos > f.aciertos && t.fallos.length < 4) t.fallos.push(f.anverso)
    if (!t.materialId) t.materialId = f.material_id
  }
  for (const e of ers || []) {
    const errores = (e.correccion?.errores || []).map((x) => `${x.elemento}: ${x.problema}`)
    sumar(tema('Modelos entidad-relación'), Number(e.nota) / 10, 'modelos E-R', errores[0] || null, null)
  }

  return Object.values(temas)
    .filter((t) => t.intentos >= 2 || t.fuentes['modelos E-R'])
    .map((t) => {
      const pct = t.puntos / t.intentos
      return { ...t, pct, nivel: pct < 0.5 ? 'flojo' : pct < 0.75 ? 'mejorable' : 'bien' }
    })
    .sort((a, b) => a.pct - b.pct)
}

export default function AspectosMejorar({ m, archivos }) {
  const navigate = useNavigate()
  const [temas, setTemas] = useState(null)
  const [creando, setCreando] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => { analizar(m.id).then(setTemas) }, [m.id])

  async function reforzar(t) {
    if (!archivos.length) return setError('Sube primero tus apuntes en «Archivos».')
    setError(null)
    setCreando(t.nombre)
    try {
      const enfoque = `Repaso de refuerzo del tema «${t.nombre}». El alumno falla sobre todo en: ${t.fallos.join(' | ') || 'este tema en general'}. Explica desde la base lo que no domina, con ejemplos y trucos para recordarlo.`
      for (const tipo of ['apuntes', 'flashcards']) {
        await fn('generar-material', {
          matricula_id: m.id, tipo, nivel: m.nivel_objetivo, archivo_ids: archivos.map((a) => a.id),
          enfoque, titulo: `🎯 Refuerzo · ${t.nombre}`,
        })
        await new Promise((r) => setTimeout(r, 3000))
      }
      alert('¡Listo! Tienes unos apuntes y unas flashcards de refuerzo en «Materiales». Tardarán un par de minutos en prepararse.')
    } catch (err) {
      setError(err)
    }
    setCreando('')
  }

  if (!temas) return <Cargando texto="Analizando tus resultados…" />
  const flojos = temas.filter((t) => t.nivel !== 'bien')
  const bien = temas.filter((t) => t.nivel === 'bien')

  return (
    <>
      <div className="tarjeta">
        <h3>🎯 Aspectos a mejorar</h3>
        <p className="nota">La app junta tus resultados de test, preguntas de desarrollo, flashcards{/tecnolog/i.test(m.asignaturas.nombre) ? ' y modelos E-R' : ''} y te muestra los temas en los que más fallas. Se actualiza solo cada vez que practicas.</p>
      </div>
      <Aviso error={error} />

      {temas.length === 0 && (
        <Vacio>Aún no hay datos. Haz algún test, responde preguntas de desarrollo o repasa flashcards y aquí aparecerán tus puntos flojos. 💪</Vacio>
      )}
      {temas.length > 0 && flojos.length === 0 && (
        <div className="tarjeta centro"><h3>🏆 ¡Nada que mejorar por ahora!</h3><p className="nota">Vas bien en todos los temas que has practicado.</p></div>
      )}

      {flojos.map((t) => (
        <div key={t.nombre} className={`tarjeta mejora ${t.nivel}`}>
          <div className="mejora-cabecera">
            <strong>{t.nivel === 'flojo' ? '🔴' : '🟠'} {t.nombre}</strong>
            <span className="mejora-pct">{Math.round(t.pct * 100)}%</span>
          </div>
          <div className="barra-progreso"><span style={{ width: `${Math.max(4, t.pct * 100)}%` }} /></div>
          <small className="nota">
            {t.nivel === 'flojo' ? 'Lo llevas flojo' : 'Mejorable'} · según {Object.entries(t.fuentes).map(([k, v]) => `${v} ${k}`).join(', ')}
          </small>
          {t.fallos.length > 0 && (
            <>
              <small><strong>Donde más fallas:</strong></small>
              <ul>{t.fallos.map((f, i) => <li key={i}>{f}</li>)}</ul>
            </>
          )}
          <div className="dos">
            <button className="primario" disabled={!!creando} onClick={() => reforzar(t)}>
              {creando === t.nombre ? 'Creando…' : '🔄 Crear repaso de este tema'}
            </button>
            {t.materialId && (
              <button className="secundario" onClick={() => navigate(`/material/${t.materialId}/profesor`)}>🧑‍🏫 Preguntar al profesor</button>
            )}
          </div>
        </div>
      ))}

      {bien.length > 0 && (
        <details className="tarjeta">
          <summary><strong>✅ Lo llevas bien ({bien.length})</strong></summary>
          {bien.map((t) => (
            <div key={t.nombre} className="mejora bien" style={{ padding: '8px 0 8px 12px', marginTop: 8 }}>
              <div className="mejora-cabecera"><span>{t.nombre}</span><span className="mejora-pct">{Math.round(t.pct * 100)}%</span></div>
              <div className="barra-progreso"><span style={{ width: `${t.pct * 100}%` }} /></div>
            </div>
          ))}
        </details>
      )}
    </>
  )
}
