import { describe, expect, it } from 'vitest'
import {
  AcessoNegadoError,
  DescontoNaoAutorizadoError,
  FilamentoInsuficienteError,
  FilamentoPETG,
  FilamentoPLA,
  FilamentoTPU,
  FilamentoUmidoError,
  ImpressoraIndisponivelError,
  ImpressoraMonocromatica,
  ManutencaoPendenteError,
  Manutencao,
  MaterialIncompativelError,
  MotivoFalha,
  Peca,
  PecaIncompativelError,
  StatusImpressora,
  StatusPedido,
  StatusTrabalho,
  TipoManutencao,
  TrabalhoImpressao,
  TransicaoInvalidaError,
  CredenciaisInvalidasError,
  Material,
} from '../src/domain/index.js'
import { AGORA, cenario, horasAtras } from './fixtures.js'

describe('RN01 filamento suficiente para peça + desperdício', () => {
  it('bloqueia quando o carretel não tem as gramas da peça', () => {
    const c = cenario()
    c.plaPreto.pesoRestanteG = 40
    expect(() => c.iniciar()).toThrow(FilamentoInsuficienteError)
    expect(c.trabalho.status).toBe(StatusTrabalho.NA_FILA)
  })

  it('soma a purga da multicor: 10 g + (4 trocas x 3 g)/2 cores = 16 g no preto', () => {
    const c = cenario()
    const pedido = c.pedido
    const item = pedido.adicionarItem(c.pecaBicolor, 1)
    const t = new TrabalhoImpressao({ pedidoId: pedido.id, itemId: item.id, pecaId: c.pecaBicolor.id })
    c.plaPreto.pesoRestanteG = 15
    const carreteis = [{ cor: 'Preto', filamento: c.plaPreto }, { cor: 'Branco', filamento: c.plaBranco }]
    const ctx = { usuario: c.operador, impressora: c.multi, peca: c.pecaBicolor, pedido, carreteis, agora: AGORA }
    expect(() => t.iniciar(ctx)).toThrow(FilamentoInsuficienteError)
    c.plaPreto.pesoRestanteG = 16
    t.iniciar(ctx)
    expect(t.alocacoes.map((a) => a.gramasPrevistas)).toEqual([16, 11])
  })
})

describe('RN02 compatibilidade com a impressora', () => {
  it('PETG exige bico que alcance a temperatura', () => {
    const c = cenario()
    const fraca = new ImpressoraMonocromatica({ ...c.mono.toJSON(), id: undefined, tempMaxBico: 220 } as any)
    expect(() => c.petgSeco.validarUso(fraca, AGORA)).toThrow(MaterialIncompativelError)
    expect(() => c.petgSeco.validarUso(c.multi, AGORA)).not.toThrow()
  })

  it('TPU exige extrusora direta', () => {
    const c = cenario()
    expect(() => c.tpu.validarUso(c.mono, AGORA)).toThrow(MaterialIncompativelError)
    expect(() => c.tpu.validarUso(c.multi, AGORA)).not.toThrow()
  })

  it('carretel de outro material ou outra cor é recusado', () => {
    const c = cenario()
    const ctx = { usuario: c.operador, impressora: c.mono, peca: c.pecaPla, pedido: c.pedido, agora: AGORA }
    expect(() => c.trabalho.iniciar({ ...ctx, carreteis: [{ cor: 'Preto', filamento: c.petgSeco }] })).toThrow(MaterialIncompativelError)
    expect(() => c.trabalho.iniciar({ ...ctx, carreteis: [{ cor: 'Preto', filamento: c.plaBranco }] })).toThrow(MaterialIncompativelError)
  })
})

describe('RN03 umidade', () => {
  it('PETG sem secagem ou com secagem vencida lança FilamentoUmidoError', () => {
    const c = cenario()
    const nunca = new FilamentoPETG({ ...(c.petgSeco.toJSON() as any), id: undefined, ultimaSecagem: null })
    expect(() => nunca.validarUso(c.multi, AGORA)).toThrow(FilamentoUmidoError)
    const vencido = new FilamentoPETG({ ...(c.petgSeco.toJSON() as any), id: undefined, ultimaSecagem: horasAtras(100) })
    expect(() => vencido.validarUso(c.multi, AGORA)).toThrow(FilamentoUmidoError)
    vencido.registrarSecagem(AGORA)
    expect(() => vencido.validarUso(c.multi, AGORA)).not.toThrow()
  })

  it('TPU exige secagem recente', () => {
    const c = cenario()
    const velho = new FilamentoTPU({ ...(c.tpu.toJSON() as any), id: undefined, ultimaSecagem: horasAtras(60) })
    expect(() => velho.validarUso(c.multi, AGORA)).toThrow(FilamentoUmidoError)
  })

  it('PLA aberto há mais dias que o limite bloqueia até registrar secagem', () => {
    const c = cenario()
    const pla = new FilamentoPLA({ ...(c.plaPreto.toJSON() as any), id: undefined, abertoEm: horasAtras(24 * 40) })
    expect(() => pla.validarUso(c.mono, AGORA)).toThrow(FilamentoUmidoError)
    pla.registrarSecagem(AGORA)
    expect(() => pla.validarUso(c.mono, AGORA)).not.toThrow()
  })
})

