import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import {
  AlertaErro,
  Botao,
  Campo,
  Cartao,
  Entrada,
  Filtros,
  Modal,
  Selecao,
  Status,
  Tabela,
  Td,
  Vazio,
  dataCurta,
  paraInputData,
  prazoRelativo,
  reais,
  rotulo,
  useAcao,
  useAcaoLocal,
  useDados,
} from '../ui'

const ETAPAS = ['ABERTO', 'EM_PRODUCAO', 'PRONTO', 'ENTREGUE']

export default function Pedidos() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { dados, recarregar } = useDados<any[]>(() => get('/pedidos'))
  const [filtro, setFiltro] = useState<'ATIVOS' | 'TODOS'>('ATIVOS')
  const [novo, setNovo] = useState(false)

  const lista = (dados ?? []).filter((p) => filtro === 'TODOS' || !['ENTREGUE', 'CANCELADO'].includes(p.status))
  useEffect(() => {
    if (!id && lista.length && window.matchMedia('(min-width: 900px)').matches) navegar(`/pedidos/${lista[0].id}`, { replace: true })
  }, [id, lista, navegar])

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[26px] font-medium">Pedidos</h1>
          <span className="text-sm text-apagado">Selecione um pedido para ver itens, progresso e ações.</span>
        </div>
        <Botao variante="acao" onClick={() => setNovo(true)}>
          Novo pedido
        </Botao>
      </header>

      <div className="flex flex-wrap items-start gap-4">
        <section aria-label="Lista de pedidos" className="flex min-w-0 flex-[1_1_340px] flex-col gap-3">
          <Filtros
            rotuloGrupo="Filtrar pedidos"
            valor={filtro}
            aoMudar={setFiltro}
            opcoes={[
              { valor: 'ATIVOS', rotulo: 'Em andamento' },
              { valor: 'TODOS', rotulo: 'Todos' },
            ]}
          />
          <div className="flex flex-col gap-1 rounded-lg bg-white p-2 shadow-cartao">
            {!dados && <p className="p-3 text-apagado">Carregando…</p>}
            {dados && lista.length === 0 && <p className="p-3 text-sm text-apagado">Nenhum pedido.</p>}
            {lista.map((p) => {
              const on = p.id === id
              const qtd = p.itens.reduce((s: number, i: any) => s + i.quantidade, 0)
              const feitas = p.itens.reduce((s: number, i: any) => s + i.concluidas, 0)
              return (
                <Link
                  key={p.id}
                  to={`/pedidos/${p.id}`}
                  aria-current={on ? 'page' : undefined}
                  className={`flex flex-col gap-2 rounded-md border-2 p-3 text-texto no-underline hover:text-texto ${on ? 'border-primaria bg-[#f0f7fe]' : 'border-transparent hover:bg-cinza-suave'}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0 text-base font-medium">
                      #{p.numero} · {p.clienteNome}
                    </span>
                    <Status valor={p.status} />
                  </span>
                  <span className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px] text-texto-2">
                    <span>Prazo {dataCurta(p.prazo)}</span>
                    <span>
                      {feitas} de {qtd} peças
                    </span>
                    <span className="font-medium">{reais(p.totalCentavos)}</span>
                  </span>
                  <span className="block h-1.5 overflow-hidden rounded-[3px] bg-trilho">
                    <span className="block h-full bg-primaria" style={{ width: `${p.progressoPct}%` }} />
                  </span>
                  {p.precisaRevisao && <span className="text-xs font-bold text-perigo-texto">Sinalizado para revisão</span>}
                </Link>
              )
            })}
          </div>
        </section>

        <section aria-label="Detalhe do pedido" className="flex min-w-0 flex-[2_1_480px] flex-col gap-4">
          {id ? <Detalhe id={id} aoMudar={recarregar} /> : <Vazio>Selecione um pedido na lista.</Vazio>}
        </section>
      </div>

      {novo && (
        <NovoPedido
          aoFechar={() => setNovo(false)}
          aoCriar={(p) => {
            setNovo(false)
            recarregar()
            navegar(`/pedidos/${p.id}`)
          }}
        />
      )}
    </div>
  )
}

function Detalhe({ id, aoMudar }: { id: string; aoMudar: () => void }) {
  const { dados: p, recarregar } = useDados<any>(() => get(`/pedidos/${id}`), [id])
  const { dados: pecas } = useDados<any[]>(() => get('/pecas'))
  const { executar, ocupado } = useAcao()
  const { ehAdmin, usuario } = useSessao()
  const navegar = useNavigate()
  const [dialogo, setDialogo] = useState<'desconto' | 'cancelar' | 'item' | null>(null)

  if (!p) return <p className="text-apagado">Carregando…</p>
  const atualizar = () => {
    recarregar()
    aoMudar()
  }
  const rodar = async (chave: string, fn: () => Promise<unknown>, msg: string) => {
    if (await executar(chave, fn, msg)) atualizar()
  }
  const aberto = p.status === 'ABERTO'
  const ativo = ['ABERTO', 'EM_PRODUCAO'].includes(p.status)
  const idxEtapa = ETAPAS.indexOf(p.status)
  const descontoValor = p.subtotalCentavos - p.totalCentavos
  const contagem = (s: string) => p.trabalhos.filter((t: any) => t.status === s).length
  const prazo = prazoRelativo(p.prazo)

  const acoes = [
    {
      rotulo: 'Gerar trabalhos',
      variante: 'neutro' as const,
      nota: 'Cria um trabalho por unidade pendente (F08).',
      ok: ativo,
      fazer: () => rodar('gerar', () => post(`/pedidos/${id}/gerar-trabalhos`), 'Trabalhos gerados; veja a fila'),
    },
    {
      rotulo: 'Aplicar desconto',
      variante: 'contorno' as const,
      nota: ehAdmin ? `Seu limite é ${usuario.limiteDescontoPct}%. Só com o pedido aberto (RN15).` : 'Só Administrador (RN15).',
      ok: aberto && ehAdmin,
      fazer: () => setDialogo('desconto'),
    },
    {
      rotulo: 'Marcar entregue',
      variante: 'avanca' as const,
      nota: 'Disponível quando o pedido está PRONTO (F17).',
      ok: p.status === 'PRONTO',
      fazer: () => rodar('entregar', () => post(`/pedidos/${id}/entregar`), `Pedido #${p.numero} entregue`),
    },
    {
      rotulo: 'Cancelar pedido',
      variante: 'perigo' as const,
      nota: 'Cancela em cascata os trabalhos (RN12).',
      ok: ativo,
      fazer: () => setDialogo('cancelar'),
    },
  ]

  return (
    <>
      <div className="flex flex-col gap-4 rounded-lg bg-white p-4 shadow-cartao">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="m-0 text-[22px] font-medium">Pedido #{p.numero}</h2>
            <span className="text-sm text-texto-2">
              {p.clienteNome} · {p.clienteContato}
            </span>
            <span className="text-sm text-texto-2">
              Prazo {dataCurta(p.prazo)} <span className={prazo.urgente ? 'text-perigo-texto' : 'text-apagado'}>({prazo.texto})</span>
            </span>
          </div>
          <Status valor={p.status} />
        </div>

        {p.precisaRevisao && (
          <div role="alert" className="rounded-md border border-perigo bg-perigo-suave px-3 py-2.5 text-sm text-[#8e1b1b]">
            Sinalizado para revisão: {p.observacaoRevisao} (RN10). Gere um novo trabalho para a unidade ou ajuste o pedido.
          </div>
        )}

        {p.status === 'CANCELADO' ? (
          <p className="m-0 rounded-md bg-perigo-suave px-3 py-2 text-sm font-bold text-perigo-texto">Pedido cancelado</p>
        ) : (
          <ol aria-label="Etapas do pedido" className="m-0 flex list-none flex-wrap gap-2 p-0">
            {ETAPAS.map((e, i) => {
              const feito = i < idxEtapa
              const atual = i === idxEtapa
              return (
                <li
                  key={e}
                  aria-current={atual ? 'step' : undefined}
                  className="flex-[1_1_110px] rounded-md border-2 px-2.5 py-2 text-center text-xs font-bold uppercase tracking-[.03em]"
                  style={{
                    borderColor: atual ? '#1976d2' : feito ? '#2e7d32' : '#dfe3e8',
                    background: atual ? '#1976d2' : feito ? '#e6f4e7' : '#ffffff',
                    color: atual ? '#ffffff' : feito ? '#256b29' : '#5f6b7a',
                  }}
                >
                  {rotulo(e)}
                </li>
              )
            })}
          </ol>
        )}

        <Tabela cabecalho={['Peça', 'Qtd.', 'Concluídas', 'Pendentes', 'Unitário', 'Subtotal', '']} alinharDireita={[1, 2, 3, 4, 5]}>
          {p.itens.map((i: any) => (
            <tr key={i.id}>
              <Td>{i.nomePeca}</Td>
              <Td>{i.quantidade}</Td>
              <Td>{i.concluidas}</Td>
              <Td>{i.quantidade - i.concluidas}</Td>
              <Td>{reais(i.precoUnitarioCentavos)}</Td>
              <Td>{reais(i.precoUnitarioCentavos * i.quantidade)}</Td>
              <Td>
                {aberto && (
                  <Botao variante="link" onClick={() => rodar(`rm-${i.id}`, () => del(`/pedidos/${id}/itens/${i.id}`), 'Item removido')}>
                    Remover
                  </Botao>
                )}
              </Td>
            </tr>
          ))}
        </Tabela>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-[1_1_220px] flex-col gap-1.5">
            <Botao variante="neutro" className="self-start" disabled={!aberto} onClick={() => setDialogo('item')}>
              Adicionar item
            </Botao>
            <span className="text-xs text-apagado">{aberto ? 'Pedido aberto aceita novos itens.' : 'Pedido em produção não aceita novos itens (RN15).'}</span>
          </div>
          <dl className="m-0 grid flex-[0_1_260px] grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
            <dt className="text-apagado">Subtotal</dt>
            <dd className="m-0 text-right">{reais(p.subtotalCentavos)}</dd>
            <dt className="text-apagado">Desconto ({p.descontoPct}%)</dt>
            <dd className="m-0 text-right">{reais(descontoValor)}</dd>
            <dt className="font-bold">Total</dt>
            <dd className="m-0 text-right text-lg font-bold">{reais(p.totalCentavos)}</dd>
          </dl>
        </div>
      </div>

      <Cartao
        titulo="Trabalhos de impressão"
        acoes={
          <Link to="/fila" className="text-[13px]">
            Ver na fila
          </Link>
        }
      >
        <p className="m-0 text-sm text-texto-2">
          {p.trabalhos.length === 0
            ? 'Nenhum trabalho gerado ainda.'
            : `${p.trabalhos.length} gerados: ${contagem('NA_FILA')} na fila, ${contagem('IMPRIMINDO')} imprimindo, ${contagem('POS_PROCESSAMENTO')} em pós-processamento, ${contagem('FALHOU')} falhou, ${contagem('CONCLUIDO')} concluídos, ${contagem('CANCELADO')} cancelados.`}
        </p>
        {ativo && (
          <div className="flex flex-wrap items-end gap-2">
            <Campo rotulo="Alterar prazo">
              <Entrada
                type="date"
                defaultValue={paraInputData(p.prazo)}
                onBlur={(e) => e.target.value && e.target.value !== paraInputData(p.prazo) && rodar('prazo', () => put(`/pedidos/${id}`, { prazo: e.target.value }), 'Prazo alterado')}
              />
            </Campo>
          </div>
        )}
      </Cartao>

      <Cartao titulo="Ações">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-3">
          {acoes.map((a) => (
            <div key={a.rotulo} className="flex flex-col gap-1.5">
              <Botao variante={a.variante} disabled={!a.ok} ocupado={ocupado === a.rotulo} onClick={a.fazer}>
                {a.rotulo}
              </Botao>
              <span className="text-xs text-apagado">{a.nota}</span>
            </div>
          ))}
        </div>
        {aberto && p.trabalhos.length === 0 && (
          <Botao
            variante="link"
            className="self-start"
            onClick={() => confirm('Remover o pedido?') && executar('remover', () => del(`/pedidos/${id}`), 'Pedido removido').then((ok) => ok && (aoMudar(), navegar('/pedidos')))}
          >
            Remover pedido
          </Botao>
        )}
      </Cartao>

      {dialogo === 'desconto' && <ModalDesconto pedido={p} limite={usuario.limiteDescontoPct ?? 0} aoFechar={() => setDialogo(null)} aoAplicar={() => (setDialogo(null), atualizar())} />}
      {dialogo === 'cancelar' && <ModalCancelar pedido={p} ehAdmin={ehAdmin} aoFechar={() => setDialogo(null)} aoCancelar={() => (setDialogo(null), atualizar())} />}
      {dialogo === 'item' && <ModalItem pedido={p} pecas={pecas ?? []} aoFechar={() => setDialogo(null)} aoAdicionar={() => (setDialogo(null), atualizar())} />}
    </>
  )
}

function ModalDesconto({ pedido, limite, aoFechar, aoAplicar }: { pedido: any; limite: number; aoFechar: () => void; aoAplicar: () => void }) {
  const { executar, ocupado, erro } = useAcaoLocal()
  const [pct, setPct] = useState(String(pedido.descontoPct || ''))
  const n = Number(pct) || 0
  return (
    <Modal
      titulo={`Aplicar desconto · Pedido #${pedido.numero}`}
      aberto
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={() => executar(() => post(`/pedidos/${pedido.id}/desconto`, { pct: n }), 'Desconto aplicado').then((ok) => ok && aoAplicar())}>
            Aplicar desconto
          </Botao>
        </>
      }
    >
      <AlertaErro erro={erro} />
      <Campo rotulo={`Desconto (%), até ${limite}`}>
        <Entrada type="number" min={0} max={100} value={pct} aria-invalid={n > limite} onChange={(e) => setPct(e.target.value)} />
      </Campo>
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
        <dt className="text-apagado">Subtotal</dt>
        <dd className="m-0 text-right">{reais(pedido.subtotalCentavos)}</dd>
        <dt className="text-apagado">Total com {n}%</dt>
        <dd className="m-0 text-right font-bold">{reais(pedido.subtotalCentavos - Math.round((pedido.subtotalCentavos * n) / 100))}</dd>
      </dl>
    </Modal>
  )
}

function ModalCancelar({ pedido, ehAdmin, aoFechar, aoCancelar }: { pedido: any; ehAdmin: boolean; aoFechar: () => void; aoCancelar: () => void }) {
  const { executar, ocupado, erro } = useAcaoLocal()
  const c = (s: string) => pedido.trabalhos.filter((t: any) => t.status === s).length
  return (
    <Modal
      titulo={`Cancelar pedido #${pedido.numero}?`}
      aberto
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao onClick={aoFechar}>Manter pedido</Botao>
          <Botao variante="perigo" ocupado={ocupado} onClick={() => executar(() => post(`/pedidos/${pedido.id}/cancelar`), `Pedido #${pedido.numero} cancelado em cascata`).then((ok) => ok && aoCancelar())}>
            Cancelar pedido
          </Botao>
        </>
      }
    >
      <AlertaErro erro={erro} />
      <p className="m-0 text-sm text-texto-2">
        {pedido.clienteNome} · {pedido.trabalhos.length} trabalhos gerados. Esta ação não pode ser desfeita.
      </p>
      <ul className="m-0 flex flex-col gap-1 pl-5 text-sm text-texto-2">
        <li>{c('NA_FILA') + c('FALHOU')} trabalhos na fila serão cancelados em cascata (RN12).</li>
        <li>
          {c('IMPRIMINDO')} trabalhos imprimindo serão interrompidos. {ehAdmin ? 'Você é Administrador e pode confirmar.' : 'Só Administrador pode confirmar.'}
        </li>
        <li>{c('CONCLUIDO')} trabalhos concluídos ficam no histórico.</li>
      </ul>
    </Modal>
  )
}

