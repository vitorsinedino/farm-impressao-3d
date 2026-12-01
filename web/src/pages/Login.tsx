import { useState, type FormEvent } from 'react'
import { post } from '../api'
import { Logo, type UsuarioLogado } from '../App'
import { AlertaErro, Botao, Campo, Entrada } from '../ui'

export default function Login({ aoEntrar }: { aoEntrar: (u: UsuarioLogado) => void }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<unknown>(null)
  const [ocupado, setOcupado] = useState(false)

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setOcupado(true)
    setErro(null)
    try {
      aoEntrar(await post<UsuarioLogado>('/auth/login', { email, senha }))
    } catch (err) {
      setErro(err)
    } finally {
      setOcupado(false)
    }
  }

  const demo = (e: string, s: string) => {
    setEmail(e)
    setSenha(s)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-fundo p-6">
      <main className="flex w-full max-w-[420px] flex-col gap-4">
        <div className="flex items-center justify-center gap-3">
          <Logo tamanho={40} />
          <div className="flex flex-col">
            <span className="text-[22px] font-bold leading-tight">Farm 3D</span>
            <span className="text-[13px] text-apagado">Gestão de farm de impressão</span>
          </div>
        </div>
        <form onSubmit={entrar} className="flex flex-col gap-4 rounded-lg border-b-[3px] border-primaria bg-white p-6 shadow-cartao">
          <h1 className="m-0 text-xl font-medium">Entrar</h1>
          <AlertaErro erro={erro} />
          <Campo rotulo="E-mail ou usuário">
            <Entrada type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" placeholder="voce@farm.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Campo>
          <Campo rotulo="Senha">
            <Entrada type="password" autoComplete="current-password" placeholder="Sua senha" value={senha} onChange={(e) => setSenha(e.target.value)} required />
          </Campo>
          <Botao variante="primario" type="submit" ocupado={ocupado} className="text-[13px]">
            Entrar
          </Botao>
        </form>
        <div className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-cartao">
          <span className="text-xs font-bold uppercase tracking-[.04em] text-apagado">Usuários de demonstração</span>
          <div className="flex flex-wrap gap-3">
            <Botao className="flex-[1_1_160px]" onClick={() => demo('admin@farm3d.dev', 'admin123')}>
              Administrador
            </Botao>
            <Botao className="flex-[1_1_160px]" onClick={() => demo('operador@farm3d.dev', 'operador123')}>
              Operador
            </Botao>
          </div>
          <span className="text-xs text-apagado">Preenche o e-mail e a senha de demonstração; depois é só entrar.</span>
        </div>
      </main>
    </div>
  )
}
