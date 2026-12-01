import { useState, type FormEvent } from 'react'
import { ApiError, post } from '../api'
import type { UsuarioLogado } from '../App'
import { Botao, Campo, Entrada } from '../ui'

export default function Login({ aoEntrar }: { aoEntrar: (u: UsuarioLogado) => void }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setOcupado(true)
    setErro(null)
    try {
      aoEntrar(await post<UsuarioLogado>('/auth/login', { email, senha }))
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não foi possível entrar')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 p-4">
      <form onSubmit={entrar} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-600 font-bold text-white">3D</span>
          <div>
            <h1 className="text-lg font-semibold leading-tight">Farm de Impressão 3D</h1>
            <p className="text-sm text-slate-500">Entre para gerenciar a produção</p>
          </div>
        </div>
        <Campo rotulo="E-mail">
          <Entrada type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Campo>
        <Campo rotulo="Senha">
          <Entrada type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
        </Campo>
        {erro && (
          <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">
            {erro}
          </p>
        )}
        <Botao variante="primario" type="submit" className="w-full" ocupado={ocupado}>
          Entrar
        </Botao>
        <details className="text-xs text-slate-500">
          <summary className="cursor-pointer">Usuários de demonstração</summary>
          <p className="mt-2">Administrador: admin@farm3d.dev / admin123</p>
          <p>Operador: operador@farm3d.dev / operador123</p>
        </details>
      </form>
    </div>
  )
}
