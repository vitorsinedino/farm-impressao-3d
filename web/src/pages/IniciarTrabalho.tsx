import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { get, post } from '../api'
import { useSessao } from '../App'
import {
  AlertaErro,
  Bolinha,
  Botao,
  Etiqueta,
  RotuloCampo,
  classeBotao,
  codigo,
  dataCurta,
  dataHora,
  minutos,
  modeloCurto,
  prazoRelativo,
  useAcaoLocal,
  useDados,
} from '../ui'

export default function IniciarTrabalho() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { ehAdmin } = useSessao()
  const { dados } = useDados<any>(() => get(`/trabalhos/${id}/opcoes`), [id])
  const { executar, ocupado, erro, setErro } = useAcaoLocal()
  const [impressoraId, setImpressoraId] = useState('')
  const [escolha, setEscolha] = useState<Record<string, string>>({})

  const compativeis = useMemo(() => (dados?.impressoras ?? []).filter((i: any) => !i.motivo && (ehAdmin || i.atribuida)), [dados, ehAdmin])
  const bloqueadas = useMemo(
    () => (dados?.impressoras ?? []).filter((i: any) => i.motivo || (!ehAdmin && !i.atribuida)).sort((a: any, b: any) => Number(a.recusa) - Number(b.recusa)),
    [dados, ehAdmin],
  )

  useEffect(() => {
    if (erro) window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [erro])

  useEffect(() => {
    if (!dados) return
    setImpressoraId((atual) => atual || compativeis[0]?.id || '')
    setEscolha((atual) => (Object.keys(atual).length ? atual : Object.fromEntries(dados.cores.map((c: any) => [c.cor, c.carreteis[0]?.id ?? '']))))
  }, [dados, compativeis])

  if (!dados) return <div className="p-6 text-apagado">Carregando…</div>
  const t = dados.trabalho
  const peca = dados.peca
  const imp = dados.impressoras.find((i: any) => i.id === impressoraId)
  const purga = imp?.desperdicioG ?? 0
  const extraPorCor = Math.ceil(purga / peca.gramasPorCor.length)
  const totalPeca = peca.gramasPorCor.reduce((s: number, g: any) => s + g.gramas, 0)
  const prazo = prazoRelativo(t?.prazo)
  const jaIniciado = t && t.status !== 'NA_FILA'

  const iniciar = () =>
    executar(
      () => post(`/trabalhos/${id}/iniciar`, { impressoraId, carreteis: Object.entries(escolha).map(([cor, filamentoId]) => ({ cor, filamentoId })) }),
      `${codigo('T', t.numero, 4)} iniciado na ${imp?.nome}`,
    ).then((ok) => {
      if (ok) navegar('/fila')
    })

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-3 py-6 sm:px-6">
      <header className="flex flex-col gap-1">
        <Link to="/fila" className="inline-flex min-h-11 items-center self-start text-[13px]">
          Voltar para a fila
        </Link>
        <h1 className="m-0 text-[26px] font-medium">Iniciar trabalho {codigo('T', t?.numero ?? 0, 4)}</h1>
        <span className="text-sm text-apagado">Escolha a impressora e um carretel para cada cor. As validações rodam em trabalho.iniciar(operador) e voltam como aviso na tela.</span>
      </header>

      <AlertaErro erro={erro} />
      {jaIniciado && (
        <div role="status" className="rounded-md border border-atencao bg-atencao-suave px-3.5 py-3 text-sm">
          Este trabalho está em {t.status} e não pode ser iniciado de novo (RN08).
        </div>
      )}

      <div className="flex flex-wrap items-start gap-4">
        <section aria-label="Trabalho" className="flex min-w-0 flex-[1_1_260px] flex-col gap-3 rounded-lg bg-white p-4 shadow-cartao">
          <h2 className="m-0 text-base font-medium">1. Trabalho</h2>
          <div className="flex flex-col gap-0.5">
            <span className="text-lg font-medium">{peca.nome}</span>
            <span className="text-[13px] text-apagado">
              unidade {t?.unidade} · Pedido #{t?.pedidoNumero} · {t?.clienteNome}
            </span>
          </div>
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-apagado">Prazo</dt>
            <dd className="m-0 font-medium">
              {dataCurta(t?.prazo)} ({prazo.texto})
            </dd>
            <dt className="text-apagado">Dimensões</dt>
            <dd className="m-0">
              {peca.dimensoes.x} × {peca.dimensoes.y} × {peca.dimensoes.z} mm
            </dd>
            <dt className="text-apagado">Material exigido</dt>
            <dd className="m-0">{peca.materialExigido}</dd>
            <dt className="text-apagado">Cores</dt>
            <dd className="m-0">
              {peca.gramasPorCor.length} ({peca.gramasPorCor.map((g: any) => `${g.cor} ${g.gramas} g`).join(', ')})
            </dd>
            <dt className="text-apagado">Trocas de cor</dt>
            <dd className="m-0">{peca.trocasDeCor}</dd>
            <dt className="text-apagado">Tempo base</dt>
            <dd className="m-0">{minutos(peca.tempoBaseMin)}</dd>
            <dt className="text-apagado">Tentativa</dt>
            <dd className="m-0">{t?.tentativa} de 3</dd>
          </dl>
        </section>

        <section aria-label="Impressora" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-lg bg-white p-4 shadow-cartao">
          <h2 className="m-0 text-base font-medium">2. Impressora</h2>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0">
              <RotuloCampo>Compatíveis e disponíveis ({compativeis.length})</RotuloCampo>
            </legend>
            {compativeis.length === 0 && <p className="m-0 text-sm text-apagado">Nenhuma impressora livre aceita esta peça agora.</p>}
            <div className="flex max-h-[420px] flex-col gap-2 overflow-y-auto">
              {compativeis.map((i: any) => {
                const on = i.id === impressoraId
                return (
                  <label
                    key={i.id}
                    className={`flex min-h-11 shrink-0 cursor-pointer items-start gap-2.5 rounded-md border-2 px-3 py-2.5 ${on ? 'border-primaria bg-[#f0f7fe]' : 'border-[#c5ccd3] bg-white'}`}
                  >
                    <input
                      type="radio"
                      name="impressora"
                      checked={on}
                      onChange={() => {
                        setImpressoraId(i.id)
                        setErro(null)
                      }}
                      className="mt-0.5 size-[18px] shrink-0"
                    />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-[15px] font-medium">
                        {i.nome} · {modeloCurto(i.modelo)}
                      </span>
                      <span className="text-xs text-texto-2">
                        {i.tipo === 'MULTICOR' ? `${i.slots} ${i.purgaPorTrocaG === 0 ? 'cabeças, sem purga' : `slots · purga ${i.purgaPorTrocaG} g por troca`}` : 'monocromática'} · {minutos(i.tempoEstimadoMin)}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          {bloqueadas.length > 0 && (
            <details className="flex flex-col gap-2">
              <summary className="cursor-pointer">
                <RotuloCampo>Bloqueadas para este trabalho ({bloqueadas.length})</RotuloCampo>
              </summary>
              <div className="mt-2 flex max-h-[320px] flex-col gap-2 overflow-y-auto">
                {bloqueadas.map((i: any) => (
                  <div key={i.id} className="flex shrink-0 flex-col gap-0.5 rounded-md border border-dashed border-borda-campo bg-cinza-suave px-3 py-2.5">
                    <span className="text-sm font-medium">
                      {i.nome} · {modeloCurto(i.modelo)}
                    </span>
                    <span className="text-xs text-texto-2">{i.motivo ?? 'Não atribuída a você (RN14)'}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </section>

        <section aria-label="Carretéis" className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 rounded-lg bg-white p-4 shadow-cartao">
          <h2 className="m-0 text-base font-medium">3. Carretéis (AlocacaoFilamento)</h2>
          {dados.cores.map((c: any) => {
            const previsto = c.gramas + (peca.gramasPorCor.length > 0 ? extraPorCor : 0)
            return (
              <fieldset key={c.cor} className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-1 flex items-center gap-2 p-0 text-sm font-medium">
                  <Bolinha cor={c.cor} tamanho={16} />
                  {peca.materialExigido} {c.cor} · previsto {previsto} g
                </legend>
                <span className="text-xs text-apagado">{purga > 0 ? `${c.gramas} g da peça + ${extraPorCor} g de purga` : `${c.gramas} g da peça, sem purga nesta impressora`}</span>
                {c.carreteis.length === 0 && <p className="m-0 text-sm text-perigo-texto">Nenhum carretel {c.cor} cadastrado.</p>}
                <div className="flex max-h-[300px] flex-col gap-2 overflow-y-auto">
                  {c.carreteis.map((f: any) => {
                    const on = escolha[c.cor] === f.id
                    const insuf = !f.problema && f.pesoRestanteG < previsto
                    const [tag, tom] = f.problema
                      ? f.regra === 'MaterialIncompativelError'
                        ? ['Material errado', 'perigo']
                        : ['Úmido', 'atencao']
                      : insuf
                        ? ['Insuficiente', 'perigo']
                        : ['OK', 'ok']
                    return (
                      <label
                        key={f.id}
                        className={`flex min-h-11 shrink-0 cursor-pointer items-start gap-2.5 rounded-md border-2 px-3 py-2.5 ${on ? 'border-primaria bg-[#f0f7fe]' : 'border-[#c5ccd3] bg-white'}`}
                      >
                        <input
                          type="radio"
                          name={`carretel-${c.cor}`}
                          checked={on}
                          onChange={() => {
                            setEscolha((x) => ({ ...x, [c.cor]: f.id }))
                            setErro(null)
                          }}
                          className="mt-0.5 size-[18px] shrink-0"
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="text-sm font-medium">
                            {codigo('F', f.numero)} · {f.material} {c.cor} <span className="font-normal text-apagado">({f.marca})</span>
                          </span>
                          <span className="text-xs text-texto-2">
                            {f.pesoRestanteG} g restantes · {f.material === 'PLA' ? (f.abertoEm ? `aberto em ${dataCurta(f.abertoEm)}` : 'lacrado') : f.ultimaSecagem ? `seco em ${dataHora(f.ultimaSecagem)}` : 'sem secagem'}
                          </span>
                        </span>
                        <Etiqueta tom={tom as 'ok'}>{tag}</Etiqueta>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            )
          })}
          <Link to="/filamentos" className="inline-flex min-h-11 items-center self-start text-[13px]">
            Registrar secagem de um carretel
          </Link>
        </section>
      </div>

      <section aria-label="Estimativa" className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-lg border-b-[3px] border-primaria bg-white p-4 shadow-cartao">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-bold text-texto-2">Tempo estimado</span>
          <span className="text-[22px]">{minutos(imp?.tempoEstimadoMin)}</span>
          <span className="text-xs text-apagado">impressora.estimarTempo(peca)</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-bold text-texto-2">Desperdício de purga</span>
          <span className="text-[22px]">{purga} g</span>
          <span className="text-xs text-apagado">
            {peca.trocasDeCor} trocas × {imp?.purgaPorTrocaG ?? 0} g (calcularDesperdicio)
          </span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-bold text-texto-2">Filamento total</span>
          <span className="text-[22px]">{totalPeca + purga} g</span>
          <span className="text-xs text-apagado">peça {totalPeca} g + purga</span>
        </div>
        <div className="flex flex-[1_1_260px] flex-wrap justify-end gap-2">
          <Link to="/fila" className={`${classeBotao('contorno')} max-w-44 flex-[1_1_120px]`}>
            Voltar
          </Link>
          <Botao variante="sucesso" className="max-w-60 flex-[1_1_160px]" ocupado={ocupado} disabled={!impressoraId || jaIniciado} onClick={iniciar}>
            Iniciar trabalho
          </Botao>
        </div>
      </section>
    </div>
  )
}
