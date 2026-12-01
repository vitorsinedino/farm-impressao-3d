import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import { estadoImpressora } from './Painel'
import {
  AlertaErro,
  AreaTexto,
  Botao,
  Caixa,
  Campo,
  Cartao,
  Entrada,
  Filtros,
  FotoImpressora,
  Selecao,
  Status,
  Tabela,
  Td,
  dataLonga,
  modeloCurto,
  rotulo,
  useAcao,
  useAcaoLocal,
  useDados,
} from '../ui'

const VAZIA = {
  tipo: 'MULTICOR',
  nome: '',
  modelo: '',
  volume: { x: 256, y: 256, z: 256 },
  tempMaxBico: 300,
  extrusoraDireta: true,
  limiteHorasManutencao: 500,
  tempoTrocaManualMin: 5,
  numeroSlots: 4,
  purgaPorTrocaG: 6,
}

export default function Impressoras() {
  const { dados, recarregar } = useDados<any[]>(() => get('/impressoras'))
  const { dados: usuarios } = useDados<any[]>(() => get('/usuarios').catch(() => []))
  const { ehAdmin } = useSessao()
  const [params, setParams] = useSearchParams()
  const selecionadaId = params.get('id')
  const [form, setForm] = useState<any | null>(null)
  const [modelo, setModelo] = useState('TODAS')

  const lista = useMemo(() => [...(dados ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })), [dados])
  const modelos = useMemo(() => {
    const m = new Map<string, any[]>()
    for (const i of lista) m.set(i.modelo || rotulo(i.tipo), [...(m.get(i.modelo || rotulo(i.tipo)) ?? []), i])
    return [...m.entries()]
  }, [lista])
  const selecionada = lista.find((i) => i.id === selecionadaId) ?? lista.find((i) => estadoImpressora(i) === 'PENDENTE')
  const visiveis = lista.filter((i) => modelo === 'TODAS' || (i.modelo || rotulo(i.tipo)) === modelo)
  const operadoresDe = (id: string) =>
    (usuarios ?? [])
      .filter((u: any) => u.tipo === 'OPERADOR' && u.impressorasAtribuidas?.includes(id))
      .map((u: any) => u.nome.split(' ')[0])
      .join(', ') || '—'

  useEffect(() => {
    if (selecionadaId) document.getElementById('painel-manutencao')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [selecionadaId])

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[26px] font-medium">Impressoras</h1>
          <span className="text-sm text-apagado">
            {lista.length} cadastradas em {modelos.length} modelos. Cadastro e manutenção são do Administrador (F01, F18).
          </span>
        </div>
        {ehAdmin && (
          <Botao variante="acao" onClick={() => setForm(VAZIA)}>
            Nova impressora
          </Botao>
        )}
      </header>

      <section aria-label="Modelos" className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4">
        {modelos.map(([nome, imps]) => {
          const i = imps[0]
          return (
            <article key={nome} className="flex items-center gap-3 rounded-lg bg-white p-3.5 shadow-cartao">
              <FotoImpressora modelo={i.modelo} altura={110} largura={84} />
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-base font-medium">{nome}</span>
                <span className="text-2xl leading-none">{imps.length}</span>
                <span className="text-xs leading-normal text-texto-2">
                  {i.tipo === 'MULTICOR' ? `ImpressoraMulticor · ${i.numeroSlots} ${i.purgaPorTrocaG === 0 ? 'cabeças' : 'slots'}` : 'ImpressoraMonocromatica'}
                  <br />
                  {i.volume.x} × {i.volume.y} × {i.volume.z} mm · bico {i.tempMaxBico} °C
                  <br />
                  {i.extrusoraDireta ? 'Extrusora direta' : 'Bowden'}
                  {i.tipo === 'MULTICOR' ? ` · purga ${i.purgaPorTrocaG} g` : ''}
                </span>
              </div>
            </article>
          )
        })}
      </section>

      <div className="flex flex-wrap items-start gap-4">
        <Cartao titulo="Cadastro" className="flex-[2_1_520px]">
          <Filtros
            rotuloGrupo="Filtrar por modelo"
            valor={modelo}
            aoMudar={setModelo}
            opcoes={[{ valor: 'TODAS', rotulo: `Todas (${lista.length})` }, ...modelos.map(([m, l]) => ({ valor: m, rotulo: `${modeloCurto(m)} (${l.length})` }))]}
          />
          <Tabela cabecalho={['Nome', 'Modelo', 'Tipo', 'Horas', 'Status', 'Operador', '']} alinharDireita={[3]}>
            {visiveis.map((i) => {
              const alta = i.horasDesdeManutencao >= i.limiteHorasManutencao * 0.9
              return (
                <tr key={i.id} className={i.id === selecionada?.id ? 'sm:bg-atencao-suave' : ''}>
                  <Td className="font-medium">{i.nome}</Td>
                  <Td>{modeloCurto(i.modelo)}</Td>
                  <Td>{i.tipo === 'MULTICOR' ? `Multicor, ${i.numeroSlots} ${i.purgaPorTrocaG === 0 ? 'cabeças' : 'slots'}` : 'Monocromática'}</Td>
                  <Td>
                    <span className={alta ? 'font-bold' : ''} style={{ color: i.precisaManutencao ? '#c62828' : alta ? '#8a5300' : undefined }}>
                      {Math.round(i.horasDesdeManutencao)} / {i.limiteHorasManutencao}
                    </span>
                  </Td>
                  <Td>
                    <Status valor={estadoImpressora(i)} />
                  </Td>
                  <Td>{ehAdmin ? operadoresDe(i.id) : '—'}</Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Botao variante="link" onClick={() => setParams({ id: i.id })}>
                        Manutenção
                      </Botao>
                      {ehAdmin && (
                        <Botao variante="link" onClick={() => setForm(i)}>
                          Editar
                        </Botao>
                      )}
                    </div>
                  </Td>
                </tr>
              )
            })}
          </Tabela>
          <p className="m-0 text-xs text-apagado">Remover impressora com trabalho ativo vinculado é recusado com EntidadeEmUsoError, HTTP 409 (RN16).</p>
        </Cartao>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          {selecionada && <PainelManutencao impressora={selecionada} ehAdmin={ehAdmin} aoRegistrar={recarregar} />}
          {form && ehAdmin && (
            <FormImpressora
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
    </div>
  )
}

function PainelManutencao({ impressora: i, ehAdmin, aoRegistrar }: { impressora: any; ehAdmin: boolean; aoRegistrar: () => void }) {
  const { dados: historico, recarregar } = useDados<any[]>(() => get(`/impressoras/${i.id}/manutencoes`), [i.id, i.horasDesdeManutencao])
  const { executar, ocupado, erro } = useAcaoLocal()
  const [tipo, setTipo] = useState('PREVENTIVA')
  const [observacao, setObservacao] = useState('')
  const estado = estadoImpressora(i)
  const cor = estado === 'PENDENTE' ? '#f59f00' : estado === 'EM_MANUTENCAO' ? '#5e35b1' : '#1976d2'

  return (
    <section id="painel-manutencao" aria-label="Manutenção" className="flex scroll-mt-4 flex-col gap-3 rounded-lg bg-white p-4 shadow-cartao" style={{ borderBottom: `3px solid ${cor}` }}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-medium">{i.nome} · manutenção</h2>
        <Status valor={estado} texto={estado === 'PENDENTE' ? 'Pendente' : undefined} />
      </div>
      <p className="m-0 text-sm text-texto-2">
        {Math.round(i.horasDesdeManutencao)} h desde a última manutenção (limite {i.limiteHorasManutencao} h).
        {i.precisaManutencao ? ' Bloqueada para novos trabalhos até o registro (RN04).' : ''}
      </p>
      {ehAdmin ? (
        <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
          <AlertaErro erro={erro} />
          <Campo rotulo="Tipo">
            <Selecao value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="PREVENTIVA">Preventiva</option>
              <option value="CORRETIVA">Corretiva</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Observação">
            <AreaTexto rows={3} placeholder="O que foi feito" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
          </Campo>
          <span className="text-xs text-apagado">Data, responsável e horas no momento ({Math.round(i.horasDesdeManutencao)}) são preenchidos pelo sistema.</span>
          <Botao
            variante="atencao"
            ocupado={ocupado}
            onClick={() =>
              executar(() => post(`/impressoras/${i.id}/manutencoes`, { tipo, observacao }), `Manutenção da ${i.nome} registrada`).then((ok) => {
                if (ok) {
                  setObservacao('')
                  aoRegistrar()
                  recarregar()
                }
              })
            }
          >
            Registrar e liberar impressora
          </Botao>
        </form>
      ) : (
        <p className="m-0 text-xs text-apagado">Registrar manutenção é do Administrador (F18).</p>
      )}
      <h3 className="mt-1 mb-0 text-xs font-bold uppercase tracking-[.05em] text-apagado">Histórico</h3>
      {historico && historico.length === 0 && <p className="m-0 text-sm text-apagado">Nenhuma manutenção registrada.</p>}
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {(historico ?? []).map((m) => (
          <li key={m.id} className="flex flex-col gap-0.5 border-b border-linha pb-2.5 last:border-0">
            <span className="text-sm font-medium">
              {dataLonga(m.data)} · {rotulo(m.tipo)} · {Math.round(m.horasNoMomento)} h
            </span>
            <span className="text-[13px] text-texto-2">
              {m.observacao ? `${m.observacao} ` : ''}
              {m.responsavel}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function FormImpressora({ inicial, aoFechar, aoSalvar }: { inicial: any; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<any>({ ...VAZIA, ...inicial, volume: { ...inicial.volume } })
  const { executar, ocupado, erro } = useAcaoLocal()
  const { executar: executarGlobal } = useAcao()
  const novo = !inicial.id
  const set = (campo: string, valor: unknown) => setF((x: any) => ({ ...x, [campo]: valor }))
  const num = (campo: string) => (e: React.ChangeEvent<HTMLInputElement>) => set(campo, Number(e.target.value))

  useEffect(() => {
    setF({ ...VAZIA, ...inicial, volume: { ...inicial.volume } })
    document.getElementById('form-impressora')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [inicial])

  const salvar = () => {
    const base = {
      nome: f.nome,
      modelo: f.modelo,
      volume: f.volume,
      tempMaxBico: f.tempMaxBico,
      extrusoraDireta: f.extrusoraDireta,
      limiteHorasManutencao: f.limiteHorasManutencao,
      ...(f.tipo === 'MULTICOR' ? { numeroSlots: f.numeroSlots, purgaPorTrocaG: f.purgaPorTrocaG } : { tempoTrocaManualMin: f.tempoTrocaManualMin }),
    }
    return executar(() => (novo ? post('/impressoras', { tipo: f.tipo, ...base }) : put(`/impressoras/${inicial.id}`, base)), 'Impressora salva').then((ok) => {
      if (ok) aoSalvar()
    })
  }

  return (
    <section id="form-impressora" aria-label="Formulário de impressora" className="flex scroll-mt-4 flex-col gap-3 rounded-lg bg-white p-4 shadow-cartao">
      <h2 className="m-0 text-base font-medium">{novo ? 'Nova impressora' : `Editar ${inicial.nome}`}</h2>
      <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <AlertaErro erro={erro} />
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Nome">
            <Entrada placeholder="KX-15" value={f.nome} onChange={(e) => set('nome', e.target.value)} />
          </Campo>
          <Campo rotulo="Modelo">
            <Entrada placeholder="Anycubic Kobra X" value={f.modelo} onChange={(e) => set('modelo', e.target.value)} />
          </Campo>
        </div>
        {novo && (
          <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
            <legend className="mb-1 p-0 text-[13px] font-medium text-texto-2">Tipo (grava o campo tipo no JSON)</legend>
            <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
              <input type="radio" name="tipo" checked={f.tipo === 'MULTICOR'} onChange={() => set('tipo', 'MULTICOR')} className="size-[18px]" />
              Multicor
            </label>
            <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
              <input type="radio" name="tipo" checked={f.tipo === 'MONOCROMATICA'} onChange={() => set('tipo', 'MONOCROMATICA')} className="size-[18px]" />
              Monocromática
            </label>
          </fieldset>
        )}
        <div className="grid grid-cols-3 gap-2">
          {(['x', 'y', 'z'] as const).map((eixo) => (
            <Campo key={eixo} rotulo={`${eixo.toUpperCase()} (mm)`}>
              <Entrada type="number" value={f.volume[eixo]} onChange={(e) => set('volume', { ...f.volume, [eixo]: Number(e.target.value) })} />
            </Campo>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Temp. máx. do bico (°C)">
            <Entrada type="number" value={f.tempMaxBico} onChange={num('tempMaxBico')} />
          </Campo>
          <Campo rotulo="Limite de horas">
            <Entrada type="number" value={f.limiteHorasManutencao} onChange={num('limiteHorasManutencao')} />
          </Campo>
        </div>
        <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
          <input type="checkbox" checked={f.extrusoraDireta} onChange={(e) => set('extrusoraDireta', e.target.checked)} className="size-[18px]" />
          Extrusora direta (exigida por TPU)
        </label>
        {f.tipo === 'MULTICOR' ? (
          <Caixa rotulo="Só para Multicor">
            <div className="grid grid-cols-2 gap-2">
              <Campo rotulo="Número de slots">
                <Entrada type="number" value={f.numeroSlots} onChange={num('numeroSlots')} />
              </Campo>
              <Campo rotulo="Purga por troca (g)">
                <Entrada type="number" value={f.purgaPorTrocaG} onChange={num('purgaPorTrocaG')} />
              </Campo>
            </div>
          </Caixa>
        ) : (
          <Caixa rotulo="Só para Monocromática">
            <Campo rotulo="Tempo de troca manual (min)">
              <Entrada type="number" value={f.tempoTrocaManualMin} onChange={num('tempoTrocaManualMin')} />
            </Campo>
          </Caixa>
        )}
        <div className="flex flex-wrap gap-2 [&>*]:flex-[1_1_120px]">
          <Botao variante="primario" ocupado={ocupado} onClick={salvar}>
            Salvar
          </Botao>
          <Botao onClick={aoFechar}>Cancelar</Botao>
        </div>
        {!novo && (
          <div className="flex flex-wrap gap-2 border-t border-linha pt-3 [&>*]:flex-[1_1_120px]">
            <Botao
              variante="contorno"
              onClick={() => executarGlobal('ativa', () => put(`/impressoras/${inicial.id}`, { ativa: inicial.status === 'DESATIVADA' }), 'Impressora atualizada').then((ok) => ok && aoSalvar())}
            >
              {inicial.status === 'DESATIVADA' ? 'Reativar' : 'Desativar'}
            </Botao>
            <Botao
              variante="perigo"
              onClick={() => confirm(`Remover ${inicial.nome}?`) && executar(() => del(`/impressoras/${inicial.id}`), 'Impressora removida').then((ok) => ok && aoSalvar())}
            >
              Remover
            </Botao>
          </div>
        )}
      </form>
    </section>
  )
}
