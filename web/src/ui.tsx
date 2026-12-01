import { Children, cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ApiError } from './api'

// ---------- formatadores ----------
export const reais = (centavos: number) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const dataCurta = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—'
export const dataLonga = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'
export const dataHora = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
export const hora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const minutos = (m?: number | null) =>
  m == null ? '—' : m >= 60 ? `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m` : `${Math.round(m)} min`
export const paraInputData = (iso: string) => iso.slice(0, 10)
export const codigo = (prefixo: string, n: number, digitos = 3) => `${prefixo}-${String(n || 0).padStart(digitos, '0')}`

/** "amanhã", "em 3 dias", "atrasado 2 dias" a partir do prazo. */
export function prazoRelativo(iso?: string | null): { texto: string; urgente: boolean } {
  if (!iso) return { texto: '', urgente: false }
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const alvo = new Date(iso)
  alvo.setHours(0, 0, 0, 0)
  const d = Math.round((alvo.getTime() - hoje.getTime()) / 86_400_000)
  if (d < 0) return { texto: `atrasado ${-d} dia${d === -1 ? '' : 's'}`, urgente: true }
  if (d === 0) return { texto: 'hoje', urgente: true }
  if (d === 1) return { texto: 'amanhã', urgente: true }
  return { texto: `em ${d} dias`, urgente: false }
}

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
  PENDENTE: 'Manutenção pendente',
  ABERTO: 'Aberto',
  EM_PRODUCAO: 'Em produção',
  PRONTO: 'Pronto',
  ENTREGUE: 'Entregue',
  MONOCROMATICA: 'Monocromática',
  MULTICOR: 'Multicor',
  OPERADOR: 'Operador',
  ADMINISTRADOR: 'Administrador',
  DESCOLOU_DA_MESA: 'Descolou da mesa',
  ENTUPIMENTO: 'Entupimento do bico',
  FALTA_DE_FILAMENTO: 'Filamento acabou ou quebrou',
  ESPAGUETE: 'Espaguete',
  QUEDA_DE_ENERGIA: 'Queda de energia',
  REPROVADA_NA_INSPECAO: 'Defeito visual na inspeção',
  OUTRO: 'Outro',
  PREVENTIVA: 'Preventiva',
  CORRETIVA: 'Corretiva',
  MANHA: 'Manhã',
  TARDE: 'Tarde',
  NOITE: 'Noite',
}
export const rotulo = (s: string) => ROTULOS[s] ?? s

const CORES_STATUS: Record<string, [string, string]> = {
  NA_FILA: ['#eceff1', '#37474f'],
  IMPRIMINDO: ['#e3f0fc', '#0d5cab'],
  POS_PROCESSAMENTO: ['#ede7f6', '#5e35b1'],
  CONCLUIDO: ['#e6f4e7', '#256b29'],
  FALHOU: ['#fff3d6', '#8a5300'],
  CANCELADO: ['#fde7e7', '#b71c1c'],
  DISPONIVEL: ['#e6f4e7', '#256b29'],
  EM_MANUTENCAO: ['#ede7f6', '#5e35b1'],
  DESATIVADA: ['#eceff1', '#37474f'],
  PENDENTE: ['#fff3d6', '#8a5300'],
  ABERTO: ['#eceff1', '#37474f'],
  EM_PRODUCAO: ['#e3f0fc', '#0d5cab'],
  PRONTO: ['#e6f4e7', '#256b29'],
  ENTREGUE: ['#ede7f6', '#5e35b1'],
}

/** Cor da borda inferior dos cartões de resumo, por estado. */
export const COR_ESTADO = {
  primaria: '#1976d2',
  sucesso: '#2e7d32',
  roxo: '#5e35b1',
  atencao: '#f59f00',
  perigo: '#d32f2f',
  cinza: '#8a94a0',
}

