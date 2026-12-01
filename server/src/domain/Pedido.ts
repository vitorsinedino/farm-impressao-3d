import { Acao, StatusPedido, StatusTrabalho } from './enums.js'
import {
  AcessoNegadoError,
  DescontoNaoAutorizadoError,
  EntidadeEmUsoError,
  EntidadeNaoEncontradaError,
  TransicaoInvalidaError,
} from './erros/index.js'
import type { Impressora } from './Impressora.js'
import { ItemPedido } from './ItemPedido.js'
import type { Peca } from './Peca.js'
import type { TrabalhoImpressao } from './TrabalhoImpressao.js'
import type { Usuario } from './Usuario.js'
import { exigir, exigirInteiro, exigirTexto, novoId } from './util.js'

const TRANSICOES: Record<StatusPedido, StatusPedido[]> = {
  [StatusPedido.ABERTO]: [StatusPedido.EM_PRODUCAO, StatusPedido.CANCELADO],
  [StatusPedido.EM_PRODUCAO]: [StatusPedido.PRONTO, StatusPedido.CANCELADO],
  [StatusPedido.PRONTO]: [StatusPedido.ENTREGUE],
  [StatusPedido.ENTREGUE]: [],
  [StatusPedido.CANCELADO]: [],
}

export class Pedido {
  readonly id: string
  /** Número curto para a tela (#1041). */
  numero: number
  readonly clienteId: string
  itens: ItemPedido[]
  prazo: string
  descontoPct: number
  status: StatusPedido
  criadoEm: string
  /** RN10: ligado quando um trabalho do pedido é cancelado na terceira falha. */
  precisaRevisao: boolean
  observacaoRevisao: string | null

  constructor(d: {
    id?: string
    numero?: number
    clienteId: string
    itens?: any[]
    prazo: string
    descontoPct?: number
    status?: StatusPedido
    criadoEm?: string
    precisaRevisao?: boolean
    observacaoRevisao?: string | null
  }) {
    this.id = d.id ?? novoId()
    this.numero = d.numero ?? 0
    this.clienteId = exigirTexto(d.clienteId, 'Cliente')
    this.itens = (d.itens ?? []).map((i) => (i instanceof ItemPedido ? i : ItemPedido.fromJSON(i)))
    exigir(!Number.isNaN(Date.parse(d.prazo)), 'Prazo inválido')
    this.prazo = d.prazo
    this.descontoPct = exigirInteiro(d.descontoPct ?? 0, 'Desconto (%)')
    this.status = d.status ?? StatusPedido.ABERTO
    this.criadoEm = d.criadoEm ?? new Date().toISOString()
    this.precisaRevisao = d.precisaRevisao ?? false
    this.observacaoRevisao = d.observacaoRevisao ?? null
  }

  private transicionar(para: StatusPedido): void {
    if (!TRANSICOES[this.status].includes(para)) {
      throw new TransicaoInvalidaError(`Pedido não pode ir de ${this.status} para ${para}`)
    }
    this.status = para
  }

  estaAtivo(): boolean {
    return [StatusPedido.ABERTO, StatusPedido.EM_PRODUCAO, StatusPedido.PRONTO].includes(this.status)
  }

  item(itemId: string): ItemPedido {
    const item = this.itens.find((i) => i.id === itemId)
    if (!item) throw new EntidadeNaoEncontradaError('Item do pedido', itemId)
    return item
  }

  /** RN15: pedido que já entrou em produção não aceita novos itens. */
  adicionarItem(peca: Peca, quantidade: number): ItemPedido {
    if (this.status !== StatusPedido.ABERTO) {
      throw new TransicaoInvalidaError(`Pedido ${this.status} não aceita novos itens`)
    }
    const existente = this.itens.find((i) => i.pecaId === peca.id)
    if (existente) {
      existente.quantidade += exigirInteiro(quantidade, 'Quantidade', 1)
      return existente
    }
    const item = ItemPedido.dePeca(peca, quantidade)
    this.itens.push(item)
    return item
  }

  removerItem(itemId: string, trabalhosAtivosDoItem: number): void {
    if (this.status !== StatusPedido.ABERTO) {
      throw new TransicaoInvalidaError(`Pedido ${this.status} não permite remover itens`)
    }
    if (trabalhosAtivosDoItem > 0) {
      throw new EntidadeEmUsoError('O item tem trabalhos de impressão ativos; cancele-os antes')
    }
    this.item(itemId)
    this.itens = this.itens.filter((i) => i.id !== itemId)
  }