function ModalItem({ pedido, pecas, aoFechar, aoAdicionar }: { pedido: any; pecas: any[]; aoFechar: () => void; aoAdicionar: () => void }) {
  const { executar, ocupado, erro } = useAcaoLocal()
  const [pecaId, setPecaId] = useState('')
  const [quantidade, setQuantidade] = useState(1)
  return (
    <Modal
      titulo={`Adicionar item · Pedido #${pedido.numero}`}
      aberto
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao variante="primario" ocupado={ocupado} disabled={!pecaId} onClick={() => executar(() => post(`/pedidos/${pedido.id}/itens`, { pecaId, quantidade }), 'Item adicionado').then((ok) => ok && aoAdicionar())}>
            Adicionar
          </Botao>
        </>
      }
    >
      <AlertaErro erro={erro} />
      <Campo rotulo="Peça">
        <Selecao value={pecaId} onChange={(e) => setPecaId(e.target.value)}>
          <option value="">Escolha…</option>
          {pecas.map((pc) => (
            <option key={pc.id} value={pc.id}>
              {pc.nome} · {reais(pc.precoCentavos)}
            </option>
          ))}
        </Selecao>
      </Campo>
      <Campo rotulo="Quantidade">
        <Entrada type="number" min={1} value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))} />
      </Campo>
    </Modal>
  )
}