export function Status({ valor, texto }: { valor: string; texto?: string }) {
  const [bg, fg] = CORES_STATUS[valor] ?? ['#eceff1', '#37474f']
  return (
    <span className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-bold" style={{ background: bg, color: fg }}>
      {texto ?? rotulo(valor)}
    </span>
  )
}

export function Etiqueta({ children, tom = 'neutro' }: { children: ReactNode; tom?: 'neutro' | 'ok' | 'atencao' | 'perigo' | 'info' }) {
  const t = {
    neutro: ['#eceff1', '#37474f'],
    ok: ['#e6f4e7', '#256b29'],
    atencao: ['#fff3d6', '#8a5300'],
    perigo: ['#fde7e7', '#b71c1c'],
    info: ['#e3f0fc', '#0d5cab'],
  }[tom]
  return (
    <span className="inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-full px-2 text-[11px] font-bold" style={{ background: t[0], color: t[1] }}>
      {children}
    </span>
  )
}

// ---------- cores de filamento ----------
const CORES_FILAMENTO: Record<string, string> = {
  verde: '#43a047',
  'verde oliva': '#708238',
  vermelho: '#e53935',
  'vermelho bombeiro': '#b71c1c',
  prata: '#c0c4c8',
  azul: '#1e88e5',
  amarelo: '#fdd835',
  laranja: '#fb8c00',
  bege: '#e8d5b5',
  dourado: '#d4af37',
  marrom: '#795548',
  branco: '#f5f5f5',
  preto: '#212121',
  cinza: '#9e9e9e',
  caucasiano: '#f1c9a5',
  roxo: '#8e24aa',
}
export const corHex = (cor: string) => CORES_FILAMENTO[cor.trim().toLowerCase()] ?? '#bdbdbd'

export function Bolinha({ cor, tamanho = 14 }: { cor: string; tamanho?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full border-2 border-neutro"
      style={{ width: tamanho, height: tamanho, background: corHex(cor) }}
    />
  )
}

// ---------- imagens dos modelos ----------
export function imagemModelo(modelo?: string | null): string | null {
  const m = (modelo ?? '').toLowerCase()
  if (m.includes('kobra')) return '/impressoras/kobra-x.png'
  if (m.includes('mini')) return null
  if (m.includes('a1')) return '/impressoras/a1-ams.png'
  if (m.includes('creator')) return '/impressoras/creator-5.png'
  return null
}

export const modeloCurto = (modelo?: string | null) =>
  (modelo ?? '').replace(/^(Anycubic|Bambu Lab|Flashforge)\s+/i, '').replace(' + AMS lite', ' + AMS') || '—'

export function FotoImpressora({ modelo, altura = 130, largura }: { modelo?: string | null; altura?: number; largura?: number }) {
  const src = imagemModelo(modelo)
  if (src) {
    return (
      <img
        src={src}
        alt={modelo ?? 'Impressora'}
        className="block object-contain"
        style={{ height: altura, width: largura ?? '100%' }}
        decoding="async"
      />
    )
  }
  return (
    <div
      className="flex shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-borda-campo p-2 text-center text-xs text-apagado"
      style={{ height: altura, width: largura ?? '100%' }}
    >
      <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 4h14v16H5zM5 15h14M9 4v5h6V4M12 9v2" />
      </svg>
      {modeloCurto(modelo)}
    </div>
  )
}

// ---------- avisos ----------
interface Aviso {
  id: number
  tipo: 'erro' | 'ok'
  titulo: string
  detalhe?: string
}
const AvisoCtx = createContext<{ erro: (e: unknown) => void; ok: (t: string) => void }>({ erro: () => {}, ok: () => {} })
export const useAviso = () => useContext(AvisoCtx)

export const detalheErro = (e: unknown) =>
  e instanceof ApiError ? { titulo: e.message, detalhe: `${e.tipo} · HTTP ${e.status}` } : { titulo: e instanceof Error ? e.message : String(e), detalhe: undefined }

