import { marked } from 'marked'
import DOMPurify from 'dompurify'

export function Markdown({ texto }) {
  const html = DOMPurify.sanitize(marked.parse(texto || ''))
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />
}

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <div className="cargando">
      <div className="spinner" />
      <span>{texto}</span>
    </div>
  )
}

export function Aviso({ error }) {
  if (!error) return null
  return <div className="aviso">{String(error.message || error)}</div>
}

export function Chips({ opciones, valor, onChange }) {
  return (
    <div className="chips">
      {Object.entries(opciones).map(([k, v]) => (
        <button type="button" key={k} className={valor === k ? 'chip activo' : 'chip'} onClick={() => onChange(k)}>
          {typeof v === 'string' ? v : `${v.icono} ${v.nombre}`}
        </button>
      ))}
    </div>
  )
}

export function Vacio({ children }) {
  return <p className="vacio">{children}</p>
}