describe('RN04 limite de horas de manutenção', () => {
  it('bloqueia trabalho novo e libera após Manutencao.aplicar()', () => {
    const c = cenario()
    c.mono.registrarHoras(100)
    expect(() => c.iniciar()).toThrow(ManutencaoPendenteError)
    const m = new Manutencao({ impressoraId: c.mono.id, tipo: TipoManutencao.PREVENTIVA, responsavel: 'Admin' })
    m.aplicar(c.mono, AGORA)
    expect(m.horasNoMomento).toBe(100)
    expect(c.mono.horasDesdeManutencao).toBe(0)
    expect(() => c.iniciar()).not.toThrow()
  })

  it('impressora que passa do limite durante o trabalho fica EM_MANUTENCAO ao liberar', () => {
    const c = cenario()
    c.mono.registrarHoras(99.5)
    c.iniciar()
    c.trabalho.concluirImpressao(c.operador, c.mono, [c.plaPreto], AGORA)
    expect(c.mono.status).toBe(StatusImpressora.EM_MANUTENCAO)
  })
})

describe('RN05 um trabalho por vez', () => {
  it('segunda tentativa de iniciar na mesma impressora lança ImpressoraIndisponivelError', () => {
    const c = cenario()
    c.iniciar()
    const outro = new TrabalhoImpressao({ pedidoId: c.pedido.id, itemId: c.item.id, pecaId: c.pecaPla.id })
    expect(() => c.iniciar(outro)).toThrow(ImpressoraIndisponivelError)
  })
})

describe('RN06 multicor', () => {
  it('monocromática recusa peça de 2 cores e multicor recusa mais cores que slots', () => {
    const c = cenario()
    expect(c.mono.aceita(c.pecaBicolor)).toBe(false)
    expect(c.multi.aceita(c.pecaBicolor)).toBe(true)
    const cincoCores = new Peca({
      nome: 'Arco-íris', dimensoes: { x: 10, y: 10, z: 10 }, tempoBaseMin: 10, materialExigido: Material.PLA,
      gramasPorCor: ['a', 'b', 'c', 'd', 'e'].map((cor) => ({ cor, gramas: 1 })), precoCentavos: 100,
    })
    expect(() => c.multi.garantirAceite(cincoCores)).toThrow(PecaIncompativelError)
  })

  it('estimativa: multicor soma as trocas e TPU multiplica o tempo', () => {
    const c = cenario()
    expect(c.multi.estimarTempo(c.pecaBicolor, [c.plaPreto])).toBe(30 + 4)
    expect(c.mono.estimarTempo(c.pecaPla, [c.plaPreto])).toBe(60 + 5)
    expect(c.multi.estimarTempo(c.pecaPla, [c.tpu])).toBe(120 + 0)
  })
})

describe('RN07 volume de impressão', () => {
  it('peça maior que o volume é recusada, mas pode ser girada', () => {
    const c = cenario()
    const grande = new Peca({
      nome: 'Grande', dimensoes: { x: 300, y: 10, z: 10 }, tempoBaseMin: 10, materialExigido: Material.PLA,
      gramasPorCor: [{ cor: 'Preto', gramas: 10 }], precoCentavos: 100,
    })
    expect(c.mono.aceita(grande)).toBe(false)
    const deitada = new Peca({ ...grande.toJSON(), id: undefined, dimensoes: { x: 10, y: 10, z: 240 } } as any)
    expect(c.mono.aceita(deitada)).toBe(true)
  })
})

