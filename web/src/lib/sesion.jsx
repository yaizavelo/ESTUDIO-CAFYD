import { createContext, useContext, useEffect, useState } from 'react'
import { sb } from './supabase'

const Ctx = createContext(null)

export function SesionProvider({ children }) {
  const [sesion, setSesion] = useState(undefined)
  const [perfil, setPerfil] = useState(null)

  async function cargarPerfil(uid) {
    if (!uid) return setPerfil(null)
    const { data } = await sb.from('perfiles').select('*').eq('id', uid).single()
    setPerfil(data)
  }

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      setSesion(data.session)
      cargarPerfil(data.session?.user.id)
    })
    const { data } = sb.auth.onAuthStateChange((_e, s) => {
      setSesion(s)
      cargarPerfil(s?.user.id)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <Ctx.Provider value={{ sesion, perfil, recargarPerfil: () => cargarPerfil(sesion?.user.id) }}>
      {children}
    </Ctx.Provider>
  )
}

export const useSesion = () => useContext(Ctx)
