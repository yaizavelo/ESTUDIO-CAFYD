import { useRef, useState } from 'react'

// Editor de modelos entidad-relación (notación de Chen con (mín,máx)), pensado para el dedo y el ratón.
// modelo = { entidades: [{id,nombre,x,y,debil,atributos:[{nombre,pk,multivaluado,derivado}]}],
//            relaciones: [{id,nombre,entidades:[id,id],cardinalidades:[c,c],atributos:[{nombre}],x?,y?}] }

export const CARDINALIDADES = ['(0,1)', '(1,1)', '(0,N)', '(1,N)']
export const modeloVacio = () => ({ entidades: [], relaciones: [] })

const ANCHO = 220
const altoEntidad = (e) => 44 + Math.max(1, e.atributos?.length || 0) * 22 + 10
const centro = (e) => ({ x: e.x + ANCHO / 2, y: e.y + altoEntidad(e) / 2 })
const nuevoId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

// Punto donde la recta desde el centro de la entidad hacia (tx,ty) corta su borde
function borde(e, tx, ty) {
  const c = centro(e)
  const dx = tx - c.x, dy = ty - c.y
  if (!dx && !dy) return c
  const hw = ANCHO / 2, hh = altoEntidad(e) / 2
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity)
  return { x: c.x + dx * t, y: c.y + dy * t }
}

function posRelacion(r, ents) {
  if (r.x != null && r.y != null) return { x: r.x, y: r.y }
  const [a, b] = r.entidades.map((id) => ents[id])
  if (!a || !b) return { x: 100, y: 100 }
  if (a === b) return { x: a.x + ANCHO + 70, y: Math.max(40, a.y - 50) }
  const ca = centro(a), cb = centro(b)
  return { x: (ca.x + cb.x) / 2, y: (ca.y + cb.y) / 2 }
}

function textoAtributo(at) {
  if (at.multivaluado) return `{${at.nombre}}`
  if (at.derivado) return `/${at.nombre}`
  return at.nombre
}

