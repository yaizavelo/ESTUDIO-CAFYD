import { useEffect, useState } from 'react'
import { NIVELES } from '../lib/supabase'
import { analizar, diasHasta, estimar } from '../lib/progreso'

// Cuenta atrás hasta el examen + nota estimada según cómo vas
export default function Preparacion({ m, onIrMejorar }) {
  const [datos, setDatos] = useState(null)
  const dias = diasHasta(m.fecha_examen)

  useEffect(() => { analizar(m.id).then(setDatos) }, [m.id])

  const est = datos && estimar(datos, m.nivel_objetivo, dias ?? 0)
  const color = !est ? 'var(--suave)' : est.estado === 'listo' ? '#10b981' : est.estado === 'riesgo' ? '#e11d48' : '#f59e0b'
  const R = 42
  const circ = 2 * Math.PI * R

  return (
    <div className="tarjeta preparacion">
      <div className="prep-fila">
        <div className="cuenta-atras">
          {dias == null ? (
            <><span className="ca-num">📅</span><span className="ca-txt">Pon la fecha del examen</span></>
          ) : dias < 0 ? (
            <><span className="ca-num">✔️</span><span className="ca-txt">Examen realizado</span></>
          ) : dias === 0 ? (
            <><span className="ca-num">¡Hoy!</span><span className="ca-txt">Mucha suerte 🍀</span></>
          ) : (
            <><span className="ca-num">{dias}</span><span className="ca-txt">{dias === 1 ? 'día para el examen' : 'días para el examen'}</span></>
          )}
          {dias != null && dias >= 0 && (
            <small>{new Date(`${m.fecha_examen}T00:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</small>
          )}
        </div>

        <div className="estimacion">
          <svg viewBox="0 0 100 100" width="104" height="104" aria-hidden="true">
            <circle cx="50" cy="50" r={R} className="anillo-fondo" />
            {est && (
              <circle cx="50" cy="50" r={R} className="anillo" stroke={color}
                strokeDasharray={circ} strokeDashoffset={circ * (1 - est.preparacion / 100)} />
            )}
          </svg>
          <div className="anillo-texto">
            {est ? <><strong style={{ color }}>{String(est.nota).replace('.', ',')}</strong><small>nota estimada</small></> : <small>Sin datos</small>}
          </div>
        </div>
      </div>

      {!datos ? <p className="nota">Calculando tu preparación…</p> : !est ? (
        <p className="nota">Haz algún test, preguntas de desarrollo o repasa flashcards y aquí verás tu nota estimada para el examen.</p>
      ) : (
        <>
          <div className="prep-datos">
            <span>🎯 Objetivo: <strong>{NIVELES[m.nivel_objetivo]} ({est.objetivo}+)</strong></span>
            <span>✅ Aciertos: <strong>{Math.round(est.dominio * 100)}%</strong></span>
            <span>📚 Práctica: <strong>{Math.round(est.cobertura * 100)}%</strong></span>
          </div>
          <div className="barra-progreso"><span style={{ width: `${est.preparacion}%`, background: color }} /></div>
          <p className="prep-consejo">
            {est.estado === 'listo' ? '🟢' : est.estado === 'riesgo' ? '🔴' : '🟠'} {est.consejo}
            {est.falta > 0 && dias > 0 && est.porDia > 0 && ` Para llegar, intenta practicar unas ${est.porDia} preguntas o tarjetas al día.`}
          </p>
          {est.estado !== 'listo' && <button type="button" className="secundario" onClick={onIrMejorar}>🎯 Ver qué tengo que mejorar</button>}
          <p className="nota">Estimación orientativa: se basa en tus aciertos y en cuánto has practicado con la app.</p>
        </>
      )}
    </div>
  )
}