function NovoPedido({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (p: any) => void }) {
  const { dados: clientes } = useDados<any[]>(() => get('/clientes'))
  const { dados: pecas } = useDados<any[]>(() => get('/pecas'))
  const { executar, ocupado, erro } = useAcaoLocal()
  const [clienteId, setClienteId] = useState('')
  const [prazo, setPrazo] = useState(paraInputData(new Date(Date.now() + 5 * 86_400_000).toISOString()))
  const [itens, setItens] = useState<{ pecaId: string; quantidade: number }[]>([{ pecaId: '', quantidade: 1 }])
  const total = itens.reduce((s, i) => s + (pecas?.find((p) => p.id === i.pecaId)?.precoCentavos ?? 0) * (i.quantidade || 0), 0)
  let criado: any = null

  return (
    <Modal
      titulo="Novo pedido"
      aberto
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao
            variante="primario"
            ocupado={ocupado}
            disabled={!clienteId}
            onClick={() =>
              executar(async () => {
                criado = await post('/pedidos', { clienteId, prazo, itens: itens.filter((i) => i.pecaId) })
              }, 'Pedido criado').then((ok) => ok && aoCriar(criado))
            }
          >
            Criar pedido
          </Botao>
        </>
      }
    >
      <AlertaErro erro={erro} />
      <Campo rotulo="Cliente">
        <Selecao value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
          <option value="">Escolha…</option>
          {clientes?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Selecao>
      </Campo>
      <Campo rotulo="Prazo">
        <Entrada type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
      </Campo>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1.5 p-0 text-[13px] font-medium text-texto-2">Itens (pelo menos 1)</legend>
        {itens.map((it, idx) => (
          <div key={idx} className="flex gap-2">
            <Selecao aria-label={`Peça do item ${idx + 1}`} value={it.pecaId} onChange={(e) => setItens((l) => l.map((x, i) => (i === idx ? { ...x, pecaId: e.target.value } : x)))}>
              <option value="">Peça…</option>
              {pecas?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome} · {reais(p.precoCentavos)}
                </option>
              ))}
            </Selecao>
            <Entrada
              aria-label={`Quantidade do item ${idx + 1}`}
              type="number"
              min={1}
              className="!w-20 shrink-0"
              value={it.quantidade}
              onChange={(e) => setItens((l) => l.map((x, i) => (i === idx ? { ...x, quantidade: Number(e.target.value) } : x)))}
            />
          </div>
        ))}
        <Botao variante="neutro" className="self-start" onClick={() => setItens((l) => [...l, { pecaId: '', quantidade: 1 }])}>
          Adicionar item
        </Botao>
      </fieldset>
      <div className="flex items-baseline justify-between border-t border-linha pt-3">
        <span className="text-sm text-apagado">Total</span>
        <strong className="text-lg">{reais(total)}</strong>
      </div>
    </Modal>
  )
}