export default function EditorER({ modelo, onChange, soloLectura = false, alto = '62vh' }) {
  const m = modelo || modeloVacio()
  const svgRef = useRef()
  const arrastre = useRef(null)
  const [sel, setSel] = useState(null) // {tipo, id}
  const [conectando, setConectando] = useState(null) // null | 'esperando' | idPrimeraEntidad
  const [zoom, setZoom] = useState(0.8)

  const ents = Object.fromEntries(m.entidades.map((e) => [e.id, e]))
  const cambiar = (nuevo) => onChange && onChange(nuevo)

  const maxX = Math.max(1200, ...m.entidades.map((e) => e.x + ANCHO + 300), ...m.relaciones.map((r) => (r.x ?? 0) + 300))
  const maxY = Math.max(800, ...m.entidades.map((e) => e.y + altoEntidad(e) + 300), ...m.relaciones.map((r) => (r.y ?? 0) + 200))

  function puntoSVG(ev) {
    const pt = svgRef.current.createSVGPoint()
    pt.x = ev.clientX
    pt.y = ev.clientY
    return pt.matrixTransform(svgRef.current.getScreenCTM().inverse())
  }

  function empezar(ev, tipo, id) {
    ev.stopPropagation()
    const p = puntoSVG(ev)
    const obj = tipo === 'entidad' ? ents[id] : { ...posRelacion(m.relaciones.find((r) => r.id === id), ents) }
    arrastre.current = { tipo, id, dx: p.x - obj.x, dy: p.y - obj.y, x0: ev.clientX, y0: ev.clientY, movido: false }
    if (!soloLectura) ev.currentTarget.setPointerCapture(ev.pointerId)
  }

  function mover(ev) {
    const a = arrastre.current
    if (!a || soloLectura) return
    if (!a.movido && Math.hypot(ev.clientX - a.x0, ev.clientY - a.y0) < 6) return
    a.movido = true
    const p = puntoSVG(ev)
    const x = Math.max(0, Math.round(p.x - a.dx)), y = Math.max(0, Math.round(p.y - a.dy))
    if (a.tipo === 'entidad') cambiar({ ...m, entidades: m.entidades.map((e) => (e.id === a.id ? { ...e, x, y } : e)) })
    else cambiar({ ...m, relaciones: m.relaciones.map((r) => (r.id === a.id ? { ...r, x, y } : r)) })
  }

  function soltar() {
    const a = arrastre.current
    arrastre.current = null
    if (!a || a.movido) return
    // Ha sido un toque, no un arrastre
    if (a.tipo === 'entidad' && conectando) {
      if (conectando === 'esperando') return setConectando(a.id)
      const r = { id: nuevoId('r'), nombre: 'RELACION', entidades: [conectando, a.id], cardinalidades: ['(0,N)', '(0,N)'], atributos: [] }
      cambiar({ ...m, relaciones: [...m.relaciones, r] })
      setConectando(null)
      return setSel({ tipo: 'relacion', id: r.id })
    }
    setSel({ tipo: a.tipo, id: a.id })
  }

  function anadirEntidad() {
    const n = m.entidades.length
    const e = { id: nuevoId('e'), nombre: `ENTIDAD${n + 1}`, x: 40 + (n % 4) * 300, y: 40 + Math.floor(n / 4) * 260, debil: false, atributos: [{ nombre: 'id', pk: true }] }
    cambiar({ ...m, entidades: [...m.entidades, e] })
    setSel({ tipo: 'entidad', id: e.id })
  }

  function ordenar() {
    const cols = Math.max(2, Math.ceil(Math.sqrt(m.entidades.length)))
    cambiar({
      entidades: m.entidades.map((e, i) => ({ ...e, x: 40 + (i % cols) * 340, y: 40 + Math.floor(i / cols) * 300 })),
      relaciones: m.relaciones.map((r) => ({ ...r, x: undefined, y: undefined })),
    })
  }

  const seleccionado = sel && (sel.tipo === 'entidad' ? ents[sel.id] : m.relaciones.find((r) => r.id === sel.id))

  return (
    <div className="er">
      {!soloLectura && (
        <div className="er-barra">
          <button type="button" className="secundario" onClick={anadirEntidad}>＋ Entidad</button>
          <button type="button" className={conectando ? 'primario' : 'secundario'} disabled={m.entidades.length < 1}
            onClick={() => setConectando(conectando ? null : 'esperando')}>
            ◇ Relación
          </button>
          <button type="button" className="secundario" onClick={ordenar} disabled={!m.entidades.length}>Ordenar</button>
          <span className="er-zoom">
            <button type="button" className="icono" onClick={() => setZoom((z) => Math.max(0.4, z - 0.1))}>－</button>
            <button type="button" className="icono" onClick={() => setZoom((z) => Math.min(1.6, z + 0.1))}>＋</button>
          </span>
        </div>
      )}
      {soloLectura && (
        <div className="er-barra">
          <span className="er-zoom">
            <button type="button" className="icono" onClick={() => setZoom((z) => Math.max(0.4, z - 0.1))}>－</button>
            <button type="button" className="icono" onClick={() => setZoom((z) => Math.min(1.6, z + 0.1))}>＋</button>
          </span>
        </div>
      )}
      {conectando && (
        <p className="er-aviso">
          {conectando === 'esperando' ? 'Toca la primera entidad de la relación' : 'Ahora toca la segunda entidad (o la misma para una reflexiva)'}
        </p>
      )}

      <div className="er-lienzo" style={{ height: alto }} onClick={() => !conectando && setSel(null)}>
        <svg ref={svgRef} width={maxX * zoom} height={maxY * zoom} viewBox={`0 0 ${maxX} ${maxY}`}
          onPointerMove={mover} onPointerUp={soltar} onPointerCancel={() => (arrastre.current = null)}>
          <defs>
            <pattern id="puntos" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.2" className="er-punto" />
            </pattern>
          </defs>
          <rect width={maxX} height={maxY} fill="url(#puntos)" />

          {/* Relaciones: líneas, rombo, cardinalidades */}
          {m.relaciones.map((r) => {
            const p = posRelacion(r, ents)
            const [a, b] = r.entidades.map((id) => ents[id])
            if (!a || !b) return null
            const elegido = sel?.id === r.id
            const lados = [a, b].map((e, i) => {
              const reflex = a === b
              const destino = reflex ? { x: p.x + (i ? 0 : -60), y: p.y + (i ? 40 : 0) } : p
              const q = borde(e, destino.x, destino.y)
              const ang = Math.atan2(destino.y - q.y, destino.x - q.x)
              const lx = q.x + Math.cos(ang) * 30 - Math.sin(ang) * 14
              const ly = q.y + Math.sin(ang) * 30 + Math.cos(ang) * 14
              return { q, lx, ly, card: r.cardinalidades?.[i] }
            })
            return (
              <g key={r.id}>
                {lados.map((l, i) => (
                  <g key={i}>
                    <line x1={l.q.x} y1={l.q.y} x2={p.x} y2={p.y} className="er-linea" />
                    <text x={l.lx} y={l.ly} className="er-card" textAnchor="middle" dominantBaseline="middle">{l.card}</text>
                  </g>
                ))}
                <g className={`er-rombo ${elegido ? 'elegido' : ''}`} onPointerDown={(ev) => empezar(ev, 'relacion', r.id)} onClick={(ev) => ev.stopPropagation()}>
                  <polygon points={`${p.x},${p.y - 30} ${p.x + 75},${p.y} ${p.x},${p.y + 30} ${p.x - 75},${p.y}`} />
                  <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle" className="er-nombre-rel">{r.nombre}</text>
                  {r.atributos?.length > 0 && (
                    <text x={p.x} y={p.y + 48} textAnchor="middle" className="er-atr-rel">
                      {r.atributos.map(textoAtributo).join(', ')}
                    </text>
                  )}
                </g>
              </g>
            )
          })}

          {/* Entidades */}
          {m.entidades.map((e) => {
            const h = altoEntidad(e)
            const elegido = sel?.id === e.id || conectando === e.id
            return (
              <g key={e.id} className={`er-entidad ${elegido ? 'elegido' : ''}`} transform={`translate(${e.x},${e.y})`}
                onPointerDown={(ev) => empezar(ev, 'entidad', e.id)} onClick={(ev) => ev.stopPropagation()}>
                <rect width={ANCHO} height={h} rx="10" className="er-caja" />
                {e.debil && <rect x="4" y="4" width={ANCHO - 8} height={h - 8} rx="7" className="er-caja-debil" />}
                <text x={ANCHO / 2} y="26" textAnchor="middle" className="er-nombre">{e.nombre}</text>
                <line x1="0" y1="40" x2={ANCHO} y2="40" className="er-separador" />
                {(e.atributos || []).map((at, i) => (
                  <text key={i} x="14" y={62 + i * 22} className={`er-atr ${at.pk ? 'pk' : ''}`}>
                    {at.pk ? '🔑 ' : '• '}{textoAtributo(at)}
                  </text>
                ))}
              </g>
            )
          })}
        </svg>
        {!m.entidades.length && <p className="er-vacio">{soloLectura ? 'Sin modelo' : 'Pulsa «＋ Entidad» para empezar'}</p>}
      </div>

      {!soloLectura && seleccionado && (
        <Panel tipo={sel.tipo} obj={seleccionado} m={m} ents={ents} cambiar={cambiar} cerrar={() => setSel(null)} />
      )}
      {!soloLectura && !seleccionado && (
        <p className="nota">Toca una entidad o un rombo para editarlo. Arrástralos para moverlos. Las cardinalidades (mín,máx) indican cómo participa cada entidad en la relación.</p>
      )}
    </div>
  )
}