export function AvisoProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const remover = (id: number) => setAvisos((a) => a.filter((x) => x.id !== id))
  const adicionar = useCallback((a: Omit<Aviso, 'id'>) => {
    const id = Date.now() + Math.random()
    setAvisos((lista) => [...lista.slice(-2), { ...a, id }])
    setTimeout(() => remover(id), a.tipo === 'erro' ? 9000 : 3500)
  }, [])
  const erro = useCallback((e: unknown) => adicionar({ tipo: 'erro', ...detalheErro(e) }), [adicionar])
  const ok = useCallback((titulo: string) => adicionar({ tipo: 'ok', titulo }), [adicionar])

  return (
    <AvisoCtx.Provider value={{ erro, ok }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {avisos.map((a) => (
          <div
            key={a.id}
            role={a.tipo === 'erro' ? 'alert' : 'status'}
            data-aviso={a.tipo}
            className={`pointer-events-auto flex w-full max-w-xl items-start gap-3 rounded-md border px-3.5 py-3 shadow-lg ${a.tipo === 'erro' ? 'border-perigo bg-perigo-suave text-[#8e1b1b]' : 'border-sucesso bg-[#e6f4e7] text-[#1d5221]'}`}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <strong className="text-[15px] font-bold break-words">{a.titulo}</strong>
              {a.detalhe && <span className="font-mono text-xs">{a.detalhe}</span>}
            </div>
            <button className="-my-1 min-h-9 shrink-0 rounded px-2 text-xs font-bold uppercase tracking-wide opacity-80 hover:opacity-100" onClick={() => remover(a.id)}>
              Fechar
            </button>
          </div>
        ))}
      </div>
    </AvisoCtx.Provider>
  )
}

/** Aviso de erro da exceção no topo da tela ou do diálogo. */
export function AlertaErro({ erro }: { erro: unknown }) {
  if (!erro) return null
  const d = detalheErro(erro)
  return (
    <div role="alert" className="flex flex-col gap-1 rounded-md border border-perigo bg-perigo-suave px-3.5 py-3 text-[#8e1b1b]">
      <strong className="text-[15px] font-bold">{d.titulo}</strong>
      {d.detalhe && <span className="font-mono text-xs">{d.detalhe}</span>}
    </div>
  )
}

// ---------- blocos ----------
export function Pagina({ titulo, subtitulo, acoes, voltar, children }: { titulo: ReactNode; subtitulo?: ReactNode; acoes?: ReactNode; voltar?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          {voltar}
          <h1 className="m-0 text-[26px] font-medium leading-tight">{titulo}</h1>
          {subtitulo && <span className="text-sm text-apagado">{subtitulo}</span>}
        </div>
        {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
      </header>
      {children}
    </div>
  )
}

export function Cartao({
  titulo,
  acoes,
  children,
  className = '',
  destaque,
  semPadding,
}: {
  titulo?: ReactNode
  acoes?: ReactNode
  children: ReactNode
  className?: string
  destaque?: string
  semPadding?: boolean
}) {
  return (
    <section
      className={`flex min-w-0 flex-col gap-3 rounded-lg bg-superficie shadow-cartao ${semPadding ? 'p-2' : 'p-4'} ${className}`}
      style={destaque ? { borderBottom: `3px solid ${destaque}` } : undefined}
    >
      {(titulo || acoes) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {titulo && <h2 className="m-0 text-base font-medium">{titulo}</h2>}
          {acoes}
        </div>
      )}
      {children}
    </section>
  )
}

export function Resumo({ rotulo: r, valor, nota, cor }: { rotulo: string; valor: ReactNode; nota?: ReactNode; cor: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-superficie px-3.5 py-3 shadow-cartao" style={{ borderBottom: `3px solid ${cor}` }}>
      <span className="text-xs font-bold text-texto-2">{r}</span>
      <span className="text-2xl leading-tight">{valor}</span>
      {nota && <span className="truncate text-xs text-apagado">{nota}</span>}
    </div>
  )
}

