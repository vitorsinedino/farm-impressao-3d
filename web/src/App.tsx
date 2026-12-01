import { createContext, useContext, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { definirAoExpirar, get, post } from './api'
import Admin from './pages/Admin'
import Filamentos from './pages/Filamentos'
import Fila from './pages/Fila'
import Impressoras from './pages/Impressoras'
import Login from './pages/Login'
import Painel from './pages/Painel'
import PecasClientes from './pages/PecasClientes'
import Pedidos from './pages/Pedidos'
import { rotulo } from './ui'

export interface UsuarioLogado {
  id: string
  nome: string
  email: string
  tipo: 'OPERADOR' | 'ADMINISTRADOR'
  impressorasAtribuidas?: string[]
  limiteDescontoPct?: number
}

const SessaoCtx = createContext<{ usuario: UsuarioLogado; ehAdmin: boolean }>(null as any)
export const useSessao = () => useContext(SessaoCtx)

const MENU = [
  { para: '/', rotulo: 'Painel' },
  { para: '/fila', rotulo: 'Fila de trabalhos' },
  { para: '/pedidos', rotulo: 'Pedidos' },
  { para: '/impressoras', rotulo: 'Impressoras' },
  { para: '/filamentos', rotulo: 'Filamentos' },
  { para: '/cadastros', rotulo: 'Peças e clientes' },
  { para: '/admin', rotulo: 'Administração', soAdmin: true },
]

export default function App() {
  const [usuario, setUsuario] = useState<UsuarioLogado | null | undefined>(undefined)

  useEffect(() => {
    definirAoExpirar(() => setUsuario(null))
    get<UsuarioLogado>('/auth/me')
      .then(setUsuario)
      .catch(() => setUsuario(null))
  }, [])

  if (usuario === undefined) return <div className="grid min-h-screen place-items-center text-slate-500">Carregando…</div>
  if (!usuario) return <Login aoEntrar={setUsuario} />

  const ehAdmin = usuario.tipo === 'ADMINISTRADOR'
  const sair = async () => {
    await post('/auth/logout').catch(() => {})
    setUsuario(null)
  }

  return (
    <SessaoCtx.Provider value={{ usuario, ehAdmin }}>
      <div className="flex min-h-screen flex-col lg:flex-row">
        <aside className="sticky top-0 z-30 bg-slate-900 text-slate-100 lg:h-screen lg:w-60 lg:shrink-0">
          <div className="flex items-center justify-between gap-2 px-4 py-3 lg:block lg:py-5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-500 font-bold">3D</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight">Farm de Impressão</p>
                <p className="truncate text-xs text-slate-400">{usuario.nome} · {rotulo(usuario.tipo)}</p>
              </div>
            </div>
            <button onClick={sair} className="shrink-0 rounded-lg px-2 py-1 text-sm text-slate-300 hover:bg-slate-800 lg:mt-4 lg:w-full lg:text-left">
              Sair
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-2 pb-2 lg:flex-col lg:overflow-visible lg:px-3" aria-label="Menu principal">
            {MENU.filter((m) => !m.soAdmin || ehAdmin).map((m) => (
              <NavLink
                key={m.para}
                to={m.para}
                end={m.para === '/'}
                className={({ isActive }) =>
                  `shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`
                }
              >
                {m.rotulo}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 pb-24">
          <Routes>
            <Route path="/" element={<Painel />} />
            <Route path="/fila" element={<Fila />} />
            <Route path="/pedidos" element={<Pedidos />} />
            <Route path="/pedidos/:id" element={<Pedidos />} />
            <Route path="/impressoras" element={<Impressoras />} />
            <Route path="/filamentos" element={<Filamentos />} />
            <Route path="/cadastros" element={<PecasClientes />} />
            <Route path="/admin" element={ehAdmin ? <Admin /> : <Navigate to="/" />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
      </div>
    </SessaoCtx.Provider>
  )
}
