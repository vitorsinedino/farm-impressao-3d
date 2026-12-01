import { useState } from 'react'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import { Botao, Campo, Cartao, Entrada, Modal, Pagina, Selecao, Tabela, Td, Tag, Vazio, dataHora, reais, rotulo, useAcao, useDados } from '../ui'

export default function Admin() {
  const usuarios = useDados<any[]>(() => get('/usuarios'))
  const impressoras = useDados<any[]>(() => get('/impressoras'))
  const consumo = useDados<any[]>(() => get('/relatorios/consumo'))
  const falhas = useDados<any>(() => get('/relatorios/falhas'))
  const estoque = useDados<any>(() => get('/relatorios/estoque-baixo'))
  const { usuario: eu } = useSessao()
  const { executar } = useAcao()
  const [editando, setEditando] = useState<any | null>(null)
  const nomeImpressora = (id: string) => impressoras.dados?.find((i) => i.id === id)?.nome ?? id.slice(0, 6)

  return (
    <Pagina titulo="Administração">
      <Cartao
        titulo="Usuários e atribuição de impressoras"
        acoes={
          <Botao variante="primario" onClick={() => setEditando({ tipo: 'OPERADOR', nome: '', email: '', turno: 'MANHA', impressorasAtribuidas: [], limiteDescontoPct: 10, ativo: true })}>
            Novo usuário
          </Botao>
        }
      >
        {!usuarios.dados ? (
          <p>Carregando…</p>
        ) : (
          <Tabela cabecalho={['Nome', 'Perfil', 'Detalhes', 'Situação', '']}>
            {usuarios.dados.map((u) => (
              <tr key={u.id}>
                <Td>
                  <p className="font-medium">{u.nome}</p>
                  <p className="text-xs break-all text-slate-500">{u.email}</p>
                </Td>
                <Td>
                  <Tag cor={u.tipo === 'ADMINISTRADOR' ? 'indigo' : 'slate'}>{rotulo(u.tipo)}</Tag>
                </Td>
                <Td className="text-xs text-slate-600">
                  {u.tipo === 'OPERADOR'
                    ? `Turno ${rotulo(u.turno)} · ${u.impressorasAtribuidas.length ? u.impressorasAtribuidas.map(nomeImpressora).join(', ') : 'sem impressoras'}`
                    : `Desconto até ${u.limiteDescontoPct}%`}
                </Td>
                <Td>{u.ativo ? <Tag cor="emerald">Ativo</Tag> : <Tag cor="red">Inativo</Tag>}</Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Botao variante="fantasma" onClick={() => setEditando(u)}>
                      Editar
                    </Botao>
                    {u.id !== eu.id && (
                      <Botao
                        variante="fantasma"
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
        )}
      </Cartao>

      <Cartao titulo="Consumo e custo de material por pedido">
        {!consumo.dados ? (
          <p>Carregando…</p>
        ) : consumo.dados.length === 0 ? (
          <Vazio>Sem pedidos.</Vazio>
        ) : (
          <Tabela cabecalho={['Pedido', 'Status', 'Valor', 'Material usado', 'Perdido em falhas', 'Margem sobre material']}>
            {consumo.dados.map((c) => (
              <tr key={c.pedidoId}>
                <Td>
                  <p className="font-medium">{c.clienteNome}</p>
                  <p className="text-xs text-slate-500">prazo {new Date(c.prazo).toLocaleDateString('pt-BR')}</p>
                </Td>
                <Td>{rotulo(c.status)}</Td>
                <Td>{reais(c.totalCentavos)}</Td>
                <Td className="whitespace-nowrap">
                  {c.gramasProducao} g · {reais(c.custoProducaoCentavos)}
                </Td>
                <Td className={`whitespace-nowrap ${c.gramasPerdidas ? 'text-red-600' : ''}`}>
                  {c.gramasPerdidas} g · {reais(c.custoPerdidoCentavos)} ({c.falhas})
                </Td>
                <Td className="font-medium">{reais(c.margemMaterialCentavos)}</Td>
              </tr>
            ))}
          </Tabela>
        )}
      </Cartao>

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Falhas por impressora">
          {!falhas.dados ? (
            <p>Carregando…</p>
          ) : falhas.dados.porImpressora.length === 0 ? (
            <Vazio>Nenhuma falha registrada.</Vazio>
          ) : (
            <div className="space-y-4">
              <ul className="space-y-2">
                {falhas.dados.porImpressora.map((g: any) => (
                  <li key={g.impressoraId ?? 'x'} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-medium">{g.impressoraNome}</span>
                      <span className="text-sm text-red-600">
                        {g.quantidade} falha(s) · {g.gramasPerdidas} g · {reais(g.custoPerdidoCentavos)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {Object.entries(g.porMotivo).map(([m, n]) => (
                        <Tag key={m}>
                          {rotulo(m)}: {String(n)}
                        </Tag>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
              <div>
                <p className="mb-1 text-sm font-medium">Mais recentes</p>
                <ul className="space-y-1 text-sm text-slate-600">
                  {falhas.dados.recentes.slice(0, 6).map((f: any) => (
                    <li key={f.id}>
                      {dataHora(f.data)} · {f.impressoraNome} · {rotulo(f.motivo)} em {f.progressoPct}% · tentativa {f.tentativa}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Cartao>

        <Cartao titulo={`Estoque baixo (abaixo de ${estoque.dados?.limiteG ?? '…'} g)`}>
          {!estoque.dados ? (
            <p>Carregando…</p>
          ) : estoque.dados.filamentos.length === 0 ? (
            <Vazio>Nenhum carretel abaixo do limite.</Vazio>
          ) : (
            <ul className="divide-y divide-slate-100">
              {estoque.dados.filamentos.map((f: any) => (
                <li key={f.id} className="flex justify-between gap-2 py-2 text-sm">
                  <span>{f.descricao}</span>
                  <span className="font-semibold text-red-600">{f.pesoRestanteG} g</span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>

      {editando && (
        <FormUsuario
          inicial={editando}
          impressoras={impressoras.dados ?? []}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null)
            usuarios.recarregar()
          }}
        />
      )}
    </Pagina>
  )
}

function FormUsuario({ inicial, impressoras, aoFechar, aoSalvar }: { inicial: any; impressoras: any[]; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<any>({ turno: 'MANHA', impressorasAtribuidas: [], limiteDescontoPct: 10, ...inicial, senha: '' })
  const { executar, ocupado } = useAcao()
  const novo = !inicial.id
  const set = (c: string, v: unknown) => setF((x: any) => ({ ...x, [c]: v }))

  const salvar = () => {
    const especifico = f.tipo === 'OPERADOR' ? { turno: f.turno, impressorasAtribuidas: f.impressorasAtribuidas } : { limiteDescontoPct: Number(f.limiteDescontoPct) }
    const corpo: any = { nome: f.nome, email: f.email, ativo: f.ativo, ...especifico }
    if (f.senha) corpo.senha = f.senha
    return executar('salvar', () => (novo ? post('/usuarios', { tipo: f.tipo, ...corpo }) : put(`/usuarios/${inicial.id}`, corpo)), 'Usuário salvo').then(
      (ok) => ok && aoSalvar(),
    )
  }

  return (
    <Modal titulo={novo ? 'Novo usuário' : `Editar ${inicial.nome}`} aberto aoFechar={aoFechar}>
      <div className="space-y-3">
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
        <Campo rotulo="E-mail">
          <Entrada type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
        </Campo>
        <Campo rotulo={novo ? 'Senha' : 'Nova senha (deixe em branco para manter)'}>
          <Entrada type="password" autoComplete="new-password" value={f.senha} onChange={(e) => set('senha', e.target.value)} />
        </Campo>
        {f.tipo === 'OPERADOR' ? (
          <>
            <Campo rotulo="Turno">
              <Selecao value={f.turno} onChange={(e) => set('turno', e.target.value)}>
                <option value="MANHA">Manhã</option>
                <option value="TARDE">Tarde</option>
                <option value="NOITE">Noite</option>
              </Selecao>
            </Campo>
            <fieldset>
              <legend className="mb-1 text-sm font-medium text-slate-700">Impressoras atribuídas (RN14)</legend>
              <div className="space-y-1">
                {impressoras.map((i) => (
                  <label key={i.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={f.impressorasAtribuidas.includes(i.id)}
                      onChange={(e) =>
                        set('impressorasAtribuidas', e.target.checked ? [...f.impressorasAtribuidas, i.id] : f.impressorasAtribuidas.filter((x: string) => x !== i.id))
                      }
                    />
                    {i.nome}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        ) : (
          <Campo rotulo="Limite de desconto (%)">
            <Entrada type="number" min={0} max={100} value={f.limiteDescontoPct} onChange={(e) => set('limiteDescontoPct', e.target.value)} />
          </Campo>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={f.ativo !== false} onChange={(e) => set('ativo', e.target.checked)} />
          Ativo
        </label>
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
