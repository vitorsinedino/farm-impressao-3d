import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, post } from '../api'
import { useSessao } from '../App'
import {
  AlertaErro,
  Botao,
  Campo,
  Entrada,
  Filtros,
  Modal,
  Progresso,
  RotuloCampo,
  Selecao,
  Status,
  Vazio,
  classeBotao,
  codigo,
  dataCurta,
  minutos,
  modeloCurto,
  prazoRelativo,
  reais,
  rotulo,
  useAcao,
  useAcaoLocal,
  useDados,
} from '../ui'

type Aba = 'TODOS' | 'NA_FILA' | 'IMPRIMINDO' | 'POS_PROCESSAMENTO' | 'FALHOU' | 'CONCLUIDO' | 'CANCELADO'
const ABAS: [Aba, string][] = [
  ['TODOS', 'Todos'],
  ['NA_FILA', 'Na fila'],
  ['IMPRIMINDO', 'Imprimindo'],
  ['POS_PROCESSAMENTO', 'Pós-processamento'],
  ['FALHOU', 'Falhou'],
  ['CONCLUIDO', 'Concluídos'],
  ['CANCELADO', 'Cancelados'],
]
const MOTIVOS = ['DESCOLOU_DA_MESA', 'ENTUPIMENTO', 'FALTA_DE_FILAMENTO', 'ESPAGUETE', 'QUEDA_DE_ENERGIA', 'REPROVADA_NA_INSPECAO', 'OUTRO']

const nota = (t: any): string => {
  if (t.status === 'POS_PROCESSAMENTO')
    return `Impressão concluída: ${t.gramasConsumidas} g debitados dos carretéis e ${minutos(t.tempoEstimadoMin)} somadas à ${t.impressoraNome}. Aguardando inspeção.`
  if (t.status === 'FALHOU' && t.ultimaFalha)
    return `Falha: ${rotulo(t.ultimaFalha.motivo).toLowerCase()} aos ${t.ultimaFalha.progressoPct}%. ${t.ultimaFalha.gramasPerdidas} g debitados como perda (RN09).`
  if (t.status === 'CANCELADO') return t.falhas >= 3 ? 'Cancelado automaticamente na terceira falha. Pedido sinalizado para revisão (RN10).' : 'Cancelado.'
  if (t.status === 'NA_FILA' && t.tentativa > 1) return `Reenfileirado depois de ${t.tentativa - 1} falha${t.tentativa > 2 ? 's' : ''}.`
  return ''
}

