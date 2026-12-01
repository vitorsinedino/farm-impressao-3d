import { useMemo, useState } from 'react'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import {
  AlertaErro,
  Bolinha,
  Botao,
  Caixa,
  Campo,
  Entrada,
  Etiqueta,
  Filtros,
  Selecao,
  Vazio,
  codigo,
  dataCurta,
  reais,
  useAcao,
  useAcaoLocal,
  useDados,
} from '../ui'

const LIMITE_BAIXO = 250
const VAZIO = {
  material: 'PLA',
  marca: '',
  cor: '',
  pesoRestanteG: 1000,
  custoKgCentavos: 10965,
  diasMaxAberto: 60,
  horasValidadeSecagem: 48,
  tempBicoMin: 230,
  durezaShore: 95,
  fatorVelocidade: 1.6,
}

const horasDesde = (iso: string) => (Date.now() - new Date(iso).getTime()) / 3_600_000

/** Estado de uso do carretel, o mesmo critério de validarUso(). */
function estadoCarretel(f: any): { texto: string; tom: 'ok' | 'atencao' | 'perigo' | 'neutro'; regra: string; regraRotulo: string } {
  let regra = ''
  let regraRotulo = ''
  let umido = false
  if (f.material === 'PLA') {
    regraRotulo = 'Abertura'
    if (!f.abertoEm) regra = `Lacrado · até ${f.diasMaxAberto} dias aberto`
    else {
      const ref = [f.abertoEm, f.ultimaSecagem].filter(Boolean).sort().reverse()[0]
      const dias = Math.floor(horasDesde(ref) / 24)
      umido = dias > f.diasMaxAberto
      regra = `Aberto há ${dias} dias (máx. ${f.diasMaxAberto})`
    }
  } else {
    regraRotulo = 'Secagem'
    const validade = f.material === 'PETG' ? f.horasValidadeSecagem : 48
    if (!f.ultimaSecagem) {
      umido = true
      regra = `Sem secagem (validade ${validade} h)`
    } else {
      const h = Math.floor(horasDesde(f.ultimaSecagem))
      umido = h > validade
      regra = `Seca há ${h} h (validade ${validade} h)`
    }
  }
  if (f.pesoRestanteG < LIMITE_BAIXO) return { texto: 'Estoque baixo', tom: 'perigo', regra, regraRotulo }
  if (umido) return { texto: f.material === 'PLA' ? 'Úmido' : 'Precisa secar', tom: 'atencao', regra, regraRotulo }
  if (f.material === 'PLA' && !f.abertoEm) return { texto: 'Lacrado', tom: 'neutro', regra, regraRotulo }
  return { texto: 'OK', tom: 'ok', regra, regraRotulo }
}