describe('RN08 transições de estado do trabalho', () => {
  it('caminho normal: NA_FILA → IMPRIMINDO → POS_PROCESSAMENTO → CONCLUIDO', () => {
    const c = cenario()
    c.iniciar()
    expect(c.trabalho.status).toBe(StatusTrabalho.IMPRIMINDO)
    expect(c.mono.status).toBe(StatusImpressora.IMPRIMINDO)
    c.trabalho.concluirImpressao(c.operador, c.mono, [c.plaPreto], AGORA)
    expect(c.trabalho.status).toBe(StatusTrabalho.POS_PROCESSAMENTO)
    expect(c.plaPreto.pesoRestanteG).toBe(950)
    expect(c.mono.horasDesdeManutencao).toBeCloseTo(65 / 60, 2)
    expect(c.mono.status).toBe(StatusImpressora.DISPONIVEL)
    c.trabalho.finalizar(c.operador, c.pedido, AGORA)
    expect(c.trabalho.status).toBe(StatusTrabalho.CONCLUIDO)
    expect(c.item.concluidas).toBe(1)
  })

  it('saltos fora do diagrama lançam TransicaoInvalidaError', () => {
    const c = cenario()
    expect(() => c.trabalho.concluirImpressao(c.operador, c.mono, [], AGORA)).toThrow(TransicaoInvalidaError)
    expect(() => c.trabalho.finalizar(c.operador, c.pedido)).toThrow(TransicaoInvalidaError)
    expect(() => c.trabalho.falhar(c.operador, MotivoFalha.OUTRO, 10, { filamentos: [], pedido: c.pedido })).toThrow(TransicaoInvalidaError)
    expect(() => c.trabalho.reenfileirar(c.operador)).toThrow(TransicaoInvalidaError)
    c.iniciar()
    expect(() => c.iniciar()).toThrow(TransicaoInvalidaError)
    c.trabalho.concluirImpressao(c.operador, c.mono, [c.plaPreto], AGORA)
    expect(() => c.trabalho.cancelar(c.admin)).toThrow(TransicaoInvalidaError)
    c.trabalho.finalizar(c.operador, c.pedido)
    expect(() => c.trabalho.cancelar(c.admin)).toThrow(TransicaoInvalidaError)
  })

  it('pedido também só aceita transições previstas', () => {
    const c = cenario()
    expect(() => c.pedido.entregar()).toThrow(TransicaoInvalidaError)
  })
})

describe('RN09 falha', () => {
  it('debita o proporcional ao progresso, gera RegistroFalha e permite reenfileirar', () => {
    const c = cenario()
    c.iniciar()
    const reg = c.trabalho.falhar(c.operador, MotivoFalha.DESCOLOU_DA_MESA, 40, {
      impressora: c.mono, filamentos: [c.plaPreto], pedido: c.pedido, agora: AGORA,
    })
    expect(c.trabalho.status).toBe(StatusTrabalho.FALHOU)
    expect(reg.gramasPerdidas).toBe(20)
    expect(reg.custoPerdido()).toBe(200)
    expect(c.plaPreto.pesoRestanteG).toBe(980)
    expect(c.mono.status).toBe(StatusImpressora.DISPONIVEL)
    c.trabalho.reenfileirar(c.operador)
    expect(c.trabalho.status).toBe(StatusTrabalho.NA_FILA)
    expect(c.trabalho.tentativa).toBe(2)
  })

  it('falha na inspeção (pós-processamento) perde a peça inteira', () => {
    const c = cenario()
    c.iniciar()
    c.trabalho.concluirImpressao(c.operador, c.mono, [c.plaPreto], AGORA)
    const reg = c.trabalho.falhar(c.operador, MotivoFalha.REPROVADA_NA_INSPECAO, 0, { filamentos: [c.plaPreto], pedido: c.pedido })
    expect(reg.progressoPct).toBe(100)
    expect(reg.gramasPerdidas).toBe(50)
  })
})

describe('RN10 terceira falha', () => {
  it('cancela o trabalho, sinaliza o pedido e bloqueia reenfileirar', () => {
    const c = cenario()
    for (let i = 1; i <= 3; i++) {
      c.iniciar()
      c.trabalho.falhar(c.operador, MotivoFalha.ENTUPIMENTO, 10, { impressora: c.mono, filamentos: [c.plaPreto], pedido: c.pedido })
      if (i < 3) c.trabalho.reenfileirar(c.operador)
    }
    expect(c.trabalho.status).toBe(StatusTrabalho.CANCELADO)
    expect(c.pedido.precisaRevisao).toBe(true)
    expect(() => c.trabalho.reenfileirar(c.operador)).toThrow('não pode voltar para a fila')
  })
})

describe('RN11 progresso do pedido', () => {
  it('primeiro trabalho põe EM_PRODUCAO e o último concluído põe PRONTO', () => {
    const c = cenario()
    expect(c.pedido.status).toBe(StatusPedido.ABERTO)
    c.iniciar()
    expect(c.pedido.status).toBe(StatusPedido.EM_PRODUCAO)
    c.trabalho.concluirImpressao(c.operador, c.mono, [c.plaPreto], AGORA)
    c.trabalho.finalizar(c.operador, c.pedido)
    expect(c.pedido.status).toBe(StatusPedido.EM_PRODUCAO)
    const t2 = new TrabalhoImpressao({ pedidoId: c.pedido.id, itemId: c.item.id, pecaId: c.pecaPla.id })
    c.iniciar(t2)
    t2.concluirImpressao(c.operador, c.mono, [c.plaPreto], AGORA)
    t2.finalizar(c.operador, c.pedido)
    expect(c.pedido.status).toBe(StatusPedido.PRONTO)
    c.pedido.entregar()
    expect(c.pedido.status).toBe(StatusPedido.ENTREGUE)
  })
})

