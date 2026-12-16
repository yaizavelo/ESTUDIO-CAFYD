import { sb } from './supabase'

// Reúne tus resultados (test, desarrollo, flashcards y modelos E-R) por tema
// y señala en qué temas fallas más, para que sepas qué repasar.
export async function analizar(matriculaId) {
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

  const todos = Object.values(temas)
  const lista = todos
    .filter((t) => t.intentos >= 2 || t.fuentes['modelos E-R'])
    .map((t) => {
      const pct = t.puntos / t.intentos
      return { ...t, pct, nivel: pct < 0.5 ? 'flojo' : pct < 0.75 ? 'mejorable' : 'bien' }
    })
    .sort((a, b) => a.pct - b.pct)
  return {
    temas: lista,
    intentos: todos.reduce((s, t) => s + t.intentos, 0),
    puntos: todos.reduce((s, t) => s + t.puntos, 0),
    pendientesFlash: 0,
  }
}


// Días que faltan para el examen (0 = hoy; negativo = ya pasó)
export function diasHasta(fecha) {
  if (!fecha) return null
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  return Math.round((new Date(`${fecha}T00:00:00`) - hoy) / 86400000)
}

export const NOTA_OBJETIVO = { aprobado: 5, notable: 7, matricula: 9 }
// Cuánta práctica (respuestas, tarjetas repasadas, modelos corregidos) hace falta para dar el nivel por cubierto
const PRACTICA_OBJETIVO = { aprobado: 60, notable: 120, matricula: 200 }

// Estimación orientativa: combina lo bien que respondes (dominio) con cuánto has practicado (cobertura)
export function estimar({ intentos, puntos }, nivel, dias) {
  if (intentos < 5) return null
  const dominio = puntos / intentos
  const cobertura = Math.min(1, intentos / PRACTICA_OBJETIVO[nivel])
  const nota = Math.round(10 * dominio * (0.55 + 0.45 * cobertura) * 10) / 10
  const objetivo = NOTA_OBJETIVO[nivel]
  const falta = Math.max(0, objetivo - nota)
  const practicaPendiente = Math.max(0, PRACTICA_OBJETIVO[nivel] - intentos)
  const porDia = dias > 0 ? Math.ceil(practicaPendiente / dias) : practicaPendiente
  let estado, consejo
  if (nota >= objetivo) {
    estado = 'listo'
    consejo = '¡Vas en camino de tu objetivo! Mantén el ritmo repasando las flashcards de cada día.'
  } else if (dominio < 0.6) {
    estado = 'riesgo'
    consejo = 'Fallas bastantes preguntas: céntrate en «A mejorar» y crea repasos de esos temas antes de hacer más test.'
  } else if (cobertura < 0.6) {
    estado = 'camino'
    consejo = 'Aciertas bastante, pero has practicado poco: haz más test y flashcards para que la estimación suba.'
  } else {
    estado = 'camino'
    consejo = 'Te falta poco: repasa tus puntos flojos y haz un test de repaso general.'
  }
  return { nota, dominio, cobertura, objetivo, falta, porDia, estado, consejo, preparacion: Math.round(Math.min(1, nota / objetivo) * 100) }
}
