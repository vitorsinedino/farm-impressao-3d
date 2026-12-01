import { Link } from 'react-router-dom'
import { get } from '../api'
import { Cartao, Pagina, Status, Vazio, dataHora, minutos, rotulo, useDados } from '../ui'

export default function Painel() {
  const { dados, recarregar } = useDados(() => get('/painel'))
  if (!dados) return <Pagina titulo="Painel">Carregando…</Pagina>
  const c = dados.contadores

  const numeros = [
    { rotulo: 'Na fila', valor: c.naFila, link: '/fila' },
    { rotulo: 'Imprimindo', valor: c.imprimindo, link: '/fila' },
    { rotulo: 'Pós-processamento', valor: c.posProcessamento, link: '/fila' },
    { rotulo: 'Falharam', valor: c.falhou, link: '/fila' },
    { rotulo: 'Impressoras livres', valor: `${c.impressorasDisponiveis}/${dados.impressoras.length}`, link: '/impressoras' },
    { rotulo: 'Pedidos abertos', valor: c.pedidosAbertos, link: '/pedidos' },
  ]

  return (
    <Pagina titulo="Painel" acoes={<button onClick={recarregar} className="text-sm text-indigo-600 hover:underline">Atualizar</button>}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {numeros.map((n) => (
          <Link key={n.rotulo} to={n.link} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm hover:border-indigo-300">
            <p className="text-xs text-slate-500">{n.rotulo}</p>
            <p className="text-2xl font-semibold">{n.valor}</p>
          </Link>
        ))}
      </div>

      {dados.alertas.length > 0 && (
        <Cartao titulo={`Alertas (${dados.alertas.length})`}>
          <ul className="space-y-2" data-teste="alertas">
            {dados.alertas.map((a: any, i: number) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold ${a.tipo === 'MANUTENCAO' ? 'bg-amber-100 text-amber-800' : a.tipo === 'ESTOQUE' ? 'bg-red-100 text-red-700' : 'bg-violet-100 text-violet-700'}`}>
                  {a.tipo === 'MANUTENCAO' ? 'Manutenção' : a.tipo === 'ESTOQUE' ? 'Estoque baixo' : 'Revisão'}
                </span>
                <span className="min-w-0 break-words">{a.mensagem}</span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Impressoras">
          <ul className="space-y-3">
            {dados.impressoras.map((i: any) => {
              const pct = Math.min(100, Math.round((i.horasDesdeManutencao / i.limiteHorasManutencao) * 100))
              return (
                <li key={i.id} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{i.nome}</span>
                    <Status valor={i.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {rotulo(i.tipo)}
                    {i.trabalhoPeca ? ` · imprimindo ${i.trabalhoPeca}` : ''}
                  </p>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full ${pct >= 100 ? 'bg-red-500' : pct >= 90 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-28 shrink-0 text-right text-xs text-slate-500">
                      {i.horasDesdeManutencao.toFixed(0)}/{i.limiteHorasManutencao} h
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </Cartao>

        <Cartao titulo="Trabalhos em andamento">
          {dados.emAndamento.length === 0 ? (
            <Vazio>Nenhum trabalho imprimindo agora.</Vazio>
          ) : (
            <ul className="divide-y divide-slate-100">
              {dados.emAndamento.map((t: any) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="font-medium">{t.peca}</p>
                    <p className="text-xs text-slate-500">
                      {t.impressora} · início {dataHora(t.inicio)} · estimado {minutos(t.tempoEstimadoMin)}
                    </p>
                  </div>
                  <Status valor={t.status} />
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>
    </Pagina>
  )
}
