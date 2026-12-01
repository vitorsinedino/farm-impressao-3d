import {
  Acao,
  EntidadeEmUsoError,
  Impressora,
  Pedido,
  StatusPedido,
  TrabalhoImpressao,
  proximoNumero,
  type Usuario,
} from '../domain/index.js'
import type { Repositorios } from '../repositories/index.js'

/** Casos de uso de pedidos: F05, F08, F15, F16 e F17. */
export class PedidoService {
  constructor(private readonly r: Repositorios) {}

  criar(usuario: Usuario, dados: { clienteId: string; prazo: string; itens: { pecaId: string; quantidade: number }[] }): Pedido {
    usuario.garantir(Acao.GERENCIAR_PEDIDOS)
    const cliente = this.r.clientes.buscar(dados.clienteId)
    const pedido = new Pedido({ clienteId: cliente.id, prazo: dados.prazo, numero: proximoNumero(this.r.pedidos.listar(), 1001) })
    for (const i of dados.itens ?? []) pedido.adicionarItem(this.r.pecas.buscar(i.pecaId), i.quantidade)
    cliente.registrarPedido(pedido.id)
    this.r.pedidos.salvar(pedido)
    this.r.clientes.salvar(cliente)
    return pedido
  }

  atualizar(usuario: Usuario, id: string, dados: { prazo?: string }): Pedido {
    usuario.garantir(Acao.GERENCIAR_PEDIDOS)
    const atual = this.r.pedidos.buscar(id)
    const pedido = new Pedido({ ...atual.toJSON(), prazo: dados.prazo ?? atual.prazo })
    if (!pedido.estaAtivo()) throw new EntidadeEmUsoError(`Pedido ${pedido.status} não pode ser alterado`)
    this.r.pedidos.salvar(pedido)
    return pedido
  }

  adicionarItem(usuario: Usuario, id: string, dados: { pecaId: string; quantidade: number }): Pedido {
    usuario.garantir(Acao.GERENCIAR_PEDIDOS)
    const pedido = this.r.pedidos.buscar(id)
    pedido.adicionarItem(this.r.pecas.buscar(dados.pecaId), dados.quantidade)
    this.r.pedidos.salvar(pedido)
    return pedido
  }

  removerItem(usuario: Usuario, id: string, itemId: string): Pedido {
    usuario.garantir(Acao.GERENCIAR_PEDIDOS)
    const pedido = this.r.pedidos.buscar(id)
    const ativos = this.r.trabalhos.listar().filter((t) => t.itemId === itemId && t.estaAtivo()).length
    pedido.removerItem(itemId, ativos)
    this.r.pedidos.salvar(pedido)
    return pedido
  }

  /** RN16: pedido com trabalho vinculado só sai se já estiver encerrado. */
  remover(usuario: Usuario, id: string): void {
    usuario.garantir(Acao.GERENCIAR_PEDIDOS)
    const pedido = this.r.pedidos.buscar(id)
    const temTrabalho = this.r.trabalhos.listar().some((t) => t.pedidoId === id)
    if (pedido.estaAtivo() && (temTrabalho || pedido.status !== StatusPedido.ABERTO)) {
      throw new EntidadeEmUsoError('Pedido com trabalhos ou em produção não pode ser removido; cancele-o')
    }
    if (!pedido.estaAtivo() && this.r.trabalhos.listar().some((t) => t.pedidoId === id && t.estaAtivo())) {
      throw new EntidadeEmUsoError('Pedido tem trabalho ativo')
    }
    this.r.pedidos.remover(id)
  }

  /** F08: um trabalho por unidade pendente que ainda não tem trabalho em andamento. */
  gerarTrabalhos(usuario: Usuario, id: string): TrabalhoImpressao[] {
    usuario.garantir(Acao.GERAR_TRABALHOS)
    const pedido = this.r.pedidos.buscar(id)
    pedido.garantirPodeGerarTrabalhos()
    const trabalhos = this.r.trabalhos.listar()
    const novos: TrabalhoImpressao[] = []
    let numero = proximoNumero(trabalhos, 1)
    for (const item of pedido.itens) {
      const emAndamento = trabalhos.filter((t) => t.itemId === item.id && t.estaAtivo()).length
      for (let n = 0; n < item.quantidadeAGerar(emAndamento); n++) {
        novos.push(new TrabalhoImpressao({ numero: numero++, pedidoId: pedido.id, itemId: item.id, pecaId: item.pecaId }))
      }
    }
    if (novos.length) {
      pedido.marcarRevisado()
      this.r.trabalhos.salvar(...novos)
      this.r.pedidos.salvar(pedido)
    }
    return novos
  }

  /** F16 / RN15. */
  aplicarDesconto(usuario: Usuario, id: string, pct: number): Pedido {
    usuario.garantir(Acao.APLICAR_DESCONTO)
    const pedido = this.r.pedidos.buscar(id)
    pedido.aplicarDesconto(pct, usuario)
    this.r.pedidos.salvar(pedido)
    return pedido
  }

  /** F15 / RN12: cancela em cascata. */
  cancelar(usuario: Usuario, id: string): Pedido {
    const pedido = this.r.pedidos.buscar(id)
    const trabalhos = this.r.trabalhos.listar().filter((t) => t.pedidoId === id)
    const impressoras = new Map<string, Impressora>()
    pedido.cancelar(usuario, trabalhos, (impId) => {
      if (!impressoras.has(impId)) impressoras.set(impId, this.r.impressoras.buscar(impId))
      return impressoras.get(impId)!
    })
    if (impressoras.size) this.r.impressoras.salvar(...impressoras.values())
    if (trabalhos.length) this.r.trabalhos.salvar(...trabalhos)
    this.r.pedidos.salvar(pedido)
    return pedido
  }

  /** F17. */
  entregar(usuario: Usuario, id: string): Pedido {
    usuario.garantir(Acao.ENTREGAR_PEDIDO)
    const pedido = this.r.pedidos.buscar(id)
    pedido.entregar()
    this.r.pedidos.salvar(pedido)
    return pedido
  }

  /** Pedido com dados de leitura para a tela (cliente, totais, trabalhos). */
  detalhar(pedido: Pedido) {
    const cliente = this.r.clientes.buscarOuNulo(pedido.clienteId)
    const trabalhos = this.r.trabalhos.listar().filter((t) => t.pedidoId === pedido.id)
    return {
      ...pedido.toJSON(),
      clienteNome: cliente?.nome ?? '(removido)',
      clienteContato: cliente?.contato ?? '',
      subtotalCentavos: pedido.subtotal(),
      totalCentavos: pedido.total(),
      progressoPct: pedido.progressoPct(),
      trabalhos: trabalhos.map((t) => ({ id: t.id, numero: t.numero, itemId: t.itemId, status: t.status, tentativa: t.tentativa })),
    }
  }

  listar() {
    return this.r.pedidos
      .listar()
      .sort((a, b) => a.prazo.localeCompare(b.prazo))
      .map((p) => this.detalhar(p))
  }
}
