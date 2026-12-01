import { useState } from 'react'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import { Botao, Campo, Entrada, Modal, Pagina, Selecao, Status, Tag, Vazio, dataHora, rotulo, useAcao, useDados } from '../ui'

const VAZIA = {
  tipo: 'MONOCROMATICA',
  nome: '',
  volume: { x: 220, y: 220, z: 250 },
  tempMaxBico: 260,
  extrusoraDireta: false,
  limiteHorasManutencao: 300,
  tempoTrocaManualMin: 5,
  numeroSlots: 4,
  purgaPorTrocaG: 2,
}

export default function Impressoras() {
  const { dados, recarregar } = useDados<any[]>(() => get('/impressoras'))
  const { ehAdmin } = useSessao()
  const { executar, ocupado } = useAcao()
  const [editando, setEditando] = useState<any | null>(null)
  const [historico, setHistorico] = useState<any | null>(null)
  const [manutencao, setManutencao] = useState<any | null>(null)

  return (
    <Pagina
      titulo="Impressoras"
      acoes={
        ehAdmin && (
          <Botao variante="primario" onClick={() => setEditando(VAZIA)}>
            Nova impressora
          </Botao>
        )
      }
    >
      {!dados ? (
        <p>Carregando…</p>
      ) : dados.length === 0 ? (
        <Vazio>Nenhuma impressora cadastrada.</Vazio>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {dados.map((i) => {
            const pct = Math.min(100, Math.round((i.horasDesdeManutencao / i.limiteHorasManutencao) * 100))
            return (
              <li key={i.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{i.nome}</p>
                    <p className="text-sm text-slate-500">{rotulo(i.tipo)}</p>
                  </div>
                  <Status valor={i.status} />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Tag>
                    {i.volume.x}×{i.volume.y}×{i.volume.z} mm
                  </Tag>
                  <Tag>bico até {i.tempMaxBico} °C</Tag>
                  <Tag cor={i.extrusoraDireta ? 'emerald' : 'slate'}>{i.extrusoraDireta ? 'Extrusora direta' : 'Bowden'}</Tag>
                  {i.tipo === 'MULTICOR' ? (
                    <Tag cor="indigo">
                      {i.numeroSlots} slots · purga {i.purgaPorTrocaG} g
                    </Tag>
                  ) : (
                    <Tag>troca manual {i.tempoTrocaManualMin} min</Tag>
                  )}
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Horas desde a manutenção</span>
                    <span>
                      {i.horasDesdeManutencao.toFixed(1)}/{i.limiteHorasManutencao} h
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full ${pct >= 100 ? 'bg-red-500' : pct >= 90 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
                  </div>
                  {i.precisaManutencao && <p className="mt-1 text-xs font-medium text-red-600">Bloqueada até registrar manutenção (RN04)</p>}
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Botao onClick={() => setHistorico(i)}>Histórico</Botao>
                  {ehAdmin && (
                    <>
                      <Botao variante="sucesso" onClick={() => setManutencao(i)}>
                        Registrar manutenção
                      </Botao>
                      <Botao variante="fantasma" onClick={() => setEditando(i)}>
                        Editar
                      </Botao>
                      <Botao
                        variante="fantasma"
                        ocupado={ocupado === `ativa-${i.id}`}
                        onClick={() =>
                          executar(`ativa-${i.id}`, () => put(`/impressoras/${i.id}`, { ativa: i.status === 'DESATIVADA' }), 'Impressora atualizada').then(
                            (ok) => { if (ok) recarregar() },
                          )
                        }
                      >
                        {i.status === 'DESATIVADA' ? 'Reativar' : 'Desativar'}
                      </Botao>
                      <Botao
                        variante="perigo"
                        ocupado={ocupado === `rm-${i.id}`}
                        onClick={() =>
                          confirm(`Remover ${i.nome}?`) &&
                          executar(`rm-${i.id}`, () => del(`/impressoras/${i.id}`), 'Impressora removida').then((ok) => { if (ok) recarregar() })
                        }
                      >
                        Remover
                      </Botao>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editando && (
        <FormImpressora
          inicial={editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null)
            recarregar()
          }}
        />
      )}
      {historico && <Historico impressora={historico} aoFechar={() => setHistorico(null)} />}
      {manutencao && (
        <RegistrarManutencao
          impressora={manutencao}
          aoFechar={() => setManutencao(null)}
          aoSalvar={() => {
            setManutencao(null)
            recarregar()
          }}
        />
      )}
    </Pagina>
  )
}

function FormImpressora({ inicial, aoFechar, aoSalvar }: { inicial: any; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<any>({ ...VAZIA, ...inicial, volume: { ...inicial.volume } })
  const { executar, ocupado } = useAcao()
  const novo = !inicial.id
  const set = (campo: string, valor: unknown) => setF((x: any) => ({ ...x, [campo]: valor }))
  const num = (campo: string) => (e: React.ChangeEvent<HTMLInputElement>) => set(campo, Number(e.target.value))

  const salvar = () => {
    const base = {
      nome: f.nome,
      volume: f.volume,
      tempMaxBico: f.tempMaxBico,
      extrusoraDireta: f.extrusoraDireta,
      limiteHorasManutencao: f.limiteHorasManutencao,
      ...(f.tipo === 'MULTICOR' ? { numeroSlots: f.numeroSlots, purgaPorTrocaG: f.purgaPorTrocaG } : { tempoTrocaManualMin: f.tempoTrocaManualMin }),
    }
    return executar(
      'salvar',
      () => (novo ? post('/impressoras', { tipo: f.tipo, ...base }) : put(`/impressoras/${inicial.id}`, base)),
      'Impressora salva',
    ).then((ok) => ok && aoSalvar())
  }

  return (
    <Modal titulo={novo ? 'Nova impressora' : `Editar ${inicial.nome}`} aberto aoFechar={aoFechar}>
      <div className="space-y-3">
        {novo && (
          <Campo rotulo="Tipo">
            <Selecao value={f.tipo} onChange={(e) => set('tipo', e.target.value)}>
              <option value="MONOCROMATICA">Monocromática</option>
              <option value="MULTICOR">Multicor</option>
            </Selecao>
          </Campo>
        )}
        <Campo rotulo="Nome">
          <Entrada value={f.nome} onChange={(e) => set('nome', e.target.value)} />
        </Campo>
        <div className="grid grid-cols-3 gap-2">
          {(['x', 'y', 'z'] as const).map((eixo) => (
            <Campo key={eixo} rotulo={`Volume ${eixo} (mm)`}>
              <Entrada type="number" value={f.volume[eixo]} onChange={(e) => set('volume', { ...f.volume, [eixo]: Number(e.target.value) })} />
            </Campo>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Temp. máx. bico (°C)">
            <Entrada type="number" value={f.tempMaxBico} onChange={num('tempMaxBico')} />
          </Campo>
          <Campo rotulo="Limite p/ manutenção (h)">
            <Entrada type="number" value={f.limiteHorasManutencao} onChange={num('limiteHorasManutencao')} />
          </Campo>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={f.extrusoraDireta} onChange={(e) => set('extrusoraDireta', e.target.checked)} />
          Extrusora direta (necessária para TPU)
        </label>
        {f.tipo === 'MULTICOR' ? (
          <div className="grid grid-cols-2 gap-2">
            <Campo rotulo="Número de slots">
              <Entrada type="number" value={f.numeroSlots} onChange={num('numeroSlots')} />
            </Campo>
            <Campo rotulo="Purga por troca (g)">
              <Entrada type="number" value={f.purgaPorTrocaG} onChange={num('purgaPorTrocaG')} />
            </Campo>
          </div>
        ) : (
          <Campo rotulo="Tempo de troca manual (min)">
            <Entrada type="number" value={f.tempoTrocaManualMin} onChange={num('tempoTrocaManualMin')} />
          </Campo>
        )}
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

function Historico({ impressora, aoFechar }: { impressora: any; aoFechar: () => void }) {
  const { dados } = useDados<any[]>(() => get(`/impressoras/${impressora.id}/manutencoes`), [impressora.id])
  return (
    <Modal titulo={`Manutenções · ${impressora.nome}`} aberto aoFechar={aoFechar}>
      {!dados ? (
        <p>Carregando…</p>
      ) : dados.length === 0 ? (
        <Vazio>Nenhuma manutenção registrada.</Vazio>
      ) : (
        <ul className="divide-y divide-slate-100">
          {dados.map((m) => (
            <li key={m.id} className="py-2 text-sm">
              <p className="font-medium">
                {rotulo(m.tipo)} · {dataHora(m.data)}
              </p>
              <p className="text-slate-600">
                {m.responsavel} · com {Number(m.horasNoMomento).toFixed(1)} h
              </p>
              {m.observacao && <p className="text-slate-500">{m.observacao}</p>}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

function RegistrarManutencao({ impressora, aoFechar, aoSalvar }: { impressora: any; aoFechar: () => void; aoSalvar: () => void }) {
  const [tipo, setTipo] = useState('PREVENTIVA')
  const [observacao, setObservacao] = useState('')
  const { executar, ocupado } = useAcao()
  return (
    <Modal titulo={`Manutenção · ${impressora.nome}`} aberto aoFechar={aoFechar}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">Zera as {impressora.horasDesdeManutencao.toFixed(1)} h acumuladas e libera a impressora.</p>
        <Campo rotulo="Tipo">
          <Selecao value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="PREVENTIVA">Preventiva</option>
            <option value="CORRETIVA">Corretiva</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Observação">
          <Entrada value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Troca de bico, lubrificação…" />
        </Campo>
        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao
            variante="sucesso"
            ocupado={ocupado === 'm'}
            onClick={() =>
              executar('m', () => post(`/impressoras/${impressora.id}/manutencoes`, { tipo, observacao }), 'Manutenção registrada').then(
                (ok) => ok && aoSalvar(),
              )
            }
          >
            Registrar
          </Botao>
        </div>
      </div>
    </Modal>
  )
}