export function RotuloCampo({ children }: { children: ReactNode }) {
  return <span className="text-[11px] font-bold uppercase tracking-[.05em] text-apagado">{children}</span>
}

type Variante = 'avanca' | 'neutro' | 'atencao' | 'perigo' | 'primario' | 'acao' | 'contorno' | 'sucesso' | 'link'
const VARIANTES: Record<Variante, string> = {
  avanca: 'border-sucesso bg-white text-sucesso-texto hover:bg-[#f1f8f1]',
  neutro: 'border-primaria bg-white text-primaria-texto hover:bg-[#f0f7fe]',
  atencao: 'border-atencao bg-white text-atencao-texto hover:bg-atencao-suave',
  perigo: 'border-perigo bg-white text-perigo-texto hover:bg-perigo-suave',
  primario: 'border-primaria bg-primaria text-white hover:bg-[#1565c0]',
  sucesso: 'border-sucesso bg-sucesso text-white hover:bg-[#256b29]',
  acao: 'border-neutro bg-neutro text-white hover:bg-[#2b343f]',
  contorno: 'border-neutro bg-white text-neutro hover:bg-cinza-suave',
  link: 'border-transparent bg-transparent text-primaria-texto hover:bg-primaria-suave px-2',
}
export const classeBotao = (variante: Variante = 'contorno') =>
  `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border-2 px-4 text-xs font-bold uppercase tracking-[.04em] no-underline transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${VARIANTES[variante]}`

export function Botao({
  variante = 'contorno',
  className = '',
  ocupado,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; ocupado?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || ocupado} className={`${classeBotao(variante)} ${className}`}>
      {ocupado ? 'Aguarde…' : props.children}
    </button>
  )
}

/** Grupo de filtros: botões escuros, o ativo preenchido. */
export function Filtros<T extends string>({ opcoes, valor, aoMudar, rotuloGrupo }: { opcoes: { valor: T; rotulo: string }[]; valor: T; aoMudar: (v: T) => void; rotuloGrupo: string }) {
  return (
    <div role="group" aria-label={rotuloGrupo} className="flex flex-wrap gap-2">
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => aoMudar(o.valor)}
          className={`min-h-11 rounded-md border-2 border-neutro px-3.5 text-xs font-bold uppercase tracking-[.04em] ${valor === o.valor ? 'bg-neutro text-white' : 'bg-white text-neutro hover:bg-cinza-suave'}`}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

export function Campo({ rotulo: r, children, dica, erro }: { rotulo: ReactNode; children: ReactNode; dica?: ReactNode; erro?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-texto-2">
      {r}
      {children}
      {dica && <span className="text-xs font-normal text-apagado">{dica}</span>}
      {erro && <span className="text-xs font-medium text-perigo-texto">{erro}</span>}
    </label>
  )
}

export const classeInput =
  'block h-11 w-full min-w-0 rounded-md border border-borda-campo bg-white px-3 text-base text-texto focus:border-primaria focus:outline-none focus:ring-2 focus:ring-primaria/25'

export function Entrada(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${classeInput} ${props.className ?? ''}`} />
}

export function Selecao(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${classeInput} px-2.5 ${props.className ?? ''}`} />
}

