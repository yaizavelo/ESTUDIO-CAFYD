import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fn } from '../lib/supabase'
import { Aviso, Cargando, Vacio } from './comunes'
import { analizar } from '../lib/progreso'

export default function AspectosMejorar({ m, archivos }) {
  const navigate = useNavigate()
  const [temas, setTemas] = useState(null)
  const [creando, setCreando] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => { analizar(m.id).then((r) => setTemas(r.temas)) }, [m.id])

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