describe('RN12 cancelamento em cascata', () => {
  it('cancela os trabalhos na fila junto com o pedido', () => {
    const c = cenario()
    const t2 = new TrabalhoImpressao({ pedidoId: c.pedido.id, itemId: c.item.id, pecaId: c.pecaPla.id })
    c.pedido.cancelar(c.operador, [c.trabalho, t2], () => c.mono)
    expect(c.pedido.status).toBe(StatusPedido.CANCELADO)
    expect([c.trabalho.status, t2.status]).toEqual([StatusTrabalho.CANCELADO, StatusTrabalho.CANCELADO])
  })

  it('com trabalho imprimindo, só Administrador cancela e a impressora é liberada', () => {
    const c = cenario()
    c.iniciar()
    expect(() => c.pedido.cancelar(c.operador, [c.trabalho], () => c.mono)).toThrow(AcessoNegadoError)
    expect(c.trabalho.status).toBe(StatusTrabalho.IMPRIMINDO)
    c.pedido.cancelar(c.admin, [c.trabalho], () => c.mono)
    expect(c.trabalho.status).toBe(StatusTrabalho.CANCELADO)
    expect(c.mono.status).toBe(StatusImpressora.DISPONIVEL)
  })

  it('cancelar trabalho imprimindo direto também é só do Administrador', () => {
    const c = cenario()
    c.iniciar()
    expect(() => c.trabalho.cancelar(c.operador, c.mono)).toThrow(AcessoNegadoError)
    c.trabalho.cancelar(c.admin, c.mono)
    expect(c.trabalho.status).toBe(StatusTrabalho.CANCELADO)
  })
})

describe('RN14 operador só nas impressoras atribuídas', () => {
  it('operador sem atribuição recebe AcessoNegadoError; administrador pode tudo', () => {
    const c = cenario()
    c.operador.atribuirImpressoras([c.multi.id])
    expect(() => c.iniciar()).toThrow(AcessoNegadoError)
    expect(() => c.iniciar(c.trabalho, c.admin)).not.toThrow()
  })
})

describe('RN15 desconto', () => {
  it('operador não aplica, admin até o limite, e pedido em produção não aceita desconto nem itens', () => {
    const c = cenario()
    expect(() => c.pedido.aplicarDesconto(5, c.operador)).toThrow(DescontoNaoAutorizadoError)
    expect(() => c.pedido.aplicarDesconto(25, c.admin)).toThrow(DescontoNaoAutorizadoError)
    c.pedido.aplicarDesconto(10, c.admin)
    expect(c.pedido.total()).toBe(5400)
    c.iniciar()
    expect(() => c.pedido.aplicarDesconto(5, c.admin)).toThrow(DescontoNaoAutorizadoError)
    expect(() => c.pedido.adicionarItem(c.pecaBicolor, 1)).toThrow(TransicaoInvalidaError)
  })
})

describe('Usuário', () => {
  it('autentica com a senha certa e recusa usuário inativo', () => {
    const c = cenario()
    expect(() => c.operador.autenticar('senha123')).not.toThrow()
    expect(() => c.operador.autenticar('errada')).toThrow(CredenciaisInvalidasError)
    c.operador.ativo = false
    expect(() => c.operador.autenticar('senha123')).toThrow(CredenciaisInvalidasError)
  })
})

describe('Reidratação (toJSON/fromJSON mantém o polimorfismo)', () => {
  it('subclasses voltam como subclasses', async () => {
    const { Impressora, Filamento, Usuario } = await import('../src/domain/index.js')
    const c = cenario()
    expect(Impressora.fromJSON(JSON.parse(JSON.stringify(c.multi))).calcularDesperdicio(c.pecaBicolor)).toBe(12)
    expect(Filamento.fromJSON(JSON.parse(JSON.stringify(c.tpu))).fatorTempo()).toBe(2)
    expect(Usuario.fromJSON(JSON.parse(JSON.stringify(c.operador))).podeOperar(c.mono)).toBe(true)
  })
})

describe('Login por nome de usuário', () => {
  it('aceita e-mail ou usuário simples e recusa texto com espaço', async () => {
    const { Usuario } = await import('../src/domain/index.js')
    expect(Usuario.normalizarEmail('Professor')).toBe('professor')
    expect(Usuario.normalizarEmail('a@b.com')).toBe('a@b.com')
    expect(() => Usuario.normalizarEmail('nome com espaço')).toThrow()
  })
})
