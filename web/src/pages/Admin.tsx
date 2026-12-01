import { useEffect, useState } from 'react'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import { AlertaErro, Botao, Campo, Cartao, Entrada, Etiqueta, Filtros, Modal, Selecao, Tabela, Td, codigo, reais, rotulo, useAcao, useAcaoLocal, useDados } from '../ui'

export default function Admin() {
  const usuarios = useDados<any[]>(() => get('/usuarios'))
  const impressoras = useDados<any[]>(() => get('/impressoras'))
  const consumo = useDados<any[]>(() => get('/relatorios/consumo'))
  const falhas = useDados<any>(() => get('/relatorios/falhas'))
  const estoque = useDados<any>(() => get('/relatorios/estoque-baixo'))
  const { usuario: eu } = useSessao()
  const { executar } = useAcao()
  const [editando, setEditando] = useState<any | null>(null)
  const operadores = (usuarios.dados ?? []).filter((u) => u.tipo === 'OPERADOR')
  const [opId, setOpId] = useState('')
  useEffect(() => {
    if (!opId && operadores[0]) setOpId(operadores[0].id)
  }, [opId, operadores])
  const op = operadores.find((o) => o.id === opId)
  const listaImp = [...(impressoras.dados ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))

  const alternarAtivo = (u: any) =>
    executar(`ativo-${u.id}`, () => put(`/usuarios/${u.id}`, { ativo: !u.ativo }), `${u.nome} ${u.ativo ? 'desativado' : 'ativado'}`).then((ok) => {
      if (ok) usuarios.recarregar()
    })
  const alternarImpressora = (id: string) => {
    if (!op) return
    const atuais: string[] = op.impressorasAtribuidas ?? []
    const novas = atuais.includes(id) ? atuais.filter((x) => x !== id) : [...atuais, id]
    executar(`imp-${id}`, () => put(`/usuarios/${op.id}`, { impressorasAtribuidas: novas })).then((ok) => {
      if (ok) usuarios.recarregar()
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[26px] font-medium">Administração</h1>
          <span className="text-sm text-apagado">Só Administrador. Operador que abrir esta rota recebe AcessoNegadoError, HTTP 403.</span>
        </div>
        <Botao variante="acao" onClick={() => setEditando({ tipo: 'OPERADOR', nome: '', email: '', turno: 'MANHA', impressorasAtribuidas: [], limiteDescontoPct: 10, ativo: true })}>
          Novo usuário
        </Botao>
      </header>

      <Cartao titulo="Usuários">
        <Tabela cabecalho={['Nome', 'E-mail', 'Perfil', 'Turno', 'Específico do perfil', 'Ativo', '']}>
          {(usuarios.dados ?? []).map((u) => (
            <tr key={u.id}>
              <Td className="font-medium">{u.nome}</Td>
              <Td className="break-all">{u.email}</Td>
              <Td>
                <Etiqueta tom={u.tipo === 'ADMINISTRADOR' ? 'info' : 'neutro'}>{rotulo(u.tipo)}</Etiqueta>
              </Td>
              <Td>{u.turno ? rotulo(u.turno) : '—'}</Td>
              <Td>{u.tipo === 'OPERADOR' ? `${u.impressorasAtribuidas.length} impressoras atribuídas` : `Desconto até ${u.limiteDescontoPct}%`}</Td>
              <Td>
                <label className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" className="size-[18px]" checked={u.ativo} disabled={u.id === eu.id} onChange={() => alternarAtivo(u)} />
                  {u.ativo ? 'Ativo' : 'Inativo'}
                </label>
              </Td>
              <Td>
                <div className="flex justify-end gap-1">
                  <Botao variante="link" aria-label={`Editar ${u.nome}`} onClick={() => setEditando(u)}>
                    Editar
                  </Botao>
                  {u.id !== eu.id && (
                    <Botao
                      variante="link"
                      className="text-perigo-texto"
                      onClick={() => confirm(`Remover ${u.nome}?`) && executar('rm', () => del(`/usuarios/${u.id}`), 'Usuário removido').then((ok) => { if (ok) usuarios.recarregar() })}
                    >
                      Remover
                    </Botao>
                  )}
                </div>
              </Td>
            </tr>
          ))}
        </Tabela>
        <p className="m-0 text-xs text-apagado">Desativar vale na próxima requisição: o middleware confere usuario.ativo a cada chamada, não só o token (situação de risco 4).</p>
      </Cartao>

      <Cartao
        titulo="Atribuição de impressoras"
        acoes={op && <span className="text-sm text-apagado">{op.nome}: {op.impressorasAtribuidas.length} de {listaImp.length} impressoras</span>}
      >
        {operadores.length === 0 ? (
          <p className="m-0 text-sm text-apagado">Nenhum operador cadastrado.</p>
        ) : (
          <>
            <Filtros rotuloGrupo="Operador" valor={opId} aoMudar={setOpId} opcoes={operadores.map((o) => ({ valor: o.id, rotulo: `${o.nome} · ${rotulo(o.turno)}` }))} />
            <div role="group" aria-label="Impressoras atribuídas" className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
              {listaImp.map((i) => {
                const on = op?.impressorasAtribuidas.includes(i.id)
                return (
                  <button
                    key={i.id}
                    type="button"
                    aria-pressed={!!on}
                    onClick={() => alternarImpressora(i.id)}
                    className={`min-h-11 rounded-md border-2 px-2 text-[13px] font-bold ${on ? 'border-primaria bg-primaria-suave text-[#0d5cab]' : 'border-[#c5ccd3] bg-white text-texto-2 hover:bg-cinza-suave'}`}
                  >
                    {i.nome}
                  </button>
                )
              })}
            </div>
          </>
        )}
        <p className="m-0 text-xs text-apagado">Operador só inicia trabalho em impressora atribuída a ele (RN14, podeOperar). Relação muitos para muitos: uma impressora pode ter operadores de turnos diferentes.</p>
      </Cartao>

      <div className="flex flex-wrap items-start gap-4">
        <Cartao titulo="Consumo e custo de material por pedido" className="flex-[2_1_520px]">
          <Tabela cabecalho={['Pedido', 'Cliente', 'Consumido', 'Perdido em falhas', 'Custo', 'Margem']} alinharDireita={[2, 3, 4, 5]}>
            {(consumo.dados ?? []).map((c) => (
              <tr key={c.pedidoId}>
                <Td className="font-medium">#{c.pedidoNumero}</Td>
                <Td>{c.clienteNome}</Td>
                <Td>{c.gramasProducao} g</Td>
                <Td>
                  <span className={c.gramasPerdidas ? 'text-perigo-texto' : ''}>
                    {c.gramasPerdidas} g{c.falhas ? ` (${c.falhas})` : ''}
                  </span>
                </Td>
                <Td>{reais(c.custoProducaoCentavos + c.custoPerdidoCentavos)}</Td>
                <Td className="font-medium">{reais(c.margemMaterialCentavos)}</Td>
              </tr>
            ))}
          </Tabela>
          <p className="m-0 text-xs text-apagado">GET /api/relatorios/consumo. Custo = filamento consumido nas alocações mais RegistroFalha.custoPerdido(). Margem = valor do pedido menos o material.</p>
        </Cartao>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          <Cartao titulo="Falhas por impressora">
            {falhas.dados?.porImpressora.length === 0 ? (
              <p className="m-0 text-sm text-apagado">Nenhuma falha registrada.</p>
            ) : (
              <Tabela cabecalho={['Impressora', 'Falhas', 'Perda', 'Motivo mais comum']} alinharDireita={[1, 2]}>
                {(falhas.dados?.porImpressora ?? []).map((g: any) => {
                  const comum = Object.entries(g.porMotivo as Record<string, number>).sort((a, b) => b[1] - a[1])[0]
                  return (
                    <tr key={g.impressoraId ?? 'x'}>
                      <Td className="font-medium">{g.impressoraNome}</Td>
                      <Td>{g.quantidade}</Td>
                      <Td>{g.gramasPerdidas} g</Td>
                      <Td>{comum ? rotulo(comum[0]) : '—'}</Td>
                    </tr>
                  )
                })}
              </Tabela>
            )}
            <p className="m-0 text-xs text-apagado">GET /api/relatorios/falhas</p>
          </Cartao>
          <Cartao titulo={`Estoque baixo (mínimo ${estoque.dados?.limiteG ?? '…'} g)`}>
            {estoque.dados?.filamentos.length === 0 ? (
              <p className="m-0 text-sm text-apagado">Nenhum carretel abaixo do mínimo.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {(estoque.dados?.filamentos ?? []).map((f: any) => (
                  <li key={f.id} className="flex justify-between gap-2 border-b border-linha pb-2 text-sm last:border-0">
                    <span>
                      {codigo('F', f.numero)} · {f.descricao}
                    </span>
                    <strong className="text-perigo-texto">{f.pesoRestanteG} g</strong>
                  </li>
                ))}
              </ul>
            )}
            <p className="m-0 text-xs text-apagado">GET /api/relatorios/estoque-baixo. O mesmo alerta aparece no Painel.</p>
          </Cartao>
        </div>
      </div>

      {editando && (
        <FormUsuario
          inicial={editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null)
            usuarios.recarregar()
          }}
        />
      )}
    </div>
  )
}

