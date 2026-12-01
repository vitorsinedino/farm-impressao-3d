import { useState } from 'react'
import { del, get, post, put } from '../api'
import { useSessao } from '../App'
import { Botao, Campo, Entrada, Modal, Pagina, Selecao, Tabela, Td, Tag, Vazio, dataCurta, dataHora, reais, useAcao, useDados } from '../ui'

const VAZIO = {
  material: 'PLA',
  marca: '',
  cor: '',
  pesoRestanteG: 1000,
  custoKgCentavos: 9900,
  diasMaxAberto: 30,
  horasValidadeSecagem: 72,
  tempBicoMin: 240,
  durezaShore: 95,
  fatorVelocidade: 2,
}

export default function Filamentos() {
  const { dados, recarregar } = useDados<any[]>(() => get('/filamentos'))
  const { ehAdmin } = useSessao()
  const { executar, ocupado } = useAcao()
  const [editando, setEditando] = useState<any | null>(null)
  const [material, setMaterial] = useState('TODOS')
  const lista = (dados ?? []).filter((f) => material === 'TODOS' || f.material === material)

  return (
    <Pagina
      titulo="Filamentos"
      acoes={
        ehAdmin && (
          <Botao variante="primario" onClick={() => setEditando(VAZIO)}>
            Novo carretel
          </Botao>
        )
      }
    >
      <div className="flex flex-wrap gap-2">
        {['TODOS', 'PLA', 'PETG', 'TPU'].map((m) => (
          <button
            key={m}
            onClick={() => setMaterial(m)}
            className={`rounded-full border px-3 py-1.5 text-sm ${material === m ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white'}`}
          >
            {m === 'TODOS' ? 'Todos' : m}
          </button>
        ))}
      </div>
      {!dados ? (
        <p>Carregando…</p>
      ) : lista.length === 0 ? (
        <Vazio>Nenhum carretel.</Vazio>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <Tabela cabecalho={['Carretel', 'Restante', 'Custo/kg', 'Aberto em', 'Última secagem', 'Regra do material', '']}>
            {lista.map((f) => (
              <tr key={f.id}>
                <Td>
                  <div className="flex items-center gap-2">
                    <Tag cor="indigo">{f.material}</Tag>
                    <span className="font-medium whitespace-nowrap">{f.cor}</span>
                  </div>
                  <span className="text-xs text-slate-500">{f.marca}</span>
                </Td>
                <Td className={f.pesoRestanteG < 250 ? 'font-semibold text-red-600' : ''}>{f.pesoRestanteG} g</Td>
                <Td>{reais(f.custoKgCentavos)}</Td>
                <Td>{dataCurta(f.abertoEm)}</Td>
                <Td className="whitespace-nowrap">{f.ultimaSecagem ? dataHora(f.ultimaSecagem) : <span className="text-amber-700">nunca</span>}</Td>
                <Td className="text-xs text-slate-600">
                  {f.material === 'PLA' && `até ${f.diasMaxAberto} dias aberto`}
                  {f.material === 'PETG' && `secagem vale ${f.horasValidadeSecagem} h · bico ≥ ${f.tempBicoMin} °C`}
                  {f.material === 'TPU' && `Shore ${f.durezaShore}A · ${f.fatorVelocidade}× tempo · extrusora direta`}
                </Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Botao
                      ocupado={ocupado === `s-${f.id}`}
                      onClick={() => executar(`s-${f.id}`, () => post(`/filamentos/${f.id}/secagem`), `Secagem de ${f.descricao} registrada`).then((ok) => { if (ok) recarregar() })}
                    >
                      Registrar secagem
                    </Botao>
                    {ehAdmin && (
                      <>
                        <Botao variante="fantasma" onClick={() => setEditando(f)}>
                          Editar
                        </Botao>
                        <Botao
                          variante="fantasma"
                          onClick={() =>
                            confirm(`Remover ${f.descricao}?`) &&
                            executar(`rm-${f.id}`, () => del(`/filamentos/${f.id}`), 'Carretel removido').then((ok) => { if (ok) recarregar() })
                          }
                        >
                          Remover
                        </Botao>
                      </>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </Tabela>
        </div>
      )}
      {editando && (
        <FormFilamento
          inicial={editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null)
            recarregar()
          }}
        />
      )}
    </Pagina>
  )
}

function FormFilamento({ inicial, aoFechar, aoSalvar }: { inicial: any; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<any>({ ...VAZIO, ...inicial })
  const { executar, ocupado } = useAcao()
  const novo = !inicial.id
  const set = (c: string, v: unknown) => setF((x: any) => ({ ...x, [c]: v }))
  const num = (c: string) => (e: React.ChangeEvent<HTMLInputElement>) => set(c, Number(e.target.value))

  const salvar = () => {
    const especifico =
      f.material === 'PLA'
        ? { diasMaxAberto: f.diasMaxAberto }
        : f.material === 'PETG'
          ? { horasValidadeSecagem: f.horasValidadeSecagem, tempBicoMin: f.tempBicoMin }
          : { durezaShore: f.durezaShore, fatorVelocidade: f.fatorVelocidade }
    const corpo = { marca: f.marca, cor: f.cor, pesoRestanteG: f.pesoRestanteG, custoKgCentavos: f.custoKgCentavos, ...especifico }
    return executar('salvar', () => (novo ? post('/filamentos', { material: f.material, ...corpo }) : put(`/filamentos/${inicial.id}`, corpo)), 'Carretel salvo').then(
      (ok) => ok && aoSalvar(),
    )
  }

  return (
    <Modal titulo={novo ? 'Novo carretel' : `Editar ${inicial.descricao}`} aberto aoFechar={aoFechar}>
      <div className="space-y-3">
        {novo && (
          <Campo rotulo="Material">
            <Selecao value={f.material} onChange={(e) => set('material', e.target.value)}>
              <option>PLA</option>
              <option>PETG</option>
              <option>TPU</option>
            </Selecao>
          </Campo>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Campo rotulo="Marca">
            <Entrada value={f.marca} onChange={(e) => set('marca', e.target.value)} />
          </Campo>
          <Campo rotulo="Cor">
            <Entrada value={f.cor} onChange={(e) => set('cor', e.target.value)} />
          </Campo>
          <Campo rotulo="Peso restante (g)" dica={novo ? undefined : 'Ajuste por pesagem do carretel'}>
            <Entrada type="number" value={f.pesoRestanteG} onChange={num('pesoRestanteG')} />
          </Campo>
          <Campo rotulo="Custo por kg (centavos)" dica={reais(f.custoKgCentavos || 0)}>
            <Entrada type="number" value={f.custoKgCentavos} onChange={num('custoKgCentavos')} />
          </Campo>
          {f.material === 'PLA' && (
            <Campo rotulo="Máx. dias aberto">
              <Entrada type="number" value={f.diasMaxAberto} onChange={num('diasMaxAberto')} />
            </Campo>
          )}
          {f.material === 'PETG' && (
            <>
              <Campo rotulo="Validade da secagem (h)">
                <Entrada type="number" value={f.horasValidadeSecagem} onChange={num('horasValidadeSecagem')} />
              </Campo>
              <Campo rotulo="Temp. mínima do bico (°C)">
                <Entrada type="number" value={f.tempBicoMin} onChange={num('tempBicoMin')} />
              </Campo>
            </>
          )}
          {f.material === 'TPU' && (
            <>
              <Campo rotulo="Dureza Shore A">
                <Entrada type="number" value={f.durezaShore} onChange={num('durezaShore')} />
              </Campo>
              <Campo rotulo="Fator de tempo">
                <Entrada type="number" step="0.1" value={f.fatorVelocidade} onChange={num('fatorVelocidade')} />
              </Campo>
            </>
          )}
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