export function AreaTexto(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${classeInput} h-auto resize-y py-2.5 ${props.className ?? ''}`} />
}

export function Caixa({ children, rotulo: r }: { children: ReactNode; rotulo?: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-md bg-cinza-suave p-3">
      {r && <RotuloCampo>{r}</RotuloCampo>}
      {children}
    </div>
  )
}

export function Progresso({ pct, rotulo: r = 'Progresso' }: { pct: number; rotulo?: string }) {
  return (
    <div className="flex items-center gap-2">
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={r} className="h-3.5 flex-1 overflow-hidden rounded-[3px] bg-trilho">
        <div className="listras h-full" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-9 text-right text-xs font-bold">{pct}%</span>
    </div>
  )
}

export function Modal({ titulo, aberto, aoFechar, children, rodape }: { titulo: string; aberto: boolean; aoFechar: () => void; children: ReactNode; rodape?: ReactNode }) {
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
    <div className="fixed inset-0 z-40 flex items-stretch justify-center bg-[rgba(31,41,51,.45)] sm:items-center sm:p-4" onClick={aoFechar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="flex w-full flex-col bg-white shadow-xl sm:max-h-[88vh] sm:max-w-[480px] sm:rounded-lg"
        style={{ maxHeight: '100dvh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2 sm:pt-4">
          <h2 className="m-0 text-lg font-medium">{titulo}</h2>
          <button className="min-h-11 min-w-11 rounded-md text-2xl leading-none text-apagado hover:bg-cinza-suave" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </header>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {rodape && <div className="flex flex-wrap justify-end gap-2 border-t border-linha px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [&>*]:flex-1 sm:[&>*]:flex-none">{rodape}</div>}
      </div>
    </div>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="m-0 rounded-lg bg-white px-4 py-8 text-center text-sm text-apagado">{children}</p>
}

/**
 * Tabela no desktop; no celular cada linha vira um bloco com o rótulo da coluna
 * ao lado do valor, sem rolagem lateral.
 */
export function Tabela({ cabecalho, children, alinharDireita = [] }: { cabecalho: string[]; children: ReactNode; alinharDireita?: number[] }) {
  const linhas = Children.toArray(children).map((linha) =>
    isValidElement<{ children?: ReactNode }>(linha)
      ? cloneElement(
          linha,
          {},
          Children.toArray(linha.props.children).map((cel, i) =>
            isValidElement<{ rotulo?: string; direita?: boolean }>(cel) ? cloneElement(cel, { rotulo: cabecalho[i], direita: alinharDireita.includes(i) }) : cel,
          ),
        )
      : linha,
  )
  return (
    <table className="block w-full border-collapse text-left text-sm sm:table">
      <thead className="hidden sm:table-header-group">
        <tr className="text-[11px] uppercase tracking-[.05em] text-apagado">
          {cabecalho.map((c, i) => (
            <th key={i} className={`border-b-2 border-linha px-2 py-2 font-bold whitespace-nowrap ${alinharDireita.includes(i) ? 'text-right' : ''}`}>
              {c || <span className="sr-only">Ações</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block space-y-2 sm:table-row-group sm:space-y-0 [&>tr]:block [&>tr]:rounded-md [&>tr]:border [&>tr]:border-linha [&>tr]:p-2 sm:[&>tr]:table-row sm:[&>tr]:rounded-none sm:[&>tr]:border-0 sm:[&>tr]:p-0">
        {linhas}
      </tbody>
    </table>
  )
}

export function Td({ children, className = '', rotulo: r, direita }: { children?: ReactNode; className?: string; rotulo?: string; direita?: boolean }) {
  return (
    <td
      data-rotulo={r || undefined}
      className={`flex min-w-0 items-center justify-between gap-3 px-1 py-1 text-right break-words sm:table-cell sm:h-11 sm:border-b sm:border-linha sm:px-2 sm:py-1.5 sm:align-middle ${direita ? 'sm:text-right' : 'sm:text-left'} ${r ? 'before:shrink-0 before:text-xs before:font-bold before:text-apagado before:content-[attr(data-rotulo)] sm:before:content-none' : 'justify-end'} ${className}`}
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

/** Igual ao useAcao, mas guarda o erro para mostrar dentro do diálogo. */
export function useAcaoLocal() {
  const { ok } = useAviso()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<unknown>(null)
  const executar = useCallback(
    async (fn: () => Promise<unknown>, sucesso?: string) => {
      setOcupado(true)
      setErro(null)
      try {
        await fn()
        if (sucesso) ok(sucesso)
        return true
      } catch (e) {
        setErro(e)
        return false
      } finally {
        setOcupado(false)
      }
    },
    [ok],
  )
  return { executar, ocupado, erro, setErro }
}
