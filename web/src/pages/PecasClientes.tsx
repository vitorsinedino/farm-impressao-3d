import { useState } from 'react'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import { Botao, Campo, Cartao, Entrada, Modal, Pagina, Selecao, Tabela, Td, Tag, Vazio, minutos, reais, useAcao, useDados } from '../ui'

const PECA_VAZIA = {
  nome: '',
  dimensoes: { x: 50, y: 50, z: 50 },
  tempoBaseMin: 60,
  materialExigido: 'PLA',
  gramasPorCor: [{ cor: 'Preto', gramas: 50 }],
  trocasDeCor: 0,
  precoCentavos: 3000,
}

export default function PecasClientes() {
  const pecas = useDados<any[]>(() => get('/pecas'))
  const clientes = useDados<any[]>(() => get('/clientes'))
  const { ehAdmin } = useSessao()
  const { executar } = useAcao()
  const [peca, setPeca] = useState<any | null>(null)
  const [cliente, setCliente] = useState<any | null>(null)

  return (
    <Pagina titulo="Peças e clientes">
      <Cartao
        titulo="Catálogo de peças"
        acoes={
          ehAdmin && (
            <Botao variante="primario" onClick={() => setPeca(PECA_VAZIA)}>
              Nova peça
            </Botao>
          )
        }
      >
        {!pecas.dados ? (
          <p>Carregando…</p>
        ) : pecas.dados.length === 0 ? (
          <Vazio>Nenhuma peça.</Vazio>
        ) : (
          <Tabela cabecalho={['Peça', 'Material e cores', 'Dimensões', 'Tempo base', 'Preço', '']}>
            {pecas.dados.map((p) => (
              <tr key={p.id}>
                <Td className="font-medium">{p.nome}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    <Tag cor="indigo">{p.materialExigido}</Tag>
                    {p.gramasPorCor.map((g: any) => (
                      <Tag key={g.cor}>
                        {g.cor} {g.gramas} g
                      </Tag>
                    ))}
                    {p.trocasDeCor > 0 && <Tag cor="amber">{p.trocasDeCor} trocas</Tag>}
                  </div>
                </Td>
                <Td className="whitespace-nowrap">
                  {p.dimensoes.x}×{p.dimensoes.y}×{p.dimensoes.z} mm
                </Td>
                <Td>{minutos(p.tempoBaseMin)}</Td>
                <Td>{reais(p.precoCentavos)}</Td>
                <Td>
                  {ehAdmin && (
                    <div className="flex justify-end gap-1">
                      <Botao variante="fantasma" onClick={() => setPeca(p)}>
                        Editar
                      </Botao>
                      <Botao
                        variante="fantasma"
                        onClick={() => confirm(`Remover ${p.nome}?`) && executar('rm', () => del(`/pecas/${p.id}`), 'Peça removida').then((ok) => { if (ok) pecas.recarregar() })}
                      >
                        Remover
                      </Botao>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </Tabela>
        )}
      </Cartao>

      <Cartao
        titulo="Clientes"
        acoes={
          <Botao variante="primario" onClick={() => setCliente({ nome: '', contato: '' })}>
            Novo cliente
          </Botao>
        }
      >
        {!clientes.dados ? (
          <p>Carregando…</p>
        ) : clientes.dados.length === 0 ? (
          <Vazio>Nenhum cliente.</Vazio>
        ) : (
          <ul className="divide-y divide-slate-100">
            {clientes.dados.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="font-medium break-words">{c.nome}</p>
                  <p className="text-sm break-all text-slate-500">
                    {c.contato} · {c.pedidos.length} pedido(s)
                  </p>
                </div>
                <div className="flex gap-1">
                  <Botao variante="fantasma" onClick={() => setCliente(c)}>
                    Editar
                  </Botao>
                  <Botao
                    variante="fantasma"
                    onClick={() => confirm(`Remover ${c.nome}?`) && executar('rmc', () => del(`/clientes/${c.id}`), 'Cliente removido').then((ok) => { if (ok) clientes.recarregar() })}
                  >
                    Remover
                  </Botao>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      {peca && (
        <FormPeca
          inicial={peca}
          aoFechar={() => setPeca(null)}
          aoSalvar={() => {
            setPeca(null)
            pecas.recarregar()
          }}
        />
      )}
      {cliente && (
        <FormCliente
          inicial={cliente}
          aoFechar={() => setCliente(null)}
          aoSalvar={() => {
            setCliente(null)
            clientes.recarregar()
          }}
        />
      )}
    </Pagina>
  )
}

function FormPeca({ inicial, aoFechar, aoSalvar }: { inicial: any; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<any>(() => structuredCloneSeguro(inicial))
  const { executar, ocupado } = useAcao()
  const novo = !inicial.id
  const set = (c: string, v: unknown) => setF((x: any) => ({ ...x, [c]: v }))
  const salvar = () => {
    const corpo = {
      nome: f.nome,
      dimensoes: f.dimensoes,
      tempoBaseMin: f.tempoBaseMin,
      materialExigido: f.materialExigido,
      gramasPorCor: f.gramasPorCor,
      trocasDeCor: f.gramasPorCor.length === 1 ? 0 : Math.max(f.trocasDeCor, f.gramasPorCor.length - 1),
      precoCentavos: f.precoCentavos,
    }
    return executar('salvar', () => (novo ? post('/pecas', corpo) : put(`/pecas/${inicial.id}`, corpo)), 'Peça salva').then((ok) => ok && aoSalvar())
  }
  return (
    <Modal titulo={novo ? 'Nova peça' : `Editar ${inicial.nome}`} aberto aoFechar={aoFechar}>
      <div className="space-y-3">
        <Campo rotulo="Nome">
          <Entrada value={f.nome} onChange={(e) => set('nome', e.target.value)} />
        </Campo>
        <div className="grid grid-cols-3 gap-2">
          {(['x', 'y', 'z'] as const).map((eixo) => (
            <Campo key={eixo} rotulo={`${eixo} (mm)`}>
              <Entrada type="number" value={f.dimensoes[eixo]} onChange={(e) => set('dimensoes', { ...f.dimensoes, [eixo]: Number(e.target.value) })} />
            </Campo>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Material">
            <Selecao value={f.materialExigido} onChange={(e) => set('materialExigido', e.target.value)}>
              <option>PLA</option>
              <option>PETG</option>
              <option>TPU</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Tempo base (min)">
            <Entrada type="number" value={f.tempoBaseMin} onChange={(e) => set('tempoBaseMin', Number(e.target.value))} />
          </Campo>
          <Campo rotulo="Preço (centavos)" dica={reais(f.precoCentavos || 0)}>
            <Entrada type="number" value={f.precoCentavos} onChange={(e) => set('precoCentavos', Number(e.target.value))} />
          </Campo>
          <Campo rotulo="Trocas de cor">
            <Entrada type="number" min={0} value={f.trocasDeCor} onChange={(e) => set('trocasDeCor', Number(e.target.value))} />
          </Campo>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700">Cores (gramas por cor)</p>
          {f.gramasPorCor.map((g: any, i: number) => (
            <div key={i} className="flex gap-2">
              <Entrada
                aria-label="Cor"
                value={g.cor}
                onChange={(e) => set('gramasPorCor', f.gramasPorCor.map((x: any, j: number) => (j === i ? { ...x, cor: e.target.value } : x)))}
              />
              <Entrada
                aria-label="Gramas"
                type="number"
                className="w-24 shrink-0"
                value={g.gramas}
                onChange={(e) => set('gramasPorCor', f.gramasPorCor.map((x: any, j: number) => (j === i ? { ...x, gramas: Number(e.target.value) } : x)))}
              />
              {f.gramasPorCor.length > 1 && (
                <Botao variante="fantasma" onClick={() => set('gramasPorCor', f.gramasPorCor.filter((_: any, j: number) => j !== i))} aria-label="Remover cor">
                  ×
                </Botao>
              )}
            </div>
          ))}
          <Botao variante="fantasma" onClick={() => set('gramasPorCor', [...f.gramasPorCor, { cor: '', gramas: 10 }])}>
            + Cor
          </Botao>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao variante="primario" onClick={salvar} ocupado={ocupado === 'salvar'}>
            Salvar
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

function FormCliente({ inicial, aoFechar, aoSalvar }: { inicial: any; aoFechar: () => void; aoSalvar: () => void }) {
  const [nome, setNome] = useState(inicial.nome)
  const [contato, setContato] = useState(inicial.contato)
  const { executar, ocupado } = useAcao()
  const salvar = () =>
    executar('salvar', () => (inicial.id ? put(`/clientes/${inicial.id}`, { nome, contato }) : post('/clientes', { nome, contato })), 'Cliente salvo').then(
      (ok) => ok && aoSalvar(),
    )
  return (
    <Modal titulo={inicial.id ? `Editar ${inicial.nome}` : 'Novo cliente'} aberto aoFechar={aoFechar}>
      <div className="space-y-3">
        <Campo rotulo="Nome">
          <Entrada value={nome} onChange={(e) => setNome(e.target.value)} />
        </Campo>
        <Campo rotulo="Contato">
          <Entrada value={contato} onChange={(e) => setContato(e.target.value)} placeholder="E-mail ou telefone" />
        </Campo>
        <div className="flex justify-end gap-2 pt-2">
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao variante="primario" onClick={salvar} ocupado={ocupado === 'salvar'}>
            Salvar
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

function structuredCloneSeguro<T>(v: T): T {
  return JSON.parse(JSON.stringify(v))
}
