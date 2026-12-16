// Detalles visuales: emoji de cada asignatura, etiquetas con emoji y frases para animar

const EMOJIS = [
  [/fisiolog/, '🫀'], [/anatom|cinesiolog/, '🦴'], [/biomec/, '🦿'], [/psicolog/, '🧠'],
  [/tecnolog|inform|datos|tic/, '💻'], [/estad[ií]stic|m[eé]todo|investig/, '📊'],
  [/nutric|aliment/, '🥗'], [/salud|lesi|readapt|fisioter/, '🩺'], [/entren|rendimiento|fuerza|acondicion/, '🏋️'],
  [/nataci|acu[aá]t|agua/, '🏊'], [/atletis|carrera/, '🏃'], [/f[uú]tbol/, '⚽'], [/baloncesto/, '🏀'],
  [/balonmano/, '🤾'], [/voleibol/, '🏐'], [/tenis|raqueta|p[aá]del/, '🎾'], [/gimn[aá]sia|acrob/, '🤸'],
  [/combate|lucha|judo/, '🥋'], [/danza|expresi|ritmo/, '💃'], [/naturaleza|monta|aire libre/, '🧗'],
  [/gesti|empresa|econom|marketing|derecho|legisla/, '📈'], [/educaci|did[aá]ctic|ense[ñn]/, '🍎'],
  [/sociolog|historia|filosof/, '📜'], [/deporte adaptado|inclusi/, '♿'], [/juego|recreaci|ocio/, '🎲'],
  [/pr[aá]ctic|tfg|trabajo fin/, '🎓'],
]

export function emojiAsignatura(nombre = '') {
  const n = nombre.toLowerCase()
  return (EMOJIS.find(([r]) => r.test(n)) || [null, '📘'])[1]
}

export const CURSOS = { 1: '🌱 1.º curso', 2: '🔥 2.º curso', 3: '🚀 3.º curso', 4: '🏆 4.º curso' }

export const NIVELES_EMOJI = { aprobado: '✅ Aprobado', notable: '⭐ Notable', matricula: '🏆 Matrícula de honor' }

const FRASES = [
  '¿Qué toca entrenar hoy? 💪', 'Un poco cada día y llegas lejos 🏃‍♀️', 'Hoy sumas puntos para el examen 🎯',
  'Calienta motores, ¡a estudiar! 🔥', 'La constancia gana partidos 🏆', 'Modo competición: activado ⚡',
]
export const fraseDelDia = () => FRASES[new Date().getDate() % FRASES.length]

// Cada asignatura tiene su propio color (siempre el mismo para el mismo nombre)
const PALETA = [
  ['#7c3aed', 'linear-gradient(135deg, #6d28d9, #a855f7)'],
  ['#e11d48', 'linear-gradient(135deg, #e11d48, #fb7185)'],
  ['#ea580c', 'linear-gradient(135deg, #ea580c, #fbbf24)'],
  ['#059669', 'linear-gradient(135deg, #059669, #34d399)'],
  ['#0284c7', 'linear-gradient(135deg, #0369a1, #38bdf8)'],
  ['#db2777', 'linear-gradient(135deg, #be185d, #f472b6)'],
  ['#65a30d', 'linear-gradient(135deg, #4d7c0f, #a3e635)'],
  ['#0d9488', 'linear-gradient(135deg, #0f766e, #2dd4bf)'],
  ['#4f46e5', 'linear-gradient(135deg, #4338ca, #818cf8)'],
  ['#d97706', 'linear-gradient(135deg, #b45309, #facc15)'],
  ['#c026d3', 'linear-gradient(135deg, #a21caf, #e879f9)'],
  ['#dc2626', 'linear-gradient(135deg, #b91c1c, #f97316)'],
]
// Se usa el orden en que añadiste la asignatura, así ninguna repite color hasta tener más de 12
export function colorAsignatura(indice = 0) {
  const [color, grad] = PALETA[indice % PALETA.length]
  return { '--c': color, '--g': grad }
}