export default function Filamentos() {
  const { dados, recarregar } = useDados<any[]>(() => get('/filamentos'))
  const { ehAdmin } = useSessao()
  const { executar, ocupado } = useAcao()
  const [material, setMaterial] = useState('TODOS')
  const [cor, setCor] = useState('TODAS')
  const [form, setForm] = useState<any | null>(null)

  const todos = useMemo(() => [...(dados ?? [])].sort((a, b) => a.numero - b.numero), [dados])
  const cores = useMemo(() => [...new Set(todos.filter((f) => material === 'TODOS' || f.material === material).map((f) => f.cor))].sort(), [todos, material])
  const lista = todos.filter((f) => (material === 'TODOS' || f.material === material) && (cor === 'TODAS' || f.cor === cor))
  const estoque = ['PLA', 'PETG', 'TPU']
    .map((m) => {
      const l = todos.filter((f) => f.material === m)
      return { m, l, total: l.reduce((s, f) => s + f.pesoRestanteG, 0) }
    })
    .filter((e) => e.l.length)

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[26px] font-medium">Filamentos</h1>
          <span className="text-sm text-apagado">
            Carretéis por tipo, peso restante em gramas inteiras e validade de uso. Administrador cria e remove; Operador consulta e registra secagem.
          </span>
        </div>
        {ehAdmin && (
          <Botao variante="acao" onClick={() => setForm(VAZIO)}>
            Novo carretel
          </Botao>
        )}
      </header>

      <section aria-label="Estoque por material" className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-3">
        {estoque.map((e) => {
          const baixo = e.l.filter((f) => f.pesoRestanteG < LIMITE_BAIXO).length
          const precisam = e.l.filter((f) => estadoCarretel(f).tom === 'atencao').length
          return (
            <div key={e.m} className="flex flex-col gap-1.5 rounded-lg bg-white px-3.5 py-3 shadow-cartao" style={{ borderBottom: `3px solid ${baixo ? '#d32f2f' : '#1976d2'}` }}>
              <span className="text-xs font-bold text-texto-2">{e.m}</span>
              <span className="text-2xl leading-tight">{(e.total / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg</span>
              <span className="text-xs text-apagado">
                {e.l.length} carretéis · {e.m === 'PLA' ? `${e.l.filter((f) => !f.abertoEm).length} lacrados` : `${precisam} sem secagem válida`}
                {baixo ? ` · ${baixo} com estoque baixo` : ''}
              </span>
            </div>
          )
        })}
      </section>

      <div className="flex flex-wrap items-end gap-3">
        <Filtros
          rotuloGrupo="Filtrar por tipo"
          valor={material}
          aoMudar={(v) => {
            setMaterial(v)
            setCor('TODAS')
          }}
          opcoes={['TODOS', ...estoque.map((e) => e.m)].map((m) => ({ valor: m, rotulo: `${m === 'TODOS' ? 'Todos' : m} (${m === 'TODOS' ? todos.length : todos.filter((f) => f.material === m).length})` }))}
        />
        <label className="flex min-w-[200px] flex-col gap-1 text-xs font-medium text-texto-2">
          Cor
          <Selecao value={cor} onChange={(e) => setCor(e.target.value)}>
            <option value="TODAS">Todas as cores</option>
            {cores.map((c) => (
              <option key={c} value={c}>
                {c} ({todos.filter((f) => f.cor === c && (material === 'TODOS' || f.material === material)).length})
              </option>
            ))}
          </Selecao>
        </label>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <section aria-label="Carretéis" className="grid min-w-0 flex-[2_1_520px] grid-cols-[repeat(auto-fill,minmax(min(230px,100%),1fr))] gap-3">
          {!dados && <p className="text-apagado">Carregando…</p>}
          {dados && lista.length === 0 && <Vazio>Nenhum carretel neste filtro.</Vazio>}
          {lista.map((f) => {
            const e = estadoCarretel(f)
            const pct = Math.min(100, Math.round(f.pesoRestanteG / 10))
            return (
              <article key={f.id} className="flex flex-col gap-2.5 rounded-lg bg-white p-3.5 shadow-cartao">
                <div className="flex items-center justify-between gap-2">
                  <Etiqueta tom="info">{f.material}</Etiqueta>
                  <Etiqueta tom={e.tom}>{e.texto}</Etiqueta>
                </div>
                <div className="flex items-center gap-2.5">
                  <Bolinha cor={f.cor} tamanho={28} />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-base font-medium">{f.cor}</span>
                    <span className="truncate text-xs text-apagado">
                      {codigo('F', f.numero)} · {f.marca}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-xs text-texto-2">
                    <span>Peso restante</span>
                    <span className="font-bold" style={{ color: f.pesoRestanteG < LIMITE_BAIXO ? '#c62828' : undefined }}>
                      {f.pesoRestanteG} g
                    </span>
                  </div>
                  <div role="progressbar" aria-valuemin={0} aria-valuemax={1000} aria-valuenow={f.pesoRestanteG} aria-label="Peso restante" className="h-2 overflow-hidden rounded-[3px] bg-trilho">
                    <div className="h-full" style={{ width: `${pct}%`, background: f.pesoRestanteG < LIMITE_BAIXO ? '#d32f2f' : '#1976d2' }} />
                  </div>
                </div>
                <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                  <dt className="text-apagado">{e.regraRotulo}</dt>
                  <dd className="m-0 text-right">{e.regra}</dd>
                  <dt className="text-apagado">Custo</dt>
                  <dd className="m-0 text-right">{reais(f.custoKgCentavos)} / kg</dd>
                </dl>
                <div className="mt-auto flex gap-2 [&>*]:flex-1">
                  <Botao
                    variante="neutro"
                    className="px-2"
                    ocupado={ocupado === f.id}
                    onClick={() => executar(f.id, () => post(`/filamentos/${f.id}/secagem`), `Secagem de ${codigo('F', f.numero)} registrada`).then((ok) => { if (ok) recarregar() })}
                  >
                    Registrar secagem
                  </Botao>
                  {ehAdmin && (
                    <Botao variante="contorno" className="px-2" onClick={() => setForm(f)} aria-label={`Editar ${codigo('F', f.numero)}`}>
                      Editar
                    </Botao>
                  )}
                </div>
              </article>
            )
          })}
        </section>

        {form && ehAdmin && (
          <FormFilamento
            inicial={form}
            aoFechar={() => setForm(null)}
            aoSalvar={() => {
              setForm(null)
              recarregar()
            }}
          />
        )}
      </div>
    </div>
  )
}

function FormFilamento({ inicial, aoFechar, aoSalvar }: { inicial: any; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<any>({ ...VAZIO, ...inicial })
  const { executar, ocupado, erro } = useAcaoLocal()
  const novo = !inicial.id
  const set = (c: string, v: unknown) => setF((x: any) => ({ ...x, [c]: v }))
  const num = (c: string) => (e: React.ChangeEvent<HTMLInputElement>) => set(c, Number(e.target.value))

  const salvar = () => {
    const especifico =
      f.material === 'PLA'
        ? { diasMaxAberto: f.diasMaxAberto }
        : f.material === 'PETG'
          ? { horasValidadeSecagem: f.horasValidadeSecagem, tempBicoMin: f.tempBicoMin }
          : { durezaShore: f.durezaShore, fatorVelocidade: f.fatorVelocidade }
    const corpo = { marca: f.marca, cor: f.cor, pesoRestanteG: f.pesoRestanteG, custoKgCentavos: f.custoKgCentavos, ...especifico }
    return executar(() => (novo ? post('/filamentos', { material: f.material, ...corpo }) : put(`/filamentos/${inicial.id}`, corpo)), 'Carretel salvo').then((ok) => {
      if (ok) aoSalvar()
    })
  }

  return (
    <section aria-label="Carretel" className="order-first flex min-w-0 flex-[1_1_320px] flex-col min-[1100px]:sticky min-[1100px]:top-4 min-[1100px]:order-last gap-3 rounded-lg bg-white p-4 shadow-cartao">
      <h2 className="m-0 text-base font-medium">{novo ? 'Novo carretel' : `Editar ${codigo('F', inicial.numero)}`}</h2>
      <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <AlertaErro erro={erro} />
        {novo && (
          <Campo rotulo="Tipo">
            <Selecao value={f.material} onChange={(e) => set('material', e.target.value)}>
              <option>PLA</option>
              <option>PETG</option>
              <option>TPU</option>
            </Selecao>
          </Campo>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Marca">
            <Entrada placeholder="Marca do filamento" value={f.marca} onChange={(e) => set('marca', e.target.value)} />
          </Campo>
          <Campo rotulo="Cor">
            <Entrada placeholder="Preto" value={f.cor} onChange={(e) => set('cor', e.target.value)} />
          </Campo>
          <Campo rotulo="Peso (g)" dica={novo ? undefined : 'Ajuste por pesagem (risco 5)'}>
            <Entrada type="number" value={f.pesoRestanteG} onChange={num('pesoRestanteG')} />
          </Campo>
          <Campo rotulo="Custo por kg (centavos)" dica={reais(f.custoKgCentavos || 0)}>
            <Entrada type="number" value={f.custoKgCentavos} onChange={num('custoKgCentavos')} />
          </Campo>
        </div>
        {f.material === 'PLA' && (
          <Caixa rotulo="FilamentoPLA">
            <Campo rotulo="Dias máximos aberto">
              <Entrada type="number" value={f.diasMaxAberto} onChange={num('diasMaxAberto')} />
            </Campo>
          </Caixa>
        )}
        {f.material === 'PETG' && (
          <Caixa rotulo="FilamentoPETG">
            <div className="grid grid-cols-2 gap-2">
              <Campo rotulo="Validade da secagem (h)">
                <Entrada type="number" value={f.horasValidadeSecagem} onChange={num('horasValidadeSecagem')} />
              </Campo>
              <Campo rotulo="Bico mínimo (°C)">
                <Entrada type="number" value={f.tempBicoMin} onChange={num('tempBicoMin')} />
              </Campo>
            </div>
          </Caixa>
        )}
        {f.material === 'TPU' && (
          <Caixa rotulo="FilamentoTPU">
            <div className="grid grid-cols-2 gap-2">
              <Campo rotulo="Dureza Shore">
                <Entrada type="number" value={f.durezaShore} onChange={num('durezaShore')} />
              </Campo>
              <Campo rotulo="Fator de velocidade">
                <Entrada type="number" step="0.1" value={f.fatorVelocidade} onChange={num('fatorVelocidade')} />
              </Campo>
            </div>
          </Caixa>
        )}
        {!novo && f.abertoEm && <span className="text-xs text-apagado">Aberto em {dataCurta(f.abertoEm)}.</span>}
        <div className="flex flex-wrap gap-2 [&>*]:flex-[1_1_120px]">
          <Botao variante="primario" ocupado={ocupado} onClick={salvar}>
            Salvar carretel
          </Botao>
          <Botao onClick={aoFechar}>Cancelar</Botao>
        </div>
        {!novo && (
          <Botao
            variante="perigo"
            onClick={() => confirm(`Remover ${codigo('F', inicial.numero)}?`) && executar(() => del(`/filamentos/${inicial.id}`), 'Carretel removido').then((ok) => ok && aoSalvar())}
          >
            Remover
          </Botao>
        )}
      </form>
    </section>
  )
}
