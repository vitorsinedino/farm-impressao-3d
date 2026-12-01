import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import {
  Botao,
  Campo,
  Cartao,
  Entrada,
  Modal,
  Pagina,
  Selecao,
  Status,
  Tabela,
  Td,
  Vazio,
  dataCurta,
  paraInputData,
  reais,
  useAcao,
  useDados,
} from '../ui'

export default function Pedidos() {
  const { id } = useParams()
  return id ? <DetalhePedido id={id} /> : <ListaPedidos />
}

function ListaPedidos() {
  const { dados, recarregar } = useDados<any[]>(() => get('/pedidos'))
  const [novo, setNovo] = useState(false)
  const [mostrarEncerrados, setMostrarEncerrados] = useState(false)
  const lista = (dados ?? []).filter((p) => mostrarEncerrados || !['ENTREGUE', 'CANCELADO'].includes(p.status))

  return (
    <Pagina
      titulo="Pedidos"
      acoes={
        <Botao variante="primario" onClick={() => setNovo(true)}>
          Novo pedido
        </Botao>
      }
    >
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={mostrarEncerrados} onChange={(e) => setMostrarEncerrados(e.target.checked)} className="h-4 w-4" />
        Mostrar entregues e cancelados
      </label>
      {!dados ? (
        <p>Carregando…</p>
      ) : lista.length === 0 ? (
        <Vazio>Nenhum pedido.</Vazio>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((p) => (
            <li key={p.id}>
              <Link to={`/pedidos/${p.id}`} className="block h-full rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold break-words">{p.clienteNome}</p>
                  <Status valor={p.status} />
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Prazo {dataCurta(p.prazo)} · {p.itens.length} {p.itens.length === 1 ? 'item' : 'itens'} · {reais(p.totalCentavos)}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-indigo-500" style={{ width: `${p.progressoPct}%` }} />
                  </div>
                  <span className="text-xs text-slate-500">{p.progressoPct}%</span>
                </div>
                {p.precisaRevisao && <p className="mt-2 rounded bg-violet-50 px-2 py-1 text-xs text-violet-700">Precisa de revisão</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {novo && (
        <NovoPedido
          aoFechar={() => setNovo(false)}
          aoCriar={() => {
            setNovo(false)
            recarregar()
          }}
        />
      )}
    </Pagina>
  )
}

function NovoPedido({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: () => void }) {
  const { dados: clientes } = useDados<any[]>(() => get('/clientes'))
  const { dados: pecas } = useDados<any[]>(() => get('/pecas'))
  const { executar, ocupado } = useAcao()
  const [clienteId, setClienteId] = useState('')
  const [prazo, setPrazo] = useState(paraInputData(new Date(Date.now() + 5 * 86_400_000).toISOString()))
  const [itens, setItens] = useState<{ pecaId: string; quantidade: number }[]>([{ pecaId: '', quantidade: 1 }])

  const criar = () =>
    executar(
      'criar',
      () => post('/pedidos', { clienteId, prazo, itens: itens.filter((i) => i.pecaId) }),
      'Pedido criado',
    ).then((ok) => ok && aoCriar())

  return (
    <Modal titulo="Novo pedido" aberto aoFechar={aoFechar}>
      <div className="space-y-4">
        <Campo rotulo="Cliente">
          <Selecao value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
            <option value="">Selecione…</option>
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
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700">Itens</p>
          {itens.map((it, idx) => (
            <div key={idx} className="flex gap-2">
              <Selecao
                aria-label="Peça"
                value={it.pecaId}
                onChange={(e) => setItens((l) => l.map((x, i) => (i === idx ? { ...x, pecaId: e.target.value } : x)))}
              >
                <option value="">Peça…</option>
                {pecas?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} ({reais(p.precoCentavos)})
                  </option>
                ))}
              </Selecao>
              <Entrada
                aria-label="Quantidade"
                type="number"
                min={1}
                className="w-20 shrink-0"
                value={it.quantidade}
                onChange={(e) => setItens((l) => l.map((x, i) => (i === idx ? { ...x, quantidade: Number(e.target.value) } : x)))}
              />
            </div>
          ))}
          <Botao variante="fantasma" onClick={() => setItens((l) => [...l, { pecaId: '', quantidade: 1 }])}>
            + Adicionar item
          </Botao>
        </div>
        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao variante="primario" onClick={criar} ocupado={ocupado === 'criar'} disabled={!clienteId}>
            Criar pedido
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

function DetalhePedido({ id }: { id: string }) {
  const { dados: p, recarregar } = useDados<any>(() => get(`/pedidos/${id}`), [id])
  const { dados: pecas } = useDados<any[]>(() => get('/pecas'))
  const { executar, ocupado } = useAcao()
  const { ehAdmin, usuario } = useSessao()
  const navegar = useNavigate()
  const [desconto, setDesconto] = useState('')
  const [novoItem, setNovoItem] = useState({ pecaId: '', quantidade: 1 })

  if (!p) return <Pagina titulo="Pedido">Carregando…</Pagina>

  const rodar = async (chave: string, fn: () => Promise<unknown>, msg: string) => {
    if (await executar(chave, fn, msg)) recarregar()
  }
  const aberto = p.status === 'ABERTO'

  return (
    <Pagina
      titulo={`Pedido · ${p.clienteNome}`}
      acoes={
        <Link to="/pedidos" className="text-sm text-indigo-600 hover:underline">
          ← Voltar
        </Link>
      }
    >
      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao titulo="Resumo" className="lg:col-span-1">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <Status valor={p.status} />
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Prazo</dt>
              <dd>{dataCurta(p.prazo)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Subtotal</dt>
              <dd>{reais(p.subtotalCentavos)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Desconto</dt>
              <dd>{p.descontoPct}%</dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-slate-100 pt-2 font-semibold">
              <dt>Total</dt>
              <dd>{reais(p.totalCentavos)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Progresso</dt>
              <dd>{p.progressoPct}%</dd>
            </div>
          </dl>
          {p.precisaRevisao && <p className="mt-3 rounded-lg bg-violet-50 p-2 text-sm text-violet-700">{p.observacaoRevisao}</p>}
        </Cartao>

        <Cartao titulo="Ações" className="lg:col-span-2">
          <div className="flex flex-wrap gap-2">
            <Botao variante="primario" ocupado={ocupado === 'gerar'} onClick={() => rodar('gerar', () => post(`/pedidos/${id}/gerar-trabalhos`).then((r) => r), 'Trabalhos gerados; veja a fila')}>
              Gerar trabalhos
            </Botao>
            <Botao variante="sucesso" ocupado={ocupado === 'entregar'} onClick={() => rodar('entregar', () => post(`/pedidos/${id}/entregar`), 'Pedido entregue')}>
              Marcar entregue
            </Botao>
            <Botao variante="perigo" ocupado={ocupado === 'cancelar'} onClick={() => confirm('Cancelar o pedido e os trabalhos dele?') && rodar('cancelar', () => post(`/pedidos/${id}/cancelar`), 'Pedido cancelado em cascata')}>
              Cancelar pedido
            </Botao>
            <Botao
              variante="fantasma"
              onClick={() =>
                confirm('Remover o pedido?') &&
                executar('remover', () => del(`/pedidos/${id}`), 'Pedido removido').then((ok) => ok && navegar('/pedidos'))
              }
            >
              Remover
            </Botao>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <Campo rotulo={ehAdmin ? `Desconto (%) · seu limite é ${usuario.limiteDescontoPct}%` : 'Desconto (%) · só Administrador'}>
              <Entrada type="number" min={0} max={100} value={desconto} onChange={(e) => setDesconto(e.target.value)} className="w-32" />
            </Campo>
            <Botao ocupado={ocupado === 'desconto'} onClick={() => rodar('desconto', () => post(`/pedidos/${id}/desconto`, { pct: Number(desconto) }), 'Desconto aplicado')}>
              Aplicar desconto
            </Botao>
          </div>
        </Cartao>
      </div>

      <Cartao titulo="Itens">
        <Tabela cabecalho={['Peça', 'Qtd', 'Concluídas', 'Preço unit.', 'Subtotal', '']}>
          {p.itens.map((i: any) => (
            <tr key={i.id}>
              <Td className="font-medium">{i.nomePeca}</Td>
              <Td>{i.quantidade}</Td>
              <Td>
                {i.concluidas}/{i.quantidade}
              </Td>
              <Td>{reais(i.precoUnitarioCentavos)}</Td>
              <Td>{reais(i.precoUnitarioCentavos * i.quantidade)}</Td>
              <Td className="text-right">
                {aberto && (
                  <Botao variante="fantasma" onClick={() => rodar(`rm-${i.id}`, () => del(`/pedidos/${id}/itens/${i.id}`), 'Item removido')}>
                    Remover
                  </Botao>
                )}
              </Td>
            </tr>
          ))}
        </Tabela>
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
          <Campo rotulo="Adicionar peça">
            <Selecao value={novoItem.pecaId} onChange={(e) => setNovoItem((x) => ({ ...x, pecaId: e.target.value }))} className="min-w-48">
              <option value="">Peça…</option>
              {pecas?.map((pc) => (
                <option key={pc.id} value={pc.id}>
                  {pc.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Qtd">
            <Entrada type="number" min={1} value={novoItem.quantidade} onChange={(e) => setNovoItem((x) => ({ ...x, quantidade: Number(e.target.value) }))} className="w-20" />
          </Campo>
          <Botao disabled={!novoItem.pecaId} ocupado={ocupado === 'item'} onClick={() => rodar('item', () => post(`/pedidos/${id}/itens`, novoItem), 'Item adicionado')}>
            Adicionar
          </Botao>
        </div>
      </Cartao>

      <Cartao titulo={`Trabalhos de impressão (${p.trabalhos.length})`}>
        {p.trabalhos.length === 0 ? (
          <Vazio>Nenhum trabalho gerado ainda.</Vazio>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {p.trabalhos.map((t: any) => (
              <li key={t.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1 text-sm">
                {p.itens.find((i: any) => i.id === t.itemId)?.nomePeca ?? 'Peça'} <Status valor={t.status} />
                {t.tentativa > 1 && <span className="text-xs text-slate-500">tent. {t.tentativa}</span>}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex items-end gap-2">
          <Campo rotulo="Alterar prazo">
            <Entrada type="date" defaultValue={paraInputData(p.prazo)} onBlur={(e) => e.target.value !== paraInputData(p.prazo) && rodar('prazo', () => put(`/pedidos/${id}`, { prazo: e.target.value }), 'Prazo alterado')} />
          </Campo>
        </div>
      </Cartao>
    </Pagina>
  )
}