function FormUsuario({ inicial, aoFechar, aoSalvar }: { inicial: any; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<any>({ turno: 'MANHA', impressorasAtribuidas: [], limiteDescontoPct: 10, ...inicial, senha: '' })
  const { executar, ocupado, erro } = useAcaoLocal()
  const novo = !inicial.id
  const set = (c: string, v: unknown) => setF((x: any) => ({ ...x, [c]: v }))

  const salvar = () => {
    const especifico = f.tipo === 'OPERADOR' ? { turno: f.turno, impressorasAtribuidas: f.impressorasAtribuidas } : { limiteDescontoPct: Number(f.limiteDescontoPct) }
    const corpo: any = { nome: f.nome, email: f.email, ativo: f.ativo !== false, ...especifico }
    if (f.senha) corpo.senha = f.senha
    return executar(() => (novo ? post('/usuarios', { tipo: f.tipo, ...corpo }) : put(`/usuarios/${inicial.id}`, corpo)), 'Usuário salvo').then((ok) => {
      if (ok) aoSalvar()
    })
  }

  return (
    <Modal
      titulo={novo ? 'Novo usuário' : `Editar ${inicial.nome}`}
      aberto
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={salvar}>
            Salvar
          </Botao>
        </>
      }
    >
      <AlertaErro erro={erro} />
      {novo && (
        <Campo rotulo="Perfil">
          <Selecao value={f.tipo} onChange={(e) => set('tipo', e.target.value)}>
            <option value="OPERADOR">Operador</option>
            <option value="ADMINISTRADOR">Administrador</option>
          </Selecao>
        </Campo>
      )}
      <Campo rotulo="Nome">
        <Entrada value={f.nome} onChange={(e) => set('nome', e.target.value)} />
      </Campo>
      <Campo rotulo="E-mail ou usuário">
        <Entrada type="text" autoCapitalize="none" value={f.email} onChange={(e) => set('email', e.target.value)} />
      </Campo>
      <Campo rotulo={novo ? 'Senha' : 'Nova senha (em branco mantém a atual)'}>
        <Entrada type="password" autoComplete="new-password" value={f.senha} onChange={(e) => set('senha', e.target.value)} />
      </Campo>
      {f.tipo === 'OPERADOR' ? (
        <Campo rotulo="Turno" dica="As impressoras são atribuídas na seção Atribuição de impressoras.">
          <Selecao value={f.turno} onChange={(e) => set('turno', e.target.value)}>
            <option value="MANHA">Manhã</option>
            <option value="TARDE">Tarde</option>
            <option value="NOITE">Noite</option>
          </Selecao>
        </Campo>
      ) : (
        <Campo rotulo="Limite de desconto (%)">
          <Entrada type="number" min={0} max={100} value={f.limiteDescontoPct} onChange={(e) => set('limiteDescontoPct', e.target.value)} />
        </Campo>
      )}
    </Modal>
  )
}
