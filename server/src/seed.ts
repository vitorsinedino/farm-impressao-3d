import {
  Administrador,
  FilamentoPETG,
  FilamentoPLA,
  FilamentoTPU,
  ImpressoraMonocromatica,
  ImpressoraMulticor,
  Material,
  MotivoFalha,
  Operador,
  Peca,
  StatusImpressora,
  Turno,
  Usuario,
  Cliente,
} from './domain/index.js'
import type { Repositorios } from './repositories/index.js'
import type { Servicos } from './services/index.js'

export const DEMO_ADMIN = { email: 'admin@farm3d.dev', senha: 'admin123' }
export const DEMO_OPERADOR = { email: 'operador@farm3d.dev', senha: 'operador123' }

const dias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const horas = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString()

/** Garante o administrador definido por ADMIN_EMAIL e ADMIN_PASSWORD (não sobrescreve se já existir). */
export function garantirAdminInicial(r: Repositorios): void {
  const email = process.env.ADMIN_EMAIL
  const senha = process.env.ADMIN_PASSWORD
  if (!email || !senha) return
  const normalizado = Usuario.normalizarEmail(email)
  if (r.usuarios.listar().some((u) => u.email === normalizado)) return
  r.usuarios.salvar(
    new Administrador({
      nome: process.env.ADMIN_NOME ?? 'Administrador',
      email: normalizado,
      senhaHash: Usuario.gerarHash(senha),
      limiteDescontoPct: 50,
    }),
  )
  console.log(`[seed] administrador inicial ${normalizado} criado`)
}

