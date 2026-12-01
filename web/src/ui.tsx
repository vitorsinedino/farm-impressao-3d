import { Children, cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ApiError } from './api'

// ---------- formatadores ----------
export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const dataCurta = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—'
export const dataHora = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
export const minutos = (m?: number | null) => (m == null ? '—' : m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`)
export const paraInputData = (iso: string) => iso.slice(0, 10)

const ROTULOS: Record<string, string> = {
  NA_FILA: 'Na fila',
  IMPRIMINDO: 'Imprimindo',
  POS_PROCESSAMENTO: 'Pós-processamento',
  CONCLUIDO: 'Concluído',
  FALHOU: 'Falhou',
  CANCELADO: 'Cancelado',
  DISPONIVEL: 'Disponível',
  EM_MANUTENCAO: 'Em manutenção',
  DESATIVADA: 'Desativada',
  ABERTO: 'Aberto',
  EM_PRODUCAO: 'Em produção',
  PRONTO: 'Pronto',
  ENTREGUE: 'Entregue',
  MONOCROMATICA: 'Monocromática',
  MULTICOR: 'Multicor',
  OPERADOR: 'Operador',
  ADMINISTRADOR: 'Administrador',
  DESCOLOU_DA_MESA: 'Descolou da mesa',
  ENTUPIMENTO: 'Entupimento',
  FALTA_DE_FILAMENTO: 'Falta de filamento',
  ESPAGUETE: 'Espaguete',
  QUEDA_DE_ENERGIA: 'Queda de energia',
  REPROVADA_NA_INSPECAO: 'Reprovada na inspeção',
  OUTRO: 'Outro',
  PREVENTIVA: 'Preventiva',
  CORRETIVA: 'Corretiva',
  MANHA: 'Manhã',
  TARDE: 'Tarde',
  NOITE: 'Noite',
}
export const rotulo = (s: string) => ROTULOS[s] ?? s

const CORES_STATUS: Record<string, string> = {
  NA_FILA: 'bg-slate-100 text-slate-700 ring-slate-300',
  IMPRIMINDO: 'bg-blue-50 text-blue-700 ring-blue-300',
  POS_PROCESSAMENTO: 'bg-violet-50 text-violet-700 ring-violet-300',
  CONCLUIDO: 'bg-emerald-50 text-emerald-700 ring-emerald-300',
  FALHOU: 'bg-red-50 text-red-700 ring-red-300',
  CANCELADO: 'bg-slate-200 text-slate-500 ring-slate-300',
  DISPONIVEL: 'bg-emerald-50 text-emerald-700 ring-emerald-300',
  EM_MANUTENCAO: 'bg-amber-50 text-amber-800 ring-amber-300',
  DESATIVADA: 'bg-slate-200 text-slate-500 ring-slate-300',
  ABERTO: 'bg-sky-50 text-sky-700 ring-sky-300',
  EM_PRODUCAO: 'bg-blue-50 text-blue-700 ring-blue-300',
  PRONTO: 'bg-emerald-50 text-emerald-700 ring-emerald-300',
  ENTREGUE: 'bg-slate-100 text-slate-600 ring-slate-300',
}

export function Status({ valor }: { valor: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${CORES_STATUS[valor] ?? 'bg-slate-100 text-slate-700 ring-slate-300'}`}>
      {rotulo(valor)}
    </span>
  )
}

export function Tag({ children, cor = 'slate' }: { children: ReactNode; cor?: 'slate' | 'amber' | 'red' | 'indigo' | 'emerald' }) {
  const cores = {
    slate: 'bg-slate-100 text-slate-700',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-red-100 text-red-700',
    indigo: 'bg-indigo-100 text-indigo-700',
    emerald: 'bg-emerald-100 text-emerald-700',
  }
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${cores[cor]}`}>{children}</span>
}

// ---------- avisos ----------
interface Aviso {
  id: number
  tipo: 'erro' | 'ok'
  titulo: string
  texto: string
}
const AvisoCtx = createContext<{ erro: (e: unknown) => void; ok: (t: string) => void }>({ erro: () => {}, ok: () => {} })
export const useAviso = () => useContext(AvisoCtx)

export function AvisoProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const remover = (id: number) => setAvisos((a) => a.filter((x) => x.id !== id))
  const adicionar = useCallback((a: Omit<Aviso, 'id'>) => {
    const id = Date.now() + Math.random()
    setAvisos((lista) => [...lista.slice(-3), { ...a, id }])
    setTimeout(() => remover(id), a.tipo === 'erro' ? 9000 : 3500)
  }, [])
  const erro = useCallback(
    (e: unknown) =>
      adicionar(
        e instanceof ApiError
          ? { tipo: 'erro', titulo: e.tipo, texto: e.message }
          : { tipo: 'erro', titulo: 'Erro', texto: e instanceof Error ? e.message : String(e) },
      ),
    [adicionar],
  )
  const ok = useCallback((texto: string) => adicionar({ tipo: 'ok', titulo: 'Pronto', texto }), [adicionar])

  return (
    <AvisoCtx.Provider value={{ erro, ok }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:top-auto sm:bottom-0 sm:items-end sm:pt-3 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {avisos.map((a) => (
          <div
            key={a.id}
            role={a.tipo === 'erro' ? 'alert' : 'status'}
            data-aviso={a.tipo}
            className={`pointer-events-auto w-full max-w-md rounded-lg border p-3 shadow-lg ${a.tipo === 'erro' ? 'border-red-200 bg-red-50 text-red-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-semibold">{a.titulo}</p>
                <p className="text-sm break-words">{a.texto}</p>
              </div>
              <button className="shrink-0 rounded px-1 text-lg leading-none opacity-60 hover:opacity-100" onClick={() => remover(a.id)} aria-label="Fechar aviso">
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </AvisoCtx.Provider>
  )
}