export default function Fila() {
  const { dados, recarregar } = useDados<any[]>(() => get('/trabalhos/fila'))
  const { executar, ocupado } = useAcao()
  const { ehAdmin } = useSessao()
  const [aba, setAba] = useState<Aba>('TODOS')
  const [falhando, setFalhando] = useState<any | null>(null)
  const [concluindo, setConcluindo] = useState<any | null>(null)
  const [inspecionando, setInspecionando] = useState<any | null>(null)

  const lista = useMemo(() => (dados ?? []).filter((t) => aba === 'TODOS' || t.status === aba), [dados, aba])
  const acao = async (t: any, rota: string, msg: string, corpo: unknown = {}) => {
    if (await executar(`${t.id}:${rota}`, () => post(`/trabalhos/${t.id}/${rota}`, corpo), msg)) recarregar()
  }
  const fechar = (set: (v: null) => void) => () => {
    set(null)
    recarregar()
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[26px] font-medium">Fila de trabalhos</h1>
          <span className="text-sm text-apagado">Ordenada pelo prazo do pedido (RN13). Cada estado mostra só as ações que a transição permite (RN08).</span>
        </div>
        <Botao onClick={recarregar}>Atualizar</Botao>
      </header>

      <Filtros
        rotuloGrupo="Filtrar por estado"
        valor={aba}
        aoMudar={setAba}
        opcoes={ABAS.map(([v, r]) => ({ valor: v, rotulo: `${r} (${(dados ?? []).filter((t) => v === 'TODOS' || t.status === v).length})` }))}
      />

      {!dados ? (
        <p className="text-apagado">Carregando…</p>
      ) : lista.length === 0 ? (
        <Vazio>Nenhum trabalho neste estado.</Vazio>
      ) : (
        <div className="flex flex-col gap-3" data-teste="fila">
          {lista.map((t) => {
            const prazo = prazoRelativo(t.prazo)
            const n = nota(t)
            const cores = (t.peca?.gramasPorCor ?? []).map((g: any) => g.cor)
            return (
              <article key={t.id} className="flex flex-col gap-3.5 rounded-lg bg-white p-4 shadow-cartao" data-trabalho={t.status} data-peca={t.peca?.nome}>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] items-start gap-x-4 gap-y-3">
                  <div className="flex flex-col gap-0.5">
                    <RotuloCampo>Prazo</RotuloCampo>
                    <span className="text-lg font-medium">{dataCurta(t.prazo)}</span>
                    <span className={`text-xs ${prazo.urgente ? 'text-perigo-texto' : 'text-apagado'}`}>{prazo.texto}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <RotuloCampo>{codigo('T', t.numero, 4)}</RotuloCampo>
                    <span className="text-[15px] font-medium">{t.peca?.nome}</span>
                    <span className="text-xs text-apagado">unidade {t.unidade}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <RotuloCampo>Pedido</RotuloCampo>
                    <Link to={`/pedidos/${t.pedidoId}`} className="text-[15px]">
                      Pedido #{t.pedidoNumero}
                    </Link>
                    <span className="text-xs text-apagado">{t.clienteNome}</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <RotuloCampo>Material</RotuloCampo>
                    <span className="text-[15px]">{t.peca?.materialExigido}</span>
                    <span className="text-xs text-apagado">
                      {cores.length} {cores.length === 1 ? 'cor' : 'cores'}: {cores.join(', ')}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <RotuloCampo>{t.status === 'NA_FILA' ? 'Compatíveis' : 'Impressora'}</RotuloCampo>
                    {t.status === 'NA_FILA' ? (
                      <>
                        <span className="text-[15px]">{t.compativeis.modelos.map(modeloCurto).join(', ') || 'nenhuma'}</span>
                        <span className="text-xs text-apagado">{t.compativeis.livres} livres agora</span>
                      </>
                    ) : (
                      <>
                        <span className="text-[15px]">{t.impressoraNome ?? '—'}</span>
                        {t.operadorNome && <span className="text-xs text-apagado">{t.operadorNome}</span>}
                      </>
                    )}
                  </div>
                  <div className="flex flex-col items-start gap-1">
                    <Status valor={t.status} />
                    <span className="text-xs text-apagado">tentativa {t.tentativa} de 3</span>
                  </div>
                </div>

                {t.status === 'IMPRIMINDO' && <Progresso pct={t.progressoPct} />}
                {n && <p className="m-0 rounded-md bg-cinza-suave px-3 py-2 text-[13px] text-texto-2">{n}</p>}

                <div className="flex flex-wrap items-center gap-2 [&>*]:max-w-60 [&>*]:flex-[1_1_150px]">
                  {t.status === 'NA_FILA' && (
                    <>
                      <Link to={`/fila/${t.id}/iniciar`} className={classeBotao('avanca')}>
                        Iniciar
                      </Link>
                      <Botao variante="perigo" ocupado={ocupado === `${t.id}:cancelar`} onClick={() => acao(t, 'cancelar', `${codigo('T', t.numero, 4)} cancelado`)}>
                        Cancelar
                      </Botao>
                    </>
                  )}
                  {t.status === 'IMPRIMINDO' && (
                    <>
                      <Botao variante="neutro" onClick={() => setConcluindo(t)}>
                        Concluir impressão
                      </Botao>
                      <Botao variante="atencao" onClick={() => setFalhando(t)}>
                        Registrar falha
                      </Botao>
                      {ehAdmin && (
                        <Botao variante="perigo" ocupado={ocupado === `${t.id}:cancelar`} onClick={() => confirm('Cancelar o trabalho que está imprimindo?') && acao(t, 'cancelar', 'Trabalho cancelado e impressora liberada')}>
                          Cancelar (só admin)
                        </Botao>
                      )}
                    </>
                  )}
                  {t.status === 'POS_PROCESSAMENTO' && (
                    <>
                      <Botao variante="avanca" onClick={() => setInspecionando(t)}>
                        Aprovar e finalizar
                      </Botao>
                      <Botao variante="atencao" onClick={() => setFalhando({ ...t, reprovar: true })}>
                        Reprovar (falha)
                      </Botao>
                    </>
                  )}
                  {t.status === 'FALHOU' && (
                    <>
                      <Botao variante="neutro" ocupado={ocupado === `${t.id}:reenfileirar`} onClick={() => acao(t, 'reenfileirar', `${codigo('T', t.numero, 4)} voltou para a fila na tentativa ${t.tentativa + 1} de 3`)}>
                        Reenfileirar
                      </Botao>
                      <Botao variante="perigo" ocupado={ocupado === `${t.id}:cancelar`} onClick={() => acao(t, 'cancelar', `${codigo('T', t.numero, 4)} cancelado`)}>
                        Cancelar
                      </Botao>
                    </>
                  )}
                  {(t.status === 'CONCLUIDO' || t.status === 'CANCELADO') && <span className="text-[13px] text-apagado">Estado final, sem ações.</span>}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {falhando && <ModalFalha trabalho={falhando} aoFechar={() => setFalhando(null)} aoRegistrar={fechar(setFalhando)} />}
      {concluindo && <ModalConcluir trabalho={concluindo} aoFechar={() => setConcluindo(null)} aoConcluir={fechar(setConcluindo)} />}
      {inspecionando && (
        <ModalInspecao
          trabalho={inspecionando}
          aoFechar={() => setInspecionando(null)}
          aoFinalizar={fechar(setInspecionando)}
          aoReprovar={() => {
            setFalhando({ ...inspecionando, reprovar: true })
            setInspecionando(null)
          }}
        />
      )}
    </div>
  )
}

export function ModalFalha({ trabalho, aoFechar, aoRegistrar }: { trabalho: any; aoFechar: () => void; aoRegistrar: () => void }) {
  const { executar, ocupado, erro } = useAcaoLocal()
  const reprovar = !!trabalho.reprovar
  const [motivo, setMotivo] = useState(reprovar ? 'REPROVADA_NA_INSPECAO' : 'DESCOLOU_DA_MESA')
  const [progresso, setProgresso] = useState(reprovar ? 100 : 40)
  const previsto = (trabalho.alocacoes ?? []).reduce((s: number, a: any) => s + a.gramasPrevistas, 0)
  const custoKg = (trabalho.alocacoes ?? []).reduce((s: number, a: any) => s + a.gramasPrevistas * a.custoKgCentavos, 0) / Math.max(1, previsto)
  const perdido = reprovar ? trabalho.gramasConsumidas ?? previsto : Math.round((previsto * progresso) / 100)
  const titulo = `${reprovar ? 'Reprovar' : 'Registrar falha'} · ${codigo('T', trabalho.numero, 4)}`

  return (
    <Modal
      titulo={titulo}
      aberto
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao
            variante="atencao"
            ocupado={ocupado}
            onClick={() =>
              executar(() => post(`/trabalhos/${trabalho.id}/falhar`, { motivo, progressoPct: progresso }), 'Falha registrada').then((ok) => {
                if (ok) aoRegistrar()
              })
            }
          >
            Registrar falha
          </Botao>
        </>
      }
    >
      <AlertaErro erro={erro} />
      <p className="m-0 text-sm text-texto-2">
        {trabalho.peca?.nome}
        {trabalho.impressoraNome ? ` na ${trabalho.impressoraNome}` : ''} · tentativa {trabalho.tentativa ?? 1} de 3
      </p>
      <Campo rotulo="Motivo (MotivoFalha)">
        <Selecao value={motivo} onChange={(e) => setMotivo(e.target.value)}>
          {MOTIVOS.map((m) => (
            <option key={m} value={m}>
              {rotulo(m)}
            </option>
          ))}
        </Selecao>
      </Campo>
      {!reprovar && (
        <Campo rotulo="Progresso no momento da falha (%)">
          <Entrada type="number" min={0} max={100} value={progresso} onChange={(e) => setProgresso(Math.max(0, Math.min(100, Number(e.target.value))))} />
        </Campo>
      )}
      {previsto > 0 && (
        <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
          <dt className="text-apagado">
            Filamento perdido ({previsto} g × {reprovar ? 100 : progresso}%)
          </dt>
          <dd className="m-0 text-right font-medium">{perdido} g</dd>
          <dt className="text-apagado">Custo perdido</dt>
          <dd className="m-0 text-right font-medium">{reais(Math.round((perdido * custoKg) / 1000))}</dd>
        </dl>
      )}
      <p className="m-0 text-xs text-apagado">
        Cria RegistroFalha e debita o filamento em proporção ao progresso (RN09). Na terceira falha o trabalho é cancelado e o pedido vai para revisão (RN10).
      </p>
    </Modal>
  )
}

function ModalConcluir({ trabalho, aoFechar, aoConcluir }: { trabalho: any; aoFechar: () => void; aoConcluir: () => void }) {
  const { executar, ocupado, erro } = useAcaoLocal()
  return (
    <Modal
      titulo={`Concluir impressão · ${codigo('T', trabalho.numero, 4)}`}
      aberto
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao
            variante="primario"
            ocupado={ocupado}
            onClick={() =>
              executar(() => post(`/trabalhos/${trabalho.id}/concluir-impressao`), `${codigo('T', trabalho.numero, 4)} enviado para pós-processamento`).then((ok) => {
                if (ok) aoConcluir()
              })
            }
          >
            Concluir impressão
          </Botao>
        </>
      }
    >
      <AlertaErro erro={erro} />
      <p className="m-0 text-sm text-texto-2">Confirme antes de enviar para pós-processamento. O sistema debita os carretéis e soma as horas na impressora.</p>
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
        {(trabalho.alocacoes ?? []).map((a: any) => (
          <div key={a.filamentoId} className="contents">
            <dt className="text-apagado">
              {trabalho.peca?.materialExigido} {a.cor}
            </dt>
            <dd className="m-0 text-right font-medium">{a.gramasPrevistas} g</dd>
          </div>
        ))}
        <dt className="text-apagado">Horas somadas à {trabalho.impressoraNome}</dt>
        <dd className="m-0 text-right font-medium">{minutos(trabalho.tempoEstimadoMin)}</dd>
      </dl>
    </Modal>
  )
}

function ModalInspecao({ trabalho, aoFechar, aoFinalizar, aoReprovar }: { trabalho: any; aoFechar: () => void; aoFinalizar: () => void; aoReprovar: () => void }) {
  const { executar, ocupado, erro } = useAcaoLocal()
  return (
    <Modal
      titulo={`Inspeção · ${codigo('T', trabalho.numero, 4)}`}
      aberto
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao variante="atencao" onClick={aoReprovar}>
            Reprovar
          </Botao>
          <Botao
            variante="sucesso"
            ocupado={ocupado}
            onClick={() =>
              executar(() => post(`/trabalhos/${trabalho.id}/finalizar`), `${codigo('T', trabalho.numero, 4)} concluído e item do pedido atualizado`).then((ok) => {
                if (ok) aoFinalizar()
              })
            }
          >
            Aprovar e finalizar
          </Botao>
        </>
      }
    >
      <AlertaErro erro={erro} />
      <p className="m-0 text-sm text-texto-2">
        {trabalho.peca?.nome}, unidade {trabalho.unidade}. A peça foi aprovada depois do pós-processamento?
      </p>
      <p className="m-0 text-xs text-apagado">Aprovar chama finalizar() e atualiza o item do pedido (RN11). Reprovar abre Registrar falha com progresso em 100%.</p>
    </Modal>
  )
}
