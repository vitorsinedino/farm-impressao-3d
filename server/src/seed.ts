import {
  Administrador,
  Cliente,
  FilamentoPETG,
  FilamentoPLA,
  ImpressoraMonocromatica,
  ImpressoraMulticor,
  Material,
  MotivoFalha,
  Operador,
  Peca,
  StatusImpressora,
  StatusTrabalho,
  Turno,
  Usuario,
  Impressora,
  TrabalhoImpressao,
  type Filamento,
} from './domain/index.js'
import type { Repositorios } from './repositories/index.js'
import type { Servicos } from './services/index.js'

export const DEMO_ADMIN = { email: 'admin@farm3d.dev', senha: 'admin123' }
export const DEMO_OPERADOR = { email: 'operador@farm3d.dev', senha: 'operador123' }

const dias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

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

export const MODELOS = {
  KOBRA_X: 'Anycubic Kobra X',
  A1_AMS: 'Bambu Lab A1 + AMS lite',
  A1_MINI: 'Bambu Lab A1 mini',
  CREATOR_5: 'Flashforge Creator 5',
}

/** Frota real da farm: 14 Kobra X, 5 A1 com AMS lite, 4 A1 mini e 2 Creator 5. */
export function criarFrota(): Impressora[] {
  const frota: Impressora[] = []
  const dois = (n: number) => String(n).padStart(2, '0')
  for (let i = 1; i <= 14; i++) {
    frota.push(new ImpressoraMulticor({
      nome: `KX-${dois(i)}`, modelo: MODELOS.KOBRA_X, volume: { x: 260, y: 260, z: 260 }, tempMaxBico: 300,
      extrusoraDireta: true, limiteHorasManutencao: 500, numeroSlots: 4, purgaPorTrocaG: 6,
    }))
  }
  for (let i = 1; i <= 5; i++) {
    frota.push(new ImpressoraMulticor({
      nome: `A1-${dois(i)}`, modelo: MODELOS.A1_AMS, volume: { x: 256, y: 256, z: 256 }, tempMaxBico: 300,
      extrusoraDireta: true, limiteHorasManutencao: 500, numeroSlots: 4, purgaPorTrocaG: 8,
    }))
  }
  for (let i = 1; i <= 4; i++) {
    frota.push(new ImpressoraMonocromatica({
      nome: `M-${dois(i)}`, modelo: MODELOS.A1_MINI, volume: { x: 180, y: 180, z: 180 }, tempMaxBico: 300,
      extrusoraDireta: true, limiteHorasManutencao: 500, tempoTrocaManualMin: 5,
    }))
  }
  for (let i = 1; i <= 2; i++) {
    frota.push(new ImpressoraMulticor({
      nome: `C5-${dois(i)}`, modelo: MODELOS.CREATOR_5, volume: { x: 256, y: 256, z: 256 }, tempMaxBico: 320,
      extrusoraDireta: true, limiteHorasManutencao: 500, numeroSlots: 4, purgaPorTrocaG: 0,
    }))
  }
  return frota
}

/** Horas desde a manutenção para a demonstração (algumas perto do limite de 500 h). */
const HORAS: Record<string, number> = {
  'KX-01': 312, 'KX-02': 88, 'KX-03': 455, 'KX-04': 120, 'KX-05': 204, 'KX-06': 37, 'KX-07': 260,
  'KX-08': 301, 'KX-09': 149, 'KX-10': 500, 'KX-11': 503, 'KX-12': 66, 'KX-13': 410, 'KX-14': 190,
  'A1-01': 233, 'A1-02': 75, 'A1-03': 118, 'A1-04': 342, 'A1-05': 498,
  'M-01': 54, 'M-02': 140, 'M-03': 97, 'M-04': 611, 'C5-01': 28, 'C5-02': 31,
}