// ---------- blocos ----------
export function Pagina({ titulo, acoes, children }: { titulo: string; acoes?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-3 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold sm:text-2xl">{titulo}</h1>
        {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
      </div>
      {children}
    </div>
  )
}

export function Cartao({ titulo, acoes, children, className = '' }: { titulo?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(titulo || acoes) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          {titulo && <h2 className="font-semibold">{titulo}</h2>}
          {acoes}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

type Variante = 'primario' | 'secundario' | 'perigo' | 'sucesso' | 'fantasma'
export function Botao({
  variante = 'secundario',
  className = '',
  ocupado,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; ocupado?: boolean }) {
  const v: Record<Variante, string> = {
    primario: 'bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-600',
    secundario: 'bg-white text-slate-800 hover:bg-slate-50 border-slate-300',
    perigo: 'bg-white text-red-700 hover:bg-red-50 border-red-300',
    sucesso: 'bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600',
    fantasma: 'bg-transparent text-slate-600 hover:bg-slate-100 border-transparent',
  }
  return (
    <button
      {...props}
      disabled={props.disabled || ocupado}
      className={`inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${v[variante]} ${className}`}
    >
      {ocupado ? '…' : props.children}
    </button>
  )
}

export function Campo({ rotulo: r, children, dica }: { rotulo: string; children: ReactNode; dica?: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-sm font-medium text-slate-700">{r}</span>
      {children}
      {dica && <span className="mt-1 block text-xs text-slate-500">{dica}</span>}
    </label>
  )
}

export const classeInput =
  'block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200'

export function Entrada(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${classeInput} ${props.className ?? ''}`} />
}

export function Selecao(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${classeInput} ${props.className ?? ''}`} />
}

export function Modal({ titulo, aberto, aoFechar, children }: { titulo: string; aberto: boolean; aoFechar: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!aberto) return
    const anterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar()
    window.addEventListener('keydown', esc)
    return () => {
      document.body.style.overflow = anterior
      window.removeEventListener('keydown', esc)
    }
  }, [aberto, aoFechar])
  if (!aberto) return null
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4" onClick={aoFechar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:max-h-[88vh] sm:rounded-2xl"
        style={{ maxHeight: 'min(92dvh, 92vh)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="font-semibold">{titulo}</h2>
          <button className="rounded-lg px-2 text-2xl leading-none text-slate-500 hover:bg-slate-100" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </header>
        <div className="overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>
}

/**
 * Tabela no desktop; no celular cada linha vira um cartão com o rótulo da coluna
 * ao lado do valor, sem rolagem lateral.
 */
export function Tabela({ cabecalho, children }: { cabecalho: string[]; children: ReactNode }) {
  const linhas = Children.toArray(children).map((linha) =>
    isValidElement<{ children?: ReactNode }>(linha)
      ? cloneElement(
          linha,
          {},
          Children.toArray(linha.props.children).map((cel, i) =>
            isValidElement<{ rotulo?: string }>(cel) ? cloneElement(cel, { rotulo: cabecalho[i] }) : cel,
          ),
        )
      : linha,
  )
  return (
    <table className="block w-full text-left text-sm sm:table">
      <thead className="hidden sm:table-header-group">
        <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
          {cabecalho.map((c, i) => (
            <th key={i} className="px-2 py-2 font-medium whitespace-nowrap">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block space-y-2 sm:table-row-group sm:space-y-0 sm:divide-y sm:divide-slate-100 [&>tr]:block [&>tr]:rounded-lg [&>tr]:border [&>tr]:border-slate-200 [&>tr]:p-2 sm:[&>tr]:table-row sm:[&>tr]:rounded-none sm:[&>tr]:border-0 sm:[&>tr]:p-0">
        {linhas}
      </tbody>
    </table>
  )
}

export function Td({ children, className = '', rotulo: r }: { children?: ReactNode; className?: string; rotulo?: string }) {
  return (
    <td
      data-rotulo={r || undefined}
      className={`flex min-w-0 items-center justify-between gap-3 px-1 py-1 text-right break-words sm:table-cell sm:px-2 sm:py-2 sm:text-left sm:align-middle ${r ? "before:shrink-0 before:text-xs before:font-medium before:text-slate-500 before:content-[attr(data-rotulo)] sm:before:content-none" : 'justify-end'} ${className}`}
    >
      <div className="min-w-0">{children}</div>
    </td>
  )
}

/** Busca dados e recarrega quando pedido. */
export function useDados<T>(carregar: () => Promise<T>, deps: unknown[] = []) {
  const [dados, setDados] = useState<T | null>(null)
  const [carregando, setCarregando] = useState(true)
  const { erro } = useAviso()
  const recarregar = useCallback(async () => {
    try {
      setDados(await carregar())
    } catch (e) {
      erro(e)
    } finally {
      setCarregando(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    recarregar()
  }, [recarregar])
  return { dados, carregando, recarregar }
}

/** Executa uma ação da API mostrando o erro da exceção de domínio como aviso. */
export function useAcao() {
  const { erro, ok } = useAviso()
  const [ocupado, setOcupado] = useState<string | null>(null)
  const executar = useCallback(
    async (chave: string, fn: () => Promise<unknown>, sucesso?: string) => {
      setOcupado(chave)
      try {
        await fn()
        if (sucesso) ok(sucesso)
        return true
      } catch (e) {
        erro(e)
        return false
      } finally {
        setOcupado(null)
      }
    },
    [erro, ok],
  )
  return { executar, ocupado }
}