/** Dados de demonstração para a apresentação. Só roda com a base vazia. */
export function semearDemo(r: Repositorios, sv: Servicos): void {
  if (!r.usuarios.vazio() || process.env.SEED_DEMO === 'false') return
  console.log('[seed] criando dados de demonstração')

  const ender1 = new ImpressoraMonocromatica({
    nome: 'Ender 3 #1', volume: { x: 220, y: 220, z: 250 }, tempMaxBico: 260, extrusoraDireta: false,
    limiteHorasManutencao: 300, horasDesdeManutencao: 120, tempoTrocaManualMin: 5,
  })
  const prusa = new ImpressoraMonocromatica({
    nome: 'Prusa MK4', volume: { x: 250, y: 210, z: 220 }, tempMaxBico: 290, extrusoraDireta: true,
    limiteHorasManutencao: 400, horasDesdeManutencao: 365, tempoTrocaManualMin: 3,
  })
  const bambu = new ImpressoraMulticor({
    nome: 'Bambu X1C + AMS', volume: { x: 256, y: 256, z: 256 }, tempMaxBico: 300, extrusoraDireta: true,
    limiteHorasManutencao: 500, horasDesdeManutencao: 80, numeroSlots: 4, purgaPorTrocaG: 2,
  })
  const ender2 = new ImpressoraMonocromatica({
    nome: 'Ender 3 #2', volume: { x: 220, y: 220, z: 250 }, tempMaxBico: 240, extrusoraDireta: false,
    limiteHorasManutencao: 300, horasDesdeManutencao: 301, tempoTrocaManualMin: 5, status: StatusImpressora.EM_MANUTENCAO,
  })
  r.impressoras.salvar(ender1, prusa, bambu, ender2)

  const admin = new Administrador({
    nome: 'Ana Admin', email: DEMO_ADMIN.email, senhaHash: Usuario.gerarHash(DEMO_ADMIN.senha), limiteDescontoPct: 15,
  })
  const operador = new Operador({
    nome: 'Otávio Operador', email: DEMO_OPERADOR.email, senhaHash: Usuario.gerarHash(DEMO_OPERADOR.senha),
    turno: Turno.MANHA, impressorasAtribuidas: [ender1.id, bambu.id],
  })
  r.usuarios.salvar(admin, operador)

  const plaPreto = new FilamentoPLA({ marca: 'Voolt3D', cor: 'Preto', pesoRestanteG: 1000, custoKgCentavos: 9900, diasMaxAberto: 30, abertoEm: dias(-5) })
  const plaBranco = new FilamentoPLA({ marca: 'Voolt3D', cor: 'Branco', pesoRestanteG: 850, custoKgCentavos: 9900, diasMaxAberto: 30, abertoEm: dias(-3) })
  const plaVermelho = new FilamentoPLA({ marca: '3D Fila', cor: 'Vermelho', pesoRestanteG: 180, custoKgCentavos: 10900, diasMaxAberto: 30, abertoEm: dias(-12) })
  const plaCinza = new FilamentoPLA({ marca: 'Sunlu', cor: 'Cinza', pesoRestanteG: 600, custoKgCentavos: 8900, diasMaxAberto: 30, abertoEm: dias(-45) })
  const petgAzul = new FilamentoPETG({ marca: '3D Fila', cor: 'Azul', pesoRestanteG: 1000, custoKgCentavos: 11900, horasValidadeSecagem: 72, tempBicoMin: 240 })
  const petgPreto = new FilamentoPETG({ marca: 'Voolt3D', cor: 'Preto', pesoRestanteG: 750, custoKgCentavos: 11900, horasValidadeSecagem: 72, tempBicoMin: 240, ultimaSecagem: horas(-10), abertoEm: dias(-2) })
  const tpuPreto = new FilamentoTPU({ marca: 'Sunlu', cor: 'Preto', pesoRestanteG: 500, custoKgCentavos: 18900, durezaShore: 95, fatorVelocidade: 2, ultimaSecagem: horas(-3) })
  r.filamentos.salvar(plaPreto, plaBranco, plaVermelho, plaCinza, petgAzul, petgPreto, tpuPreto)

  const suporte = new Peca({
    nome: 'Suporte de headset', dimensoes: { x: 120, y: 100, z: 150 }, tempoBaseMin: 180,
    materialExigido: Material.PLA, gramasPorCor: [{ cor: 'Preto', gramas: 85 }], precoCentavos: 4500,
  })
  const chaveiro = new Peca({
    nome: 'Chaveiro bicolor', dimensoes: { x: 50, y: 30, z: 4 }, tempoBaseMin: 25,
    materialExigido: Material.PLA, gramasPorCor: [{ cor: 'Preto', gramas: 6 }, { cor: 'Branco', gramas: 4 }], trocasDeCor: 6, precoCentavos: 1200,
  })
  const engrenagem = new Peca({
    nome: 'Engrenagem PETG', dimensoes: { x: 60, y: 60, z: 20 }, tempoBaseMin: 90,
    materialExigido: Material.PETG, gramasPorCor: [{ cor: 'Azul', gramas: 40 }], precoCentavos: 3500,
  })
  const capa = new Peca({
    nome: 'Capa flexível TPU', dimensoes: { x: 80, y: 160, z: 12 }, tempoBaseMin: 60,
    materialExigido: Material.TPU, gramasPorCor: [{ cor: 'Preto', gramas: 30 }], precoCentavos: 4000,
  })
  const vaso = new Peca({
    nome: 'Vaso decorativo', dimensoes: { x: 120, y: 120, z: 200 }, tempoBaseMin: 200,
    materialExigido: Material.PLA, gramasPorCor: [{ cor: 'Cinza', gramas: 120 }], precoCentavos: 6000,
  })
  const placa = new Peca({
    nome: 'Placa de sinalização grande', dimensoes: { x: 240, y: 240, z: 5 }, tempoBaseMin: 150,
    materialExigido: Material.PLA, gramasPorCor: [{ cor: 'Branco', gramas: 140 }, { cor: 'Preto', gramas: 20 }], trocasDeCor: 1, precoCentavos: 8000,
  })
  r.pecas.salvar(suporte, chaveiro, engrenagem, capa, vaso, placa)

  const geek = new Cliente({ nome: 'Loja Geek Natal', contato: 'contato@lojageek.example' })
  const atelie = new Cliente({ nome: 'Ateliê Casa Verde', contato: '(84) 90000-0001' })
  const robo = new Cliente({ nome: 'RoboEdu Escola de Robótica', contato: 'compras@roboedu.example' })
  r.clientes.salvar(geek, atelie, robo)

  // Histórico: um pedido já entregue, com uma falha no caminho, para os relatórios
  const antigo = sv.pedidos.criar(admin, { clienteId: geek.id, prazo: dias(-2), itens: [{ pecaId: suporte.id, quantidade: 1 }] })
  const [t0] = sv.pedidos.gerarTrabalhos(admin, antigo.id)
  const carretelPreto = [{ cor: 'Preto', filamentoId: plaPreto.id }]
  sv.trabalhos.iniciar(admin, t0.id, { impressoraId: ender1.id, carreteis: carretelPreto })
  sv.trabalhos.falhar(admin, t0.id, { motivo: MotivoFalha.DESCOLOU_DA_MESA, progressoPct: 30 })
  sv.trabalhos.reenfileirar(admin, t0.id)
  sv.trabalhos.iniciar(admin, t0.id, { impressoraId: ender1.id, carreteis: carretelPreto })
  sv.trabalhos.concluirImpressao(admin, t0.id)
  sv.trabalhos.finalizar(admin, t0.id)
  sv.pedidos.entregar(admin, antigo.id)

  // Pedidos em andamento para a apresentação
  const p1 = sv.pedidos.criar(admin, {
    clienteId: robo.id, prazo: dias(2),
    itens: [{ pecaId: engrenagem.id, quantidade: 2 }, { pecaId: capa.id, quantidade: 1 }],
  })
  sv.pedidos.gerarTrabalhos(admin, p1.id)

  const p2 = sv.pedidos.criar(admin, {
    clienteId: geek.id, prazo: dias(3),
    itens: [{ pecaId: suporte.id, quantidade: 2 }, { pecaId: chaveiro.id, quantidade: 3 }],
  })
  const trabalhosP2 = sv.pedidos.gerarTrabalhos(admin, p2.id)
  const chaveiroJob = trabalhosP2.find((t) => t.pecaId === chaveiro.id)!
  sv.trabalhos.iniciar(admin, chaveiroJob.id, {
    impressoraId: bambu.id,
    carreteis: [{ cor: 'Preto', filamentoId: plaPreto.id }, { cor: 'Branco', filamentoId: plaBranco.id }],
  })

  sv.pedidos.criar(admin, { clienteId: atelie.id, prazo: dias(7), itens: [{ pecaId: vaso.id, quantidade: 2 }] })
}
