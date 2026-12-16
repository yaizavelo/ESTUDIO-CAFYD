import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { fn, NIVELES, sb } from '../lib/supabase'
import { Aviso, Cargando, Chips, Vacio } from './comunes'
import { NIVELES_EMOJI } from '../lib/estilo'

const ORIGENES = {
  texto: '✍️ Mi enunciado',
  archivo: '📄 Desde un archivo',
  video: '▶️ Vídeo de YouTube',
  tema: '💡 Invéntalo',
}

export default function ModelosER({ m, archivos }) {
  const navigate = useNavigate()
  const [lista, setLista] = useState(null)
  const [creando, setCreando] = useState(false)
  const [origen, setOrigen] = useState('texto')
  const [nivel, setNivel] = useState(m.nivel_objetivo)
  const [texto, setTexto] = useState('')
  const [archivoId, setArchivoId] = useState('')
  const [url, setUrl] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    sb.from('ejercicios_er').select('id, titulo, nivel, nota, fecha_creacion').eq('matricula_id', m.id)
      .order('fecha_creacion', { ascending: false }).then(({ data }) => setLista(data || []))
  }, [m.id])

  async function crear(e) {
    e.preventDefault()
    setError(null)
    setOcupado(true)
    try {
      const r = await fn('er', {
        accion: 'crear', matricula_id: m.id, nivel, origen,
        texto: origen === 'texto' || origen === 'tema' ? texto : undefined,
        archivo_id: origen === 'archivo' ? archivoId : undefined,
        url_video: origen === 'video' ? url.trim() : undefined,
      })
      navigate(`/er/${r.id}`)
    } catch (err) {
      setError(err)
      setOcupado(false)
    }
  }

  return (
    <>
      <div className="tarjeta">
        <h3>🧩 Practica modelos entidad-relación</h3>
        <p className="nota">Crea un ejercicio a partir de un enunciado, un archivo (PDF, foto o vídeo) o un vídeo de YouTube. Dibuja tu modelo en el editor y la IA te lo corrige como en el examen.</p>
        {!creando && <button className="primario" onClick={() => setCreando(true)}>＋ Nuevo ejercicio</button>}
      </div>

      {creando && (
        <form className="tarjeta" onSubmit={crear}>
          <label>¿De dónde sale el ejercicio?</label>
          <Chips opciones={ORIGENES} valor={origen} onChange={setOrigen} />
          {origen === 'texto' && (
            <label>Enunciado<textarea rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} required
              placeholder="Pega aquí el enunciado del ejercicio (de un examen, del boletín…)" /></label>
          )}
          {origen === 'tema' && (
            <label>Tema o contexto<input value={texto} onChange={(e) => setTexto(e.target.value)} required
              placeholder="Gestión de un club de natación, un gimnasio, una liga universitaria…" /></label>
          )}
          {origen === 'archivo' && (
            archivos.length ? (
              <label>Archivo
                <select value={archivoId} onChange={(e) => setArchivoId(e.target.value)} required>
                  <option value="">Elige un archivo…</option>
                  {archivos.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
              </label>
            ) : <Vacio>Sube primero el archivo en la pestaña «Archivos» (PDF, foto del enunciado o vídeo de hasta 19 MB).</Vacio>
          )}
          {origen === 'video' && (
            <label>Enlace de YouTube<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} required
              placeholder="https://www.youtube.com/watch?v=…" /></label>
          )}
          <label>Dificultad</label>
          <Chips opciones={NIVELES_EMOJI} valor={nivel} onChange={setNivel} />
          <Aviso error={error} />
          {ocupado && <Cargando texto="Preparando el ejercicio y su solución… (puede tardar hasta un minuto)" />}
          <div className="dos">
            <button className="primario" disabled={ocupado}>Crear ejercicio</button>
            <button type="button" className="secundario" onClick={() => setCreando(false)}>Cancelar</button>
          </div>
        </form>
      )}

      <div className="lista">
        {lista === null ? <Cargando /> : lista.length === 0 ? <Vacio>Aún no tienes ejercicios.</Vacio> : lista.map((x) => (
          <Link key={x.id} to={`/er/${x.id}`} className="tarjeta fila">
            <div>
              <strong>🧩 {x.titulo}</strong>
              <small>{NIVELES[x.nivel]}{x.nota != null ? ` · Nota: ${String(x.nota).replace('.', ',')}` : ' · Sin corregir'}</small>
            </div>
            <span>›</span>
          </Link>
        ))}
      </div>
    </>
  )
}
