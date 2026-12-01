import { createContext, useContext, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { definirAoExpirar, get, post } from './api'
import Admin from './pages/Admin'
import Filamentos from './pages/Filamentos'
import Fila from './pages/Fila'
import Impressoras from './pages/Impressoras'
import IniciarTrabalho from './pages/IniciarTrabalho'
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

const SessaoCtx = createContext<{ usuario: UsuarioLogado; ehAdmin: boolean }>(null as never)
export const useSessao = () => useContext(SessaoCtx)

const MENU = [
  { para: '/', rotulo: 'Painel', d: 'M4 13h7V4H4zM13 20h7v-9h-7zM4 20h7v-4H4zM13 8h7V4h-7z' },
  { para: '/fila', rotulo: 'Fila de trabalhos', d: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01' },
  { para: '/pedidos', rotulo: 'Pedidos', d: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6' },
  { para: '/impressoras', rotulo: 'Impressoras', d: 'M5 4h14v16H5zM5 15h14M9 4v5h6V4M12 9v2' },
  { para: '/filamentos', rotulo: 'Filamentos', d: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6M21 12h-6' },
  { para: '/cadastros', rotulo: 'Peças e clientes', d: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9' },
  { para: '/admin', rotulo: 'Administração', d: 'M12 3l7 3v5c0 5-3 8-7 10c-4-2-7-5-7-10V6zM9 12l2 2 4-4', soAdmin: true },
]

export function Logo({ tamanho = 32 }: { tamanho?: number }) {
  return (
    <svg aria-hidden="true" width={tamanho} height={tamanho} viewBox="0 0 40 40" fill="none" stroke="#1976d2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="4" width="32" height="32" rx="4" />
      <path d="M11 28h18M13 23h14M15 18h10M20 8v6" />
    </svg>
  )
}

export default function App() {
  const [usuario, setUsuario] = useState<UsuarioLogado | null | undefined>(undefined)

  useEffect(() => {
    definirAoExpirar(() => setUsuario(null))
    get<UsuarioLogado>('/auth/me')
      .then(setUsuario)
      .catch(() => setUsuario(null))
  }, [])

  if (usuario === undefined) return <div className="grid min-h-screen place-items-center text-apagado">Carregando…</div>
  if (!usuario) return <Login aoEntrar={setUsuario} />

  const ehAdmin = usuario.tipo === 'ADMINISTRADOR'
  const sair = async () => {
    await post('/auth/logout').catch(() => {})
    setUsuario(null)
  }

  return (
    <SessaoCtx.Provider value={{ usuario, ehAdmin }}>
      <div className="flex min-h-screen flex-col min-[800px]:flex-row">
        <aside className="bg-white shadow-menu min-[800px]:sticky min-[800px]:top-0 min-[800px]:h-screen min-[800px]:w-[232px] min-[800px]:shrink-0 min-[800px]:overflow-y-auto">
          <nav aria-label="Principal" className="flex flex-col gap-4 px-3 py-4">
            <NavLink to="/" className="flex min-h-11 items-center gap-2.5 px-2 text-texto no-underline hover:text-texto">
              <Logo />
              <span className="text-lg font-bold">Farm 3D</span>
            </NavLink>
            <div className="flex flex-wrap gap-1">
              {MENU.filter((m) => !m.soAdmin || ehAdmin).map((m) => (
                <NavLink
                  key={m.para}
                  to={m.para}
                  end={m.para === '/'}
                  className={({ isActive }) =>
                    `flex min-h-11 min-w-0 flex-[1_1_130px] items-center gap-3 rounded-md px-3 text-sm font-medium no-underline ${isActive ? 'bg-primaria-suave text-[#0d5cab] hover:text-[#0d5cab]' : 'text-texto-2 hover:bg-cinza-suave hover:text-texto'}`
                  }
                >
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                    <path d={m.d} />
                  </svg>
                  <span className="min-w-0 flex-1">{m.rotulo}</span>
                  {m.soAdmin && <span className="rounded-[3px] border border-borda-campo px-1 py-px text-[10px] font-bold tracking-[.04em] text-apagado">ADM</span>}
                </NavLink>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2.5 border-t border-linha px-2 pt-3">
              <div className="flex min-w-0 flex-[1_1_120px] flex-col gap-0.5">
                <span className="truncate text-sm font-medium">{usuario.nome}</span>
                <span className="text-xs text-apagado">{rotulo(usuario.tipo)}</span>
              </div>
              <button onClick={sair} className="min-h-11 px-2 text-xs font-bold uppercase tracking-[.04em] text-perigo-texto">
                Sair
              </button>
            </div>
          </nav>
        </aside>
        <main className="min-w-0 flex-1 pb-16">
          <Routes>
            <Route path="/" element={<Painel />} />
            <Route path="/fila" element={<Fila />} />
            <Route path="/fila/:id/iniciar" element={<IniciarTrabalho />} />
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