/** Frota e dados de demonstração para a apresentação. Só roda com a base vazia. */
export function semearDemo(r: Repositorios, sv: Servicos): void {
  if (!r.usuarios.vazio()) return
  const demo = process.env.SEED_DEMO !== 'false'
  console.log(`[seed] criando a frota, o estoque${demo ? ' e os dados de demonstração' : ''}`)

  // Na demonstração as máquinas já têm horas de uso; o estado inicial entra pelo fromJSON, como numa carga do arquivo
  const situacao = (nome: string) =>
    nome === 'KX-10' || nome === 'A1-05' ? StatusImpressora.EM_MANUTENCAO : nome === 'M-04' ? StatusImpressora.DESATIVADA : StatusImpressora.DISPONIVEL
  const frota = criarFrota().map((i) =>
    demo ? Impressora.fromJSON({ ...i.toJSON(), horasDesdeManutencao: HORAS[i.nome] ?? 0, status: situacao(i.nome) }) : i,
  )
  r.impressoras.salvar(...frota)
  const imp = (nome: string) => frota.find((i) => i.nome === nome)!

  const admin = new Administrador({
    nome: 'Ana Admin', email: DEMO_ADMIN.email, senhaHash: Usuario.gerarHash(DEMO_ADMIN.senha), limiteDescontoPct: 15,
  })
  const operador = new Operador({
    nome: 'Otávio Operador', email: DEMO_OPERADOR.email, senhaHash: Usuario.gerarHash(DEMO_OPERADOR.senha),
    turno: Turno.MANHA,
    impressorasAtribuidas: frota.filter((i) => /^(KX-0[1-7]|A1-|M-0[1-3])/.test(i.nome)).map((i) => i.id),
  })
  r.usuarios.salvar(admin, operador)

  const estoque = criarEstoque()
  r.filamentos.salvar(...estoque)
  if (process.env.SEED_DEMO === 'false') return

  /** Pega o primeiro carretel da cor, marca como aberto e, se for PETG, como seco há pouco. */
  const usados = new Set<string>()
  const carretel = (material: Material, cor: string) => {
    const f = estoque.find((x) => x.material === material && x.cor === cor && !usados.has(x.id))!
    usados.add(f.id)
    f.abrir(new Date(Date.now() - 2 * 86_400_000))
    if (material === Material.PETG) f.registrarSecagem(new Date(Date.now() - 6 * 3_600_000))
    r.filamentos.salvar(f)
    return f
  }
  const f = {
    vermelho: carretel(Material.PLA, 'Vermelho'),
    amarelo: carretel(Material.PLA, 'Amarelo'),
    azul: carretel(Material.PLA, 'Azul'),
    verde: carretel(Material.PLA, 'Verde'),
    dourado: carretel(Material.PLA, 'Dourado'),
    prata: carretel(Material.PLA, 'Prata'),
    bege: carretel(Material.PLA, 'Bege'),
    laranja: carretel(Material.PLA, 'Laranja'),
    laranjaB: carretel(Material.PLA, 'Laranja'),
    bombeiro: carretel(Material.PLA, 'Vermelho bombeiro'),
    marrom: carretel(Material.PLA, 'Marrom'),
    petgPreto: carretel(Material.PETG, 'Preto'),
    petgLaranja: carretel(Material.PETG, 'Laranja'),
    petgBranco: carretel(Material.PETG, 'Branco'),
  }

  const peca = (nome: string, mat: Material, dim: [number, number, number], min: number, cores: [string, number][], trocas: number, preco: number) =>
    new Peca({
      nome, dimensoes: { x: dim[0], y: dim[1], z: dim[2] }, tempoBaseMin: min, materialExigido: mat,
      gramasPorCor: cores.map(([cor, gramas]) => ({ cor, gramas })), trocasDeCor: trocas, precoCentavos: preco,
    })
  const p = {
    polvo: peca('Polvo articulado', Material.PLA, [120, 80, 40], 150, [['Vermelho', 40], ['Amarelo', 30], ['Azul', 25]], 6, 3500),
    dragao: peca('Dragão flexi', Material.PLA, [200, 60, 30], 220, [['Verde', 50], ['Dourado', 20], ['Amarelo', 10], ['Vermelho', 10]], 9, 5500),
    suporte: peca('Suporte de headset', Material.PETG, [180, 95, 210], 250, [['Preto', 142], ['Laranja', 38]], 12, 7000),
    tubarao: peca('Tubarão flexi', Material.PLA, [160, 50, 30], 120, [['Azul', 45], ['Prata', 15]], 4, 3000),
    organizador: peca('Organizador de gaveta', Material.PLA, [200, 120, 60], 210, [['Bege', 110]], 0, 4500),
    vaso: peca('Vaso voronoi', Material.PETG, [150, 150, 200], 300, [['Laranja', 95]], 0, 6500),
    chaveiro: peca('Chaveiro letreiro', Material.PLA, [60, 20, 4], 20, [['Laranja', 8]], 0, 900),
    caranguejo: peca('Caranguejo articulado', Material.PLA, [140, 100, 30], 130, [['Vermelho bombeiro', 35], ['Marrom', 10]], 3, 3200),
    engrenagem: peca('Engrenagem PETG', Material.PETG, [60, 60, 20], 90, [['Cinza', 40]], 0, 3500),
    porta: peca('Porta-lápis', Material.PETG, [90, 90, 110], 140, [['Branco', 70]], 0, 2800),
  }
  r.pecas.salvar(...Object.values(p))

  const c = {
    tramas: new Cliente({ nome: 'Estúdio Tramas', contato: 'contato@estudiotramas.example' }),
    atlantico: new Cliente({ nome: 'Colégio Atlântico', contato: 'compras@atlantico.example' }),
    mare: new Cliente({ nome: 'Loja Maré Alta', contato: '(84) 90000-0002' }),
    ana: new Cliente({ nome: 'Ana Beatriz Lima', contato: '(84) 90000-0003' }),
    geek: new Cliente({ nome: 'Loja Geek Natal', contato: 'contato@lojageek.example' }),
  }
  r.clientes.salvar(...Object.values(c))

  const pedido = (cliente: Cliente, prazoDias: number, itens: [Peca, number][]) =>
    sv.pedidos.criar(admin, { clienteId: cliente.id, prazo: dias(prazoDias), itens: itens.map(([pc, quantidade]) => ({ pecaId: pc.id, quantidade })) })
  const proximo = (pd: { id: string }, pc: Peca) =>
    r.trabalhos
      .listar()
      .filter((t) => t.pedidoId === pd.id && t.pecaId === pc.id && t.status === StatusTrabalho.NA_FILA)
      .sort((a, b) => a.numero - b.numero)[0]
  /** Inicia o próximo trabalho da peça e recua o início para mostrar o progresso. */
  const iniciar = (pd: { id: string }, pc: Peca, impressora: string, carreteis: Filamento[], pct = 0) => {
    const t = proximo(pd, pc)
    sv.trabalhos.iniciar(admin, t.id, {
      impressoraId: imp(impressora).id,
      carreteis: pc.gramasPorCor.map((g, i) => ({ cor: g.cor, filamentoId: carreteis[i].id })),
    })
    if (pct > 0) {
      const salvo = r.trabalhos.buscar(t.id)
      const inicio = new Date(Date.now() - (salvo.tempoEstimadoMin ?? 0) * (pct / 100) * 60_000).toISOString()
      r.trabalhos.salvar(TrabalhoImpressao.fromJSON({ ...salvo.toJSON(), inicio }))
    }
    return t
  }
  const restaurarHoras = (...nomes: string[]) => {
    const lista = nomes.map((nome) => Impressora.fromJSON({ ...r.impressoras.buscar(imp(nome).id).toJSON(), horasDesdeManutencao: HORAS[nome] }))
    r.impressoras.salvar(...lista)
  }

  // Histórico: pedido entregue com uma falha no caminho
  const antigo = pedido(c.geek, -3, [[p.organizador, 1]])
  sv.pedidos.gerarTrabalhos(admin, antigo.id)
  const t0 = iniciar(antigo, p.organizador, 'KX-09', [f.bege])
  sv.trabalhos.falhar(admin, t0.id, { motivo: MotivoFalha.DESCOLOU_DA_MESA, progressoPct: 35 })
  sv.trabalhos.reenfileirar(admin, t0.id)
  iniciar(antigo, p.organizador, 'KX-09', [f.bege])
  sv.trabalhos.concluirImpressao(admin, t0.id)
  sv.trabalhos.finalizar(admin, t0.id)
  sv.pedidos.entregar(admin, antigo.id)

  // Pedidos em andamento
  const tramas = pedido(c.tramas, 1, [[p.organizador, 4]])
  const atlantico = pedido(c.atlantico, 2, [[p.suporte, 6], [p.engrenagem, 2]])
  const mare = pedido(c.mare, 3, [[p.polvo, 8], [p.dragao, 6]])
  const ana = pedido(c.ana, 4, [[p.tubarao, 4], [p.caranguejo, 3]])
  const chaveiros = pedido(c.mare, 7, [[p.chaveiro, 12]])
  const portas = pedido(c.tramas, 8, [[p.porta, 4]])
  pedido(c.atlantico, 9, [[p.vaso, 2]])
  for (const pd of [tramas, atlantico, mare, ana, chaveiros, portas]) sv.pedidos.gerarTrabalhos(admin, pd.id)

  // Terceira falha: trabalho cancelado e pedido sinalizado para revisão (RN10)
  const tub = proximo(ana, p.tubarao)
  for (let i = 1; i <= 3; i++) {
    iniciar(ana, p.tubarao, 'KX-06', [f.azul, f.prata])
    sv.trabalhos.falhar(admin, tub.id, { motivo: i === 2 ? MotivoFalha.ENTUPIMENTO : MotivoFalha.DESCOLOU_DA_MESA, progressoPct: 15 + i * 5 })
    if (i < 3) sv.trabalhos.reenfileirar(admin, tub.id)
  }

  // Um trabalho que falhou e espera reenfileirar
  const dragaoFalho = iniciar(mare, p.dragao, 'A1-02', [f.verde, f.dourado, f.amarelo, f.vermelho])
  sv.trabalhos.falhar(admin, dragaoFalho.id, { motivo: MotivoFalha.DESCOLOU_DA_MESA, progressoPct: 42 })

  // Um em pós-processamento, esperando a inspeção
  const pos = iniciar(tramas, p.organizador, 'KX-04', [f.bege])
  sv.trabalhos.concluirImpressao(admin, pos.id)
  restaurarHoras('KX-09', 'KX-06', 'A1-02', 'KX-04')

  // Imprimindo agora, em pontos diferentes do progresso
  iniciar(tramas, p.organizador, 'KX-07', [f.bege], 88)
  iniciar(atlantico, p.suporte, 'KX-03', [f.petgPreto, f.petgLaranja], 58)
  iniciar(atlantico, p.suporte, 'C5-01', [f.petgPreto, f.petgLaranja], 51)
  iniciar(mare, p.polvo, 'KX-01', [f.vermelho, f.amarelo, f.azul], 70)
  iniciar(mare, p.polvo, 'KX-08', [f.vermelho, f.amarelo, f.azul], 59)
  iniciar(mare, p.polvo, 'A1-03', [f.vermelho, f.amarelo, f.azul], 40)
  iniciar(mare, p.dragao, 'KX-02', [f.verde, f.dourado, f.amarelo, f.vermelho], 35)
  iniciar(mare, p.dragao, 'KX-13', [f.verde, f.dourado, f.amarelo, f.vermelho], 81)
  iniciar(ana, p.tubarao, 'KX-06', [f.azul, f.prata], 29)
  iniciar(ana, p.tubarao, 'A1-04', [f.azul, f.prata], 93)
  iniciar(ana, p.caranguejo, 'KX-14', [f.bombeiro, f.marrom], 22)
  iniciar(chaveiros, p.chaveiro, 'KX-12', [f.laranja], 46)
  iniciar(chaveiros, p.chaveiro, 'M-01', [f.laranja], 75)
  iniciar(chaveiros, p.chaveiro, 'M-03', [f.laranjaB], 33)
  iniciar(portas, p.porta, 'A1-01', [f.petgBranco], 64)
}

