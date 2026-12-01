import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, post } from '../api'
import { useSessao } from '../App'
import { ModalFalha } from './Fila'
import {
  Bolinha,
  COR_ESTADO,
  Cartao,
  Entrada,
  Filtros,
  FotoImpressora,
  Progresso,
  Resumo,
  Status,
  classeBotao,
  hora,
  minutos,
  modeloCurto,
  rotulo,
  useAcao,
  useDados,
} from '../ui'

const ALERTA: Record<string, [string, string, 'atencao' | 'perigo' | 'contorno' | 'neutro']> = {
  MANUTENCAO: ['#f59f00', '#fff8e6', 'atencao'],
  MANUTENCAO_PROXIMA: ['#1976d2', '#f0f7fe', 'neutro'],
  REVISAO: ['#d32f2f', '#fde7e7', 'perigo'],
  ESTOQUE: ['#8a94a0', '#f6f7f9', 'contorno'],
}

export const estadoImpressora = (i: { status: string; precisaManutencao: boolean }) =>
  i.status === 'DESATIVADA' || i.status === 'EM_MANUTENCAO' || i.status === 'IMPRIMINDO' ? i.status : i.precisaManutencao ? 'PENDENTE' : i.status

export default function Painel() {
  const { dados, recarregar } = useDados<any>(() => get('/painel'))
  const { ehAdmin } = useSessao()
  const { executar, ocupado } = useAcao()
  const [busca, setBusca] = useState('')
  const [modelo, setModelo] = useState('TODAS')
  const [falhando, setFalhando] = useState<any | null>(null)

  const impressoras: any[] = dados?.impressoras ?? []
  const modelos = useMemo(() => [...new Set(impressoras.map((i) => i.modelo || rotulo(i.tipo)))], [impressoras])
  const lista = impressoras.filter(
    (i) =>
      (modelo === 'TODAS' || (i.modelo || rotulo(i.tipo)) === modelo) &&
      (!busca || `${i.nome} ${i.trabalho?.peca ?? ''}`.toLowerCase().includes(busca.toLowerCase())),
  )

  if (!dados) return <div className="p-6 text-apagado">Carregando…</div>

  const estados = impressoras.map(estadoImpressora)
  const conta = (s: string) => estados.filter((e) => e === s).length
  const nomes = (s: string) =>
    impressoras
      .filter((i) => estadoImpressora(i) === s)
      .map((i) => i.nome)
      .join(', ')
  const proxima = impressoras.filter((i) => i.trabalho?.restanteMin != null).sort((a, b) => a.trabalho.restanteMin - b.trabalho.restanteMin)[0]
  const agora = new Date()

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[26px] font-medium">Painel</h1>
          <span className="text-sm text-apagado">
            {impressoras.length} impressoras · {agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}, {hora(agora)}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={recarregar} className={classeBotao('contorno')}>
            Atualizar
          </button>
          <Link to="/fila" className={classeBotao('acao')}>
            Abrir fila de trabalhos
          </Link>
        </div>
      </header>

      <section aria-label="Resumo" className="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-3">
        <Resumo rotulo="Próxima a terminar" valor={proxima ? minutos(proxima.trabalho.restanteMin) : '—'} nota={proxima?.nome ?? 'nada imprimindo'} cor={COR_ESTADO.primaria} />
        <Resumo rotulo="Imprimindo" valor={conta('IMPRIMINDO')} nota={`de ${impressoras.length} impressoras`} cor={COR_ESTADO.primaria} />
        <Resumo rotulo="Disponíveis" valor={conta('DISPONIVEL')} nota="prontas para iniciar" cor={COR_ESTADO.sucesso} />
        <Resumo rotulo="Em manutenção" valor={conta('EM_MANUTENCAO')} nota={nomes('EM_MANUTENCAO') || 'nenhuma'} cor={COR_ESTADO.roxo} />
        <Resumo rotulo="Manutenção pendente" valor={conta('PENDENTE')} nota={nomes('PENDENTE') ? `${nomes('PENDENTE')} bloqueada` : 'nenhuma'} cor={COR_ESTADO.atencao} />
        <Resumo rotulo="Desativadas" valor={conta('DESATIVADA')} nota={nomes('DESATIVADA') || 'nenhuma'} cor={COR_ESTADO.cinza} />
        <Resumo rotulo="Na fila" valor={dados.contadores.naFila} nota={`${dados.contadores.falhou} falhou · ${dados.contadores.posProcessamento} em inspeção`} cor={COR_ESTADO.perigo} />
      </section>

      {dados.alertas.length > 0 && (
        <Cartao titulo="Alertas">
          <div className="flex flex-col gap-3" data-teste="alertas">
            {dados.alertas.map((a: any, i: number) => {
              const [borda, fundo, variante] = ALERTA[a.tipo] ?? ALERTA.ESTOQUE
              return (
                <div key={i} className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-2.5" style={{ borderColor: borda, background: fundo }}>
                  <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
                    <strong className="text-sm font-bold">{a.titulo}</strong>
                    <span className="text-[13px] text-texto-2 break-words">{a.mensagem}</span>
                  </div>
                  <Link to={a.link} className={classeBotao(variante)}>
                    {a.acao}
                  </Link>
                </div>
              )
            })}
          </div>
        </Cartao>
      )}

      <section aria-label="Impressoras" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex max-w-[360px] flex-[1_1_220px] flex-col gap-1 text-xs font-medium text-texto-2">
            Buscar impressora
            <Entrada type="search" placeholder="Nome ou peça" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </label>
          <div className="flex-[999_1_320px]">
            <Filtros
              rotuloGrupo="Filtrar por modelo"
              valor={modelo}
              aoMudar={setModelo}
              opcoes={[
                { valor: 'TODAS', rotulo: `Todas (${impressoras.length})` },
                ...modelos.map((m) => ({ valor: m, rotulo: `${modeloCurto(m)} (${impressoras.filter((i) => (i.modelo || rotulo(i.tipo)) === m).length})` })),
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(210px,100%),1fr))] gap-4">
          {lista.map((i) => {
            const estado = estadoImpressora(i)
            const t = i.trabalho
            const pode = ehAdmin || i.atribuida
            const horasCor = i.horasDesdeManutencao >= i.limiteHorasManutencao ? '#c62828' : i.horasDesdeManutencao >= i.limiteHorasManutencao * 0.9 ? '#8a5300' : '#1f2933'
            return (
              <article key={i.id} className="flex flex-col gap-2.5 rounded-lg bg-white p-3.5 shadow-cartao" data-impressora={i.nome}>
                <div className="flex items-center justify-between gap-2">
                  <Status valor={estado} />
                  <div aria-hidden="true" className="flex gap-1">
                    {(t?.cores ?? []).map((c: string, k: number) => (
                      <Bolinha key={k} cor={c} />
                    ))}
                  </div>
                </div>
                <div className="flex flex-col items-center gap-0.5 text-center">
                  <h3 className="m-0 text-xl font-medium">{i.nome}</h3>
                  <span className="text-xs text-apagado">
                    {modeloCurto(i.modelo)} · {i.tipo === 'MULTICOR' ? `multicor, ${i.numeroSlots} ${i.purgaPorTrocaG === 0 ? 'cabeças' : 'slots'}` : 'monocromática'}
                  </span>
                </div>
                <FotoImpressora modelo={i.modelo} />
                <div className="flex justify-between gap-2 text-xs text-texto-2">
                  <span>Desde a manutenção</span>
                  <span className="font-bold" style={{ color: horasCor }}>
                    {Math.round(i.horasDesdeManutencao)} / {i.limiteHorasManutencao} h
                  </span>
                </div>

                {estado === 'IMPRIMINDO' && t && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <Link to="/fila" className="min-w-0 truncate text-sm">
                        {t.peca}
                      </Link>
                      <span className="shrink-0 text-xs text-apagado">Pedido #{t.pedidoNumero}</span>
                    </div>
                    <Progresso pct={t.progressoPct} />
                    <span className="text-xs text-texto-2">
                      Termina em <strong className="font-bold">{minutos(t.restanteMin)}</strong> · {hora(new Date(Date.now() + (t.restanteMin ?? 0) * 60_000))}
                    </span>
                    {pode && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className={`${classeBotao('neutro')} flex-1 px-2`}
                          disabled={ocupado === t.id}
                          onClick={() => executar(t.id, () => post(`/trabalhos/${t.id}/concluir-impressao`), `${i.nome}: impressão concluída, peça em inspeção`).then((ok) => { if (ok) recarregar() })}
                        >
                          Concluir
                        </button>
                        <button type="button" className={`${classeBotao('perigo')} flex-1 px-2`} onClick={() => setFalhando({ id: t.id, numero: t.numero, peca: { nome: t.peca }, impressoraNome: i.nome, tentativa: t.tentativa, alocacoes: t.alocacoes })}>
                          Falha
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {estado === 'DISPONIVEL' && (
                  <div className="mt-auto flex flex-col gap-2">
                    <span className="text-[13px] text-texto-2">Livre. {i.compativeisNaFila} trabalhos compatíveis na fila.</span>
                    {pode && (
                      <Link to="/fila" className={classeBotao('avanca')}>
                        Iniciar próximo
                      </Link>
                    )}
                  </div>
                )}
                {estado === 'PENDENTE' && (
                  <div className="mt-auto flex flex-col gap-2">
                    <span className="text-[13px] text-texto-2">Limite de horas atingido. Bloqueada para novos trabalhos.</span>
                    {ehAdmin && (
                      <Link to={`/impressoras?id=${i.id}`} className={classeBotao('atencao')}>
                        Registrar manutenção
                      </Link>
                    )}
                  </div>
                )}
                {estado === 'EM_MANUTENCAO' && (
                  <div className="mt-auto flex flex-col gap-2">
                    <span className="text-[13px] text-texto-2">Em manutenção. Registrar a manutenção zera as horas e libera a impressora.</span>
                    {ehAdmin && (
                      <Link to={`/impressoras?id=${i.id}`} className={classeBotao('neutro')}>
                        Concluir manutenção
                      </Link>
                    )}
                  </div>
                )}
                {estado === 'DESATIVADA' && <span className="mt-auto text-[13px] text-texto-2">Desativada. Não recebe trabalhos.</span>}
              </article>
            )
          })}
        </div>
        <p className="m-0 text-xs text-apagado">Operador só vê os botões de ação nas impressoras atribuídas a ele (RN14). Administrador age em todas.</p>
      </section>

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
    </div>
  )
}
