import { createClient } from '@supabase/supabase-js'

// Estas claves son públicas (la seguridad la ponen las políticas RLS de la base de datos)
const URL_SB = import.meta.env.VITE_SUPABASE_URL || 'https://cpeetqdwhzfdyyrejyyy.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_BkpPWCFeEeC08R8ksF7OHQ_YTgohcmZ'

export const sb = createClient(URL_SB, KEY)

// Llama a una función del servidor y devuelve un error legible
export async function fn(nombre, body) {
  const { data, error } = await sb.functions.invoke(nombre, { body })
  if (error) {
    let msg = error.message
    const estado = error.context?.status
    try {
      const j = await error.context.json()
      msg = j.error || msg
    } catch {
      if (estado === 546 || estado === 504) msg = 'El servidor se quedó sin tiempo o recursos. Prueba con menos archivos a la vez o inténtalo de nuevo en un momento.'
      else if (estado === 429) msg = 'Has llegado al límite de uso de la IA por ahora. Espera un minuto y vuelve a intentarlo.'
      else msg = 'No se pudo completar la acción. Inténtalo de nuevo en un momento.'
    }
    throw new Error(msg)
  }
  return data
}

export const NIVELES = {
  aprobado: 'Aprobado',
  notable: 'Notable',
  matricula: 'Matrícula de honor',
}

export const TIPOS = {
  apuntes: { nombre: 'Apuntes', icono: '📝', color: '#3b6cf6' },
  test: { nombre: 'Test', icono: '✅', color: '#12a26b' },
  desarrollo: { nombre: 'Desarrollo', icono: '✍️', color: '#8b5cf6' },
  podcast: { nombre: 'Podcast', icono: '🎧', color: '#f2613f' },
  flashcards: { nombre: 'Flashcards', icono: '🃏', color: '#e8a400' },
}

export const nombreSeguro = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]/g, '_')
