import {
  Administrador,
  Cliente,
  FilamentoPETG,
  FilamentoPLA,
  FilamentoTPU,
  ImpressoraMonocromatica,
  ImpressoraMulticor,
  Material,
  Operador,
  Peca,
  Pedido,
  TrabalhoImpressao,
  Turno,
  Usuario,
} from '../src/domain/index.js'

export const AGORA = new Date('2026-12-01T12:00:00Z')
export const horasAtras = (h: number) => new Date(AGORA.getTime() - h * 3_600_000).toISOString()

const HASH = Usuario.gerarHash('senha123')

export function cenario() {
  const mono = new ImpressoraMonocromatica({
    nome: 'Ender Bowden',
    volume: { x: 220, y: 220, z: 250 },
    tempMaxBico: 240,
    extrusoraDireta: false,
    limiteHorasManutencao: 100,
    tempoTrocaManualMin: 5,
  })
  const multi = new ImpressoraMulticor({
    nome: 'Bambu Multicor',
    volume: { x: 256, y: 256, z: 256 },
    tempMaxBico: 300,
    extrusoraDireta: true,
    limiteHorasManutencao: 100,
    numeroSlots: 4,
    purgaPorTrocaG: 3,
  })
  const plaPreto = new FilamentoPLA({ marca: 'Voolt', cor: 'Preto', pesoRestanteG: 1000, custoKgCentavos: 10000, diasMaxAberto: 30 })
  const plaBranco = new FilamentoPLA({ marca: 'Voolt', cor: 'Branco', pesoRestanteG: 1000, custoKgCentavos: 10000, diasMaxAberto: 30 })
  const petgSeco = new FilamentoPETG({
    marca: '3DFila', cor: 'Azul', pesoRestanteG: 1000, custoKgCentavos: 12000,
    horasValidadeSecagem: 72, tempBicoMin: 235, ultimaSecagem: horasAtras(10),
  })
  const tpu = new FilamentoTPU({
    marca: 'Sunlu', cor: 'Vermelho', pesoRestanteG: 500, custoKgCentavos: 20000,
    durezaShore: 95, fatorVelocidade: 2, ultimaSecagem: horasAtras(2),
  })
  const pecaPla = new Peca({
    nome: 'Suporte', dimensoes: { x: 100, y: 50, z: 30 }, tempoBaseMin: 60,
    materialExigido: Material.PLA, gramasPorCor: [{ cor: 'Preto', gramas: 50 }], precoCentavos: 3000,
  })
  const pecaBicolor = new Peca({
    nome: 'Chaveiro', dimensoes: { x: 40, y: 40, z: 5 }, tempoBaseMin: 30,
    materialExigido: Material.PLA, gramasPorCor: [{ cor: 'Preto', gramas: 10 }, { cor: 'Branco', gramas: 5 }],
    trocasDeCor: 4, precoCentavos: 1500,
  })
  const admin = new Administrador({ nome: 'Admin', email: 'admin@x.com', senhaHash: HASH, limiteDescontoPct: 20 })
  const operador = new Operador({
    nome: 'Op', email: 'op@x.com', senhaHash: HASH, turno: Turno.MANHA, impressorasAtribuidas: [mono.id, multi.id],
  })
  const cliente = new Cliente({ nome: 'Cliente', contato: 'c@x.com' })
  const pedido = new Pedido({ clienteId: cliente.id, prazo: '2026-12-10' })
  const item = pedido.adicionarItem(pecaPla, 2)
  cliente.registrarPedido(pedido.id)
  const trabalho = new TrabalhoImpressao({ pedidoId: pedido.id, itemId: item.id, pecaId: pecaPla.id })

  const iniciar = (t = trabalho, usuario: Usuario = operador) =>
    t.iniciar({ usuario, impressora: mono, peca: pecaPla, pedido, carreteis: [{ cor: 'Preto', filamento: plaPreto }], agora: AGORA })

  return {
    mono, multi, plaPreto, plaBranco, petgSeco, tpu, pecaPla, pecaBicolor,
    admin, operador, cliente, pedido, item, trabalho, iniciar,
  }
}