  /** RN15: só Administrador, até o limite dele, e só com o pedido ainda ABERTO. */
  aplicarDesconto(pct: number, usuario: Usuario): void {
    exigirInteiro(pct, 'Desconto (%)')
    exigir(pct <= 100, 'Desconto não pode passar de 100%')
    if (this.status !== StatusPedido.ABERTO) {
      throw new DescontoNaoAutorizadoError(`Pedido ${this.status} não aceita mais desconto`)
    }
    usuario.autorizarDesconto(pct)
    this.descontoPct = pct
  }

  subtotal(): number {
    return this.itens.reduce((s, i) => s + i.subtotal(), 0)
  }

  total(): number {
    return this.subtotal() - Math.round((this.subtotal() * this.descontoPct) / 100)
  }

  /** RN11: primeiro trabalho iniciado coloca o pedido em produção. */
  iniciarProducao(): void {
    if (this.status === StatusPedido.ABERTO) this.transicionar(StatusPedido.EM_PRODUCAO)
    else if (this.status !== StatusPedido.EM_PRODUCAO) {
      throw new TransicaoInvalidaError(`Pedido ${this.status} não pode ter trabalhos iniciados`)
    }
  }

  /** RN11: quando todos os itens concluem, o pedido fica PRONTO. */
  atualizarProgresso(): void {
    if (this.status === StatusPedido.EM_PRODUCAO && this.itens.length > 0 && this.itens.every((i) => i.estaCompleto())) {
      this.transicionar(StatusPedido.PRONTO)
    }
  }

  registrarConclusao(itemId: string): void {
    this.item(itemId).registrarConclusao()
    this.atualizarProgresso()
  }

  progressoPct(): number {
    const total = this.itens.reduce((s, i) => s + i.quantidade, 0)
    if (total === 0) return 0
    return Math.round((this.itens.reduce((s, i) => s + i.concluidas, 0) / total) * 100)
  }

  sinalizarRevisao(motivo: string): void {
    this.precisaRevisao = true
    this.observacaoRevisao = motivo
  }

  marcarRevisado(): void {
    this.precisaRevisao = false
    this.observacaoRevisao = null
  }

  garantirPodeGerarTrabalhos(): void {
    if (![StatusPedido.ABERTO, StatusPedido.EM_PRODUCAO].includes(this.status)) {
      throw new TransicaoInvalidaError(`Pedido ${this.status} não pode gerar trabalhos`)
    }
    if (this.itens.length === 0) throw new TransicaoInvalidaError('O pedido não tem itens')
  }

  /**
   * RN12: cancela o pedido e, em cascata, os trabalhos que ainda não terminaram.
   * Com trabalho imprimindo, só Administrador cancela.
   */
  cancelar(usuario: Usuario, trabalhos: TrabalhoImpressao[], obterImpressora: (id: string) => Impressora): void {
    usuario.garantir(Acao.GERENCIAR_PEDIDOS)
    if (!TRANSICOES[this.status].includes(StatusPedido.CANCELADO)) {
      throw new TransicaoInvalidaError(`Pedido ${this.status} não pode ser cancelado`)
    }
    const meus = trabalhos.filter((t) => t.pedidoId === this.id)
    if (meus.some((t) => t.status === StatusTrabalho.IMPRIMINDO) && !usuario.podeExecutar(Acao.CANCELAR_TRABALHO_IMPRIMINDO)) {
      throw new AcessoNegadoError('O pedido tem trabalho imprimindo; só um Administrador pode cancelá-lo')
    }
    if (meus.some((t) => t.status === StatusTrabalho.POS_PROCESSAMENTO)) {
      throw new TransicaoInvalidaError('Finalize ou reprove os trabalhos em pós-processamento antes de cancelar o pedido')
    }
    for (const t of meus) {
      if (t.status === StatusTrabalho.FALHOU || t.status === StatusTrabalho.NA_FILA || t.status === StatusTrabalho.IMPRIMINDO) {
        t.cancelar(usuario, t.impressoraId ? obterImpressora(t.impressoraId) : undefined)
      }
    }
    this.transicionar(StatusPedido.CANCELADO)
  }

  entregar(): void {
    this.transicionar(StatusPedido.ENTREGUE)
  }

  toJSON() {
    return {
      id: this.id,
      numero: this.numero,
      clienteId: this.clienteId,
      itens: this.itens.map((i) => i.toJSON()),
      prazo: this.prazo,
      descontoPct: this.descontoPct,
      status: this.status,
      criadoEm: this.criadoEm,
      precisaRevisao: this.precisaRevisao,
      observacaoRevisao: this.observacaoRevisao,
    }
  }

  static fromJSON(j: any): Pedido {
    return new Pedido(j)
  }
}