function Panel({ tipo, obj, m, ents, cambiar, cerrar }) {
  const lista = tipo === 'entidad' ? 'entidades' : 'relaciones'
  const set = (cambios) => cambiar({ ...m, [lista]: m[lista].map((x) => (x.id === obj.id ? { ...x, ...cambios } : x)) })
  const setAtr = (i, cambios) => set({ atributos: obj.atributos.map((a, j) => (j === i ? { ...a, ...cambios } : a)) })

  function borrar() {
    if (tipo === 'entidad') {
      cambiar({ entidades: m.entidades.filter((e) => e.id !== obj.id), relaciones: m.relaciones.filter((r) => !r.entidades.includes(obj.id)) })
    } else {
      cambiar({ ...m, relaciones: m.relaciones.filter((r) => r.id !== obj.id) })
    }
    cerrar()
  }

  return (
    <div className="tarjeta er-panel">
      <div className="fila">
        <h3>{tipo === 'entidad' ? 'Entidad' : 'Relación'}</h3>
        <button type="button" className="icono" onClick={cerrar} aria-label="Cerrar">✕</button>
      </div>
      <label>Nombre<input value={obj.nombre} onChange={(e) => set({ nombre: e.target.value.toUpperCase().replace(/\s+/g, '_') })} /></label>

      {tipo === 'entidad' && (
        <label className="check"><input type="checkbox" checked={!!obj.debil} onChange={(e) => set({ debil: e.target.checked })} />Entidad débil</label>
      )}

      {tipo === 'relacion' && obj.entidades.map((id, i) => (
        <label key={i}>Participación de {ents[id]?.nombre}
          <select value={obj.cardinalidades[i]} onChange={(e) => set({ cardinalidades: obj.cardinalidades.map((c, j) => (j === i ? e.target.value : c)) })}>
            {CARDINALIDADES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      ))}

      <label>Atributos</label>
      {(obj.atributos || []).map((at, i) => (
        <div key={i} className="er-fila-atr">
          <input value={at.nombre} onChange={(e) => setAtr(i, { nombre: e.target.value.toLowerCase().replace(/\s+/g, '_') })} />
          {tipo === 'entidad' && (
            <>
              <button type="button" className={at.pk ? 'chip activo' : 'chip'} onClick={() => setAtr(i, { pk: !at.pk })}>Clave</button>
              <button type="button" className={at.multivaluado ? 'chip activo' : 'chip'} onClick={() => setAtr(i, { multivaluado: !at.multivaluado, derivado: false })}>Multi</button>
              <button type="button" className={at.derivado ? 'chip activo' : 'chip'} onClick={() => setAtr(i, { derivado: !at.derivado, multivaluado: false })}>Deriv.</button>
            </>
          )}
          <button type="button" className="icono" onClick={() => set({ atributos: obj.atributos.filter((_, j) => j !== i) })} aria-label="Quitar">🗑️</button>
        </div>
      ))}
      <button type="button" className="secundario" onClick={() => set({ atributos: [...(obj.atributos || []), { nombre: 'atributo' }] })}>＋ Atributo</button>
      <button type="button" className="peligro" onClick={borrar}>Borrar {tipo === 'entidad' ? 'entidad' : 'relación'}</button>
    </div>
  )
}
