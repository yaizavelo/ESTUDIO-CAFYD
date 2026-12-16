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