/**
 * Estoque real de filamento, um carretel de 1 kg por linha. Marca e custo por kg
 * vêm do histórico de compras; carretel fechado começa sem data de abertura
 * e PETG começa sem secagem registrada.
 */
const ESTOQUE_PLA: [string, number, string, number][] = [
  ['Verde', 5, 'Voolt3D', 10965],
  ['Verde oliva', 2, 'Nacional', 10965],
  ['Vermelho', 5, 'Nacional', 10965],
  ['Vermelho bombeiro', 5, 'Nacional', 10965],
  ['Prata', 5, 'Sunlu Silk', 11900],
  ['Azul', 3, 'Voolt3D Silk', 11990],
  ['Amarelo', 10, 'Nacional', 10965],
  ['Laranja', 10, 'Sunlu', 10925],
  ['Bege', 5, 'Voolt3D Velvet', 12790],
  ['Dourado', 3, 'Sunlu Silk', 11900],
  ['Marrom', 3, 'Nacional', 10965],
]
const ESTOQUE_PETG: [string, number, string, number][] = [
  ['Laranja', 20, 'Genérico', 6630],
  ['Amarelo', 20, 'Premium', 5898],
  ['Verde', 10, 'Sufilanex', 6398],
  ['Branco', 20, 'Masterprint', 5990],
  ['Preto', 10, 'Print Pulse', 5690],
  ['Cinza', 10, 'Print Pulse', 5690],
  ['Marrom', 10, 'Genérico', 8029],
  ['Caucasiano', 10, 'Masterprint Skin', 7628],
]

export function criarEstoque(): Filamento[] {
  let numero = 1
  const lista: Filamento[] = []
  for (const [cor, qtd, marca, custo] of ESTOQUE_PLA) {
    for (let i = 0; i < qtd; i++) {
      lista.push(new FilamentoPLA({ numero: numero++, marca, cor, pesoRestanteG: 1000, custoKgCentavos: custo, diasMaxAberto: 60 }))
    }
  }
  for (const [cor, qtd, marca, custo] of ESTOQUE_PETG) {
    for (let i = 0; i < qtd; i++) {
      lista.push(new FilamentoPETG({ numero: numero++, marca, cor, pesoRestanteG: 1000, custoKgCentavos: custo, horasValidadeSecagem: 48, tempBicoMin: 230 }))
    }
  }
  return lista
}
