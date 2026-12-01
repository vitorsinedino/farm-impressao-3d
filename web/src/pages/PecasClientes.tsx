import { useState } from 'react'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import { AlertaErro, Botao, Campo, Cartao, Entrada, Etiqueta, Selecao, Tabela, Td, minutos, reais, useAcao, useAcaoLocal, useDados } from '../ui'

const PECA_VAZIA = {
  nome: '',
  dimensoes: { x: 50, y: 50, z: 50 },
  tempoBaseMin: 60,
  materialExigido: 'PLA',
  gramasPorCor: [{ cor: '', gramas: 50 }],
  trocasDeCor: 0,
  precoCentavos: 3000,
}

export default function PecasClientes() {
  const pecas = useDados<any[]>(() => get('/pecas'))
  const clientes = useDados<any[]>(() => get('/clientes'))
  const pedidos = useDados<any[]>(() => get('/pedidos'))
  const { ehAdmin } = useSessao()
  const { executar } = useAcao()
  const [peca, setPeca] = useState<any>(PECA_VAZIA)
  const [cliente, setCliente] = useState<any>({ nome: '', contato: '' })

  const abertoDe = (c: any) => (pedidos.dados ?? []).filter((p) => p.clienteId === c.id && ['ABERTO', 'EM_PRODUCAO', 'PRONTO'].includes(p.status))

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 py-6 sm:px-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 text-[26px] font-medium">Peças e clientes</h1>
        <span className="text-sm text-apagado">Catálogo de peças (Administrador) e cadastro de clientes (Administrador e Operador).</span>
      </header>

      <div className="flex flex-wrap items-start gap-4">
        <Cartao titulo="Peças do catálogo" className="flex-[2_1_560px]">
          <Tabela cabecalho={['Peça', 'Dimensões (mm)', 'Material', 'Cores', 'Gramas', 'Trocas', 'Tempo base', 'Preço', '']} alinharDireita={[4, 5, 7]}>
            {(pecas.dados ?? []).map((p) => (
              <tr key={p.id}>
                <Td className="font-medium">{p.nome}</Td>
                <Td className="whitespace-nowrap">
                  {p.dimensoes.x} × {p.dimensoes.y} × {p.dimensoes.z}
                </Td>
                <Td>
                  <Etiqueta tom="info">{p.materialExigido}</Etiqueta>
                </Td>
                <Td>{p.gramasPorCor.map((g: any) => g.cor).join(', ')}</Td>
                <Td>{p.totalGramas} g</Td>
                <Td>{p.trocasDeCor}</Td>
                <Td>{minutos(p.tempoBaseMin)}</Td>
                <Td>{reais(p.precoCentavos)}</Td>
                <Td>
                  {ehAdmin && (
                    <div className="flex justify-end gap-1">
                      <Botao variante="link" aria-label={`Editar ${p.nome}`} onClick={() => setPeca(JSON.parse(JSON.stringify(p)))}>
                        Editar
                      </Botao>
                      <Botao
                        variante="link"
                        className="text-perigo-texto"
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
          <p className="m-0 text-xs text-apagado">
            Cores = numeroCores(), gramas = totalGramas(). Peça com 2 ou mais cores só roda em impressora multicor com slots suficientes (RN06). Preço guardado em centavos.
          </p>
        </Cartao>
        {ehAdmin && <FormPeca key={peca.id ?? 'nova'} inicial={peca} aoSalvar={() => (setPeca(PECA_VAZIA), pecas.recarregar())} aoCancelar={() => setPeca(PECA_VAZIA)} />}
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <Cartao titulo="Clientes" className="flex-[2_1_560px]">
          <Tabela cabecalho={['Nome', 'Contato', 'Pedidos', 'Pedido aberto', '']} alinharDireita={[2]}>
            {(clientes.dados ?? []).map((c) => {
              const abertos = abertoDe(c)
              return (
                <tr key={c.id}>
                  <Td className="font-medium">{c.nome}</Td>
                  <Td className="break-all">{c.contato}</Td>
                  <Td>{c.pedidos.length}</Td>
                  <Td>{abertos.length ? abertos.map((p) => `#${p.numero}`).join(', ') : 'Não'}</Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Botao variante="link" aria-label={`Editar ${c.nome}`} onClick={() => setCliente({ ...c })}>
                        Editar
                      </Botao>
                      <Botao
                        variante="link"
                        className="text-perigo-texto"
                        disabled={abertos.length > 0}
                        title={abertos.length ? 'Cliente com pedido aberto (RN16)' : undefined}
                        aria-label={`Remover ${c.nome}`}
                        onClick={() => confirm(`Remover ${c.nome}?`) && executar('rmc', () => del(`/clientes/${c.id}`), 'Cliente removido').then((ok) => { if (ok) clientes.recarregar() })}
                      >
                        Remover
                      </Botao>
                    </div>
                  </Td>
                </tr>
              )
            })}
          </Tabela>
          <p className="m-0 text-xs text-apagado">Remover fica desabilitado quando temPedidoAberto() é verdadeiro. Se a API for chamada mesmo assim, responde EntidadeEmUsoError, HTTP 409 (RN16).</p>
        </Cartao>
        <FormCliente key={cliente.id ?? 'novo'} inicial={cliente} aoSalvar={() => (setCliente({ nome: '', contato: '' }), clientes.recarregar())} aoCancelar={() => setCliente({ nome: '', contato: '' })} />
      </div>
    </div>
  )
}

function FormPeca({ inicial, aoSalvar, aoCancelar }: { inicial: any; aoSalvar: () => void; aoCancelar: () => void }) {
  const [f, setF] = useState<any>(() => JSON.parse(JSON.stringify(inicial)))
  const { executar, ocupado, erro } = useAcaoLocal()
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
    return executar(() => (novo ? post('/pecas', corpo) : put(`/pecas/${inicial.id}`, corpo)), 'Peça salva').then((ok) => {
      if (ok) aoSalvar()
    })
  }
  return (
    <Cartao titulo={novo ? 'Nova peça' : `Editar ${inicial.nome}`} className="flex-[1_1_320px]">
      <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <AlertaErro erro={erro} />
        <Campo rotulo="Nome">
          <Entrada placeholder="Nome da peça" value={f.nome} onChange={(e) => set('nome', e.target.value)} />
        </Campo>
        <div className="grid grid-cols-3 gap-2">
          {(['x', 'y', 'z'] as const).map((eixo) => (
            <Campo key={eixo} rotulo={`${eixo.toUpperCase()} (mm)`}>
              <Entrada type="number" value={f.dimensoes[eixo]} onChange={(e) => set('dimensoes', { ...f.dimensoes, [eixo]: Number(e.target.value) })} />
            </Campo>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Material exigido">
            <Selecao value={f.materialExigido} onChange={(e) => set('materialExigido', e.target.value)}>
              <option>PLA</option>
              <option>PETG</option>
              <option>TPU</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Tempo base (min)">
            <Entrada type="number" value={f.tempoBaseMin} onChange={(e) => set('tempoBaseMin', Number(e.target.value))} />
          </Campo>
          <Campo rotulo="Trocas de cor">
            <Entrada type="number" min={0} value={f.trocasDeCor} onChange={(e) => set('trocasDeCor', Number(e.target.value))} />
          </Campo>
          <Campo rotulo="Preço (centavos)" dica={reais(f.precoCentavos || 0)}>
            <Entrada type="number" value={f.precoCentavos} onChange={(e) => set('precoCentavos', Number(e.target.value))} />
          </Campo>
        </div>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[13px] font-medium text-texto-2">Gramas por cor</legend>
          {f.gramasPorCor.map((g: any, i: number) => (
            <div key={i} className="flex gap-2">
              <Entrada aria-label={`Cor ${i + 1}`} placeholder="Cor" value={g.cor} onChange={(e) => set('gramasPorCor', f.gramasPorCor.map((x: any, j: number) => (j === i ? { ...x, cor: e.target.value } : x)))} />
              <Entrada
                aria-label={`Gramas da cor ${i + 1}`}
                type="number"
                placeholder="g"
                className="!w-24 shrink-0"
                value={g.gramas}
                onChange={(e) => set('gramasPorCor', f.gramasPorCor.map((x: any, j: number) => (j === i ? { ...x, gramas: Number(e.target.value) } : x)))}
              />
              {f.gramasPorCor.length > 1 && (
                <Botao variante="link" aria-label={`Remover cor ${i + 1}`} onClick={() => set('gramasPorCor', f.gramasPorCor.filter((_: any, j: number) => j !== i))}>
                  ×
                </Botao>
              )}
            </div>
          ))}
          <Botao variante="neutro" className="self-start" onClick={() => set('gramasPorCor', [...f.gramasPorCor, { cor: '', gramas: 10 }])}>
            Adicionar cor
          </Botao>
        </fieldset>
        <div className="flex flex-wrap gap-2 [&>*]:flex-[1_1_120px]">
          <Botao variante="primario" ocupado={ocupado} onClick={salvar}>
            Salvar peça
          </Botao>
          {!novo && <Botao onClick={aoCancelar}>Cancelar</Botao>}
        </div>
      </form>
    </Cartao>
  )
}

function FormCliente({ inicial, aoSalvar, aoCancelar }: { inicial: any; aoSalvar: () => void; aoCancelar: () => void }) {
  const [nome, setNome] = useState(inicial.nome)
  const [contato, setContato] = useState(inicial.contato)
  const { executar, ocupado, erro } = useAcaoLocal()
  const salvar = () =>
    executar(() => (inicial.id ? put(`/clientes/${inicial.id}`, { nome, contato }) : post('/clientes', { nome, contato })), 'Cliente salvo').then((ok) => {
      if (ok) aoSalvar()
    })
  return (
    <Cartao titulo={inicial.id ? `Editar ${inicial.nome}` : 'Novo cliente'} className="flex-[1_1_320px]">
      <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <AlertaErro erro={erro} />
        <Campo rotulo="Nome">
          <Entrada placeholder="Nome ou razão social" value={nome} onChange={(e) => setNome(e.target.value)} />
        </Campo>
        <Campo rotulo="Contato">
          <Entrada placeholder="E-mail ou telefone" value={contato} onChange={(e) => setContato(e.target.value)} />
        </Campo>
        <div className="flex flex-wrap gap-2 [&>*]:flex-[1_1_120px]">
          <Botao variante="primario" ocupado={ocupado} onClick={salvar}>
            Salvar cliente
          </Botao>
          {inicial.id && <Botao onClick={aoCancelar}>Cancelar</Botao>}
        </div>
      </form>
    </Cartao>
  )
}
