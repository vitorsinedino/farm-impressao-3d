import { useMemo, useState } from 'react'
import { get, post } from '../api'
import { useSessao } from '../App'
import {
  Botao,
  Campo,
  Entrada,
  Modal,
  Pagina,
  Selecao,
  Status,
  Tag,
  Vazio,
  dataCurta,
  dataHora,
  minutos,
  rotulo,
  useAcao,
  useDados,
} from '../ui'

const FILTROS = ['TODOS', 'NA_FILA', 'IMPRIMINDO', 'POS_PROCESSAMENTO', 'FALHOU'] as const
const MOTIVOS = ['DESCOLOU_DA_MESA', 'ENTUPIMENTO', 'FALTA_DE_FILAMENTO', 'ESPAGUETE', 'QUEDA_DE_ENERGIA', 'REPROVADA_NA_INSPECAO', 'OUTRO']

export default function Fila() {
  const { dados, recarregar } = useDados<any[]>(() => get('/trabalhos/fila'))
  const { executar, ocupado } = useAcao()
  const { ehAdmin } = useSessao()
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>('TODOS')
  const [iniciando, setIniciando] = useState<any | null>(null)
  const [falhando, setFalhando] = useState<any | null>(null)

  const lista = useMemo(() => (dados ?? []).filter((t) => filtro === 'TODOS' || t.status === filtro), [dados, filtro])

  const acao = async (t: any, rota: string, msg: string, corpo: unknown = {}) => {
    if (await executar(`${t.id}:${rota}`, () => post(`/trabalhos/${t.id}/${rota}`, corpo), msg)) recarregar()
  }

  return (
    <Pagina titulo="Fila de trabalhos" acoes={<Botao onClick={recarregar}>Atualizar</Botao>}>
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist">
        {FILTROS.map((f) => {
          const qtd = (dados ?? []).filter((t) => f === 'TODOS' || t.status === f).length
          return (
            <button
              key={f}
              role="tab"
              aria-selected={filtro === f}
              onClick={() => setFiltro(f)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${filtro === f ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
            >
              {f === 'TODOS' ? 'Todos' : rotulo(f)} ({qtd})
            </button>
          )
        })}
      </div>
      <p className="text-sm text-slate-500">Ordenada pelo prazo do pedido (RN13). Erros de regra aparecem no aviso com o nome da exceção.</p>

      {!dados ? (
        <p>Carregando…</p>
      ) : lista.length === 0 ? (
        <Vazio>Nenhum trabalho neste filtro. Gere trabalhos a partir de um pedido.</Vazio>
      ) : (
        <ul className="space-y-3" data-teste="fila">
          {lista.map((t) => {
            const atrasado = t.prazo && new Date(t.prazo) < new Date()
            return (
              <li key={t.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-trabalho={t.status}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">{t.posicao}</span>
                    <div className="min-w-0">
                      <p className="font-semibold break-words">{t.peca?.nome}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Tag cor="indigo">{t.peca?.materialExigido}</Tag>
                        {t.peca?.gramasPorCor.map((g: any) => (
                          <Tag key={g.cor}>
                            {g.cor} {g.gramas} g
                          </Tag>
                        ))}
                        <Tag cor={t.tentativa > 1 ? 'amber' : 'slate'}>Tentativa {t.tentativa}/3</Tag>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {t.clienteNome} · prazo <span className={atrasado ? 'font-semibold text-red-600' : ''}>{dataCurta(t.prazo)}</span>
                      </p>
                      {t.impressoraNome && (
                        <p className="text-sm text-slate-600">
                          {t.impressoraNome}
                          {t.operadorNome ? ` · ${t.operadorNome}` : ''} · início {dataHora(t.inicio)} · estimado {minutos(t.tempoEstimadoMin)}
                        </p>
                      )}
                    </div>
                  </div>
                  <Status valor={t.status} />
                </div>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {t.status === 'NA_FILA' && (
                    <>
                      <Botao variante="primario" onClick={() => setIniciando(t)}>
                        Iniciar
                      </Botao>
                      <Botao variante="perigo" ocupado={ocupado === `${t.id}:cancelar`} onClick={() => acao(t, 'cancelar', 'Trabalho cancelado')}>
                        Cancelar
                      </Botao>
                    </>
                  )}
                  {t.status === 'IMPRIMINDO' && (
                    <>
                      <Botao variante="sucesso" ocupado={ocupado === `${t.id}:concluir-impressao`} onClick={() => acao(t, 'concluir-impressao', 'Impressão concluída, enviada ao pós-processamento')}>
                        Concluir impressão
                      </Botao>
                      <Botao variante="perigo" onClick={() => setFalhando(t)}>
                        Registrar falha
                      </Botao>
                      <Botao
                        variante="fantasma"
                        title={ehAdmin ? '' : 'Só Administrador cancela trabalho imprimindo'}
                        ocupado={ocupado === `${t.id}:cancelar`}
                        onClick={() => acao(t, 'cancelar', 'Trabalho cancelado e impressora liberada')}
                      >
                        Cancelar
                      </Botao>
                    </>
                  )}
                  {t.status === 'POS_PROCESSAMENTO' && (
                    <>
                      <Botao variante="sucesso" ocupado={ocupado === `${t.id}:finalizar`} onClick={() => acao(t, 'finalizar', 'Peça aprovada na inspeção')}>
                        Aprovar e finalizar
                      </Botao>
                      <Botao
                        variante="perigo"
                        ocupado={ocupado === `${t.id}:falhar`}
                        onClick={() => acao(t, 'falhar', 'Peça reprovada, falha registrada', { motivo: 'REPROVADA_NA_INSPECAO', progressoPct: 100 })}
                      >
                        Reprovar na inspeção
                      </Botao>
                    </>
                  )}
                  {t.status === 'FALHOU' && (
                    <>
                      <Botao variante="primario" ocupado={ocupado === `${t.id}:reenfileirar`} onClick={() => acao(t, 'reenfileirar', 'Trabalho de volta à fila')}>
                        Reenfileirar
                      </Botao>
                      <Botao variante="perigo" ocupado={ocupado === `${t.id}:cancelar`} onClick={() => acao(t, 'cancelar', 'Trabalho cancelado')}>
                        Cancelar
                      </Botao>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {iniciando && (
        <ModalIniciar
          trabalho={iniciando}
          aoFechar={() => setIniciando(null)}
          aoIniciar={() => {
            setIniciando(null)
            recarregar()
          }}
        />
      )}
      {falhando && (
        <ModalFalha
          trabalho={falhando}
          aoFechar={() => setFalhando(null)}
          aoRegistrar={() => {
            setFalhando(null)
            recarregar()
          }}
        />
      )}
    </Pagina>
  )
}

function ModalIniciar({ trabalho, aoFechar, aoIniciar }: { trabalho: any; aoFechar: () => void; aoIniciar: () => void }) {
  const { executar, ocupado } = useAcao()
  const sugerida = trabalho.impressorasCompativeis.find((i: any) => i.disponivel && i.atribuida) ?? trabalho.impressorasCompativeis[0]
  const [impressoraId, setImpressoraId] = useState<string>(sugerida?.id ?? '')
  const [carreteis, setCarreteis] = useState<Record<string, string>>(() =>
    Object.fromEntries(trabalho.carreteisPorCor.map((c: any) => [c.cor, c.carreteis[0]?.id ?? ''])),
  )
  const escolhida = trabalho.impressorasCompativeis.find((i: any) => i.id === impressoraId)

  const iniciar = () =>
    executar(
      'iniciar',
      () =>
        post(`/trabalhos/${trabalho.id}/iniciar`, {
          impressoraId,
          carreteis: Object.entries(carreteis).map(([cor, filamentoId]) => ({ cor, filamentoId })),
        }),
      'Trabalho iniciado',
    ).then((ok) => ok && aoIniciar())

  return (
    <Modal titulo={`Iniciar: ${trabalho.peca?.nome}`} aberto aoFechar={aoFechar}>
      <div className="space-y-4">
        {trabalho.impressorasCompativeis.length === 0 ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Nenhuma impressora aceita esta peça (volume ou número de cores). Cadastre uma impressora compatível.
          </p>
        ) : (
          <Campo rotulo="Impressora" dica={escolhida ? `Tempo estimado ${minutos(escolhida.tempoEstimadoMin)} sem o fator do material` : undefined}>
            <Selecao value={impressoraId} onChange={(e) => setImpressoraId(e.target.value)} name="impressora">
              {trabalho.impressorasCompativeis.map((i: any) => (
                <option key={i.id} value={i.id}>
                  {i.nome} · {rotulo(i.status)}
                  {!i.atribuida ? ' · não atribuída a você' : ''}
                </option>
              ))}
            </Selecao>
          </Campo>
        )}

        {trabalho.carreteisPorCor.map((c: any) => (
          <Campo key={c.cor} rotulo={`Carretel ${trabalho.peca.materialExigido} ${c.cor} (${c.gramas} g na peça)`}>
            {c.carreteis.length === 0 ? (
              <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
                Nenhum carretel {trabalho.peca.materialExigido} {c.cor} cadastrado.
              </p>
            ) : (
              <Selecao value={carreteis[c.cor]} onChange={(e) => setCarreteis((x) => ({ ...x, [c.cor]: e.target.value }))} name={`carretel-${c.cor}`}>
                {c.carreteis.map((f: any) => (
                  <option key={f.id} value={f.id}>
                    {f.descricao} · {f.pesoRestanteG} g · {f.ultimaSecagem ? `seco ${dataHora(f.ultimaSecagem)}` : 'sem secagem'}
                  </option>
                ))}
              </Selecao>
            )}
          </Campo>
        ))}

        <p className="text-xs text-slate-500">
          O sistema confere manutenção, disponibilidade, volume, cores, compatibilidade e umidade do material e saldo de cada carretel antes de iniciar.
        </p>
        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao variante="primario" onClick={iniciar} ocupado={ocupado === 'iniciar'} disabled={!impressoraId}>
            Iniciar impressão
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

function ModalFalha({ trabalho, aoFechar, aoRegistrar }: { trabalho: any; aoFechar: () => void; aoRegistrar: () => void }) {
  const { executar, ocupado } = useAcao()
  const [motivo, setMotivo] = useState('DESCOLOU_DA_MESA')
  const [progresso, setProgresso] = useState(30)
  const registrar = () =>
    executar('falhar', () => post(`/trabalhos/${trabalho.id}/falhar`, { motivo, progressoPct: progresso }), 'Falha registrada').then(
      (ok) => ok && aoRegistrar(),
    )
  return (
    <Modal titulo={`Registrar falha: ${trabalho.peca?.nome}`} aberto aoFechar={aoFechar}>
      <div className="space-y-4">
        <Campo rotulo="Motivo">
          <Selecao value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            {MOTIVOS.map((m) => (
              <option key={m} value={m}>
                {rotulo(m)}
              </option>
            ))}
          </Selecao>
        </Campo>
        <Campo rotulo={`Progresso quando falhou: ${progresso}%`} dica="O filamento é debitado proporcionalmente ao progresso (RN09)">
          <Entrada type="range" min={0} max={100} step={5} value={progresso} onChange={(e) => setProgresso(Number(e.target.value))} className="px-0" />
        </Campo>
        {trabalho.tentativa >= 3 && (
          <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">Esta é a 3ª tentativa: a falha cancela o trabalho e sinaliza o pedido para revisão (RN10).</p>
        )}
        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao variante="perigo" onClick={registrar} ocupado={ocupado === 'falhar'}>
            Registrar falha
          </Botao>
        </div>
      </div>
    </Modal>
  )
}
