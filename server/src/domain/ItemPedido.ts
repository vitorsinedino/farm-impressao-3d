import { TransicaoInvalidaError } from './erros/index.js'
import type { Peca } from './Peca.js'
import { exigir, exigirInteiro, novoId } from './util.js'

/** Parte de um Pedido (composição): uma peça do catálogo e a quantidade pedida. */
export class ItemPedido {
  readonly id: string
  readonly pecaId: string
  nomePeca: string
  quantidade: number
  concluidas: number
  /** Preço congelado no momento do pedido, em centavos. */
  precoUnitarioCentavos: number

  constructor(d: {
    id?: string
    pecaId: string
    nomePeca: string
    quantidade: number
    concluidas?: number
    precoUnitarioCentavos: number
  }) {
    this.id = d.id ?? novoId()
    exigir(d.pecaId, 'Peça é obrigatória')
    this.pecaId = d.pecaId
    this.nomePeca = d.nomePeca
    this.quantidade = exigirInteiro(d.quantidade, 'Quantidade', 1)
    this.concluidas = exigirInteiro(d.concluidas ?? 0, 'Concluídas')
    exigir(this.concluidas <= this.quantidade, 'Concluídas não pode passar da quantidade')
    this.precoUnitarioCentavos = exigirInteiro(d.precoUnitarioCentavos, 'Preço unitário')
  }

  static dePeca(peca: Peca, quantidade: number): ItemPedido {
    return new ItemPedido({ pecaId: peca.id, nomePeca: peca.nome, quantidade, precoUnitarioCentavos: peca.precoCentavos })
  }

  registrarConclusao(): void {
    if (this.concluidas >= this.quantidade) {
      throw new TransicaoInvalidaError(`O item ${this.nomePeca} já tem todas as ${this.quantidade} unidades concluídas`)
    }
    this.concluidas++
  }

  pendentes(): number {
    return this.quantidade - this.concluidas
  }

  estaCompleto(): boolean {
    return this.concluidas >= this.quantidade
  }

  /** Quantos trabalhos ainda precisam ser gerados, descontando os que já estão em andamento. */
  quantidadeAGerar(trabalhosEmAndamento: number): number {
    return Math.max(0, this.pendentes() - trabalhosEmAndamento)
  }

  subtotal(): number {
    return this.quantidade * this.precoUnitarioCentavos
  }

  toJSON() {
    return {
      id: this.id,
      pecaId: this.pecaId,
      nomePeca: this.nomePeca,
      quantidade: this.quantidade,
      concluidas: this.concluidas,
      precoUnitarioCentavos: this.precoUnitarioCentavos,
    }
  }

  static fromJSON(j: any): ItemPedido {
    return new ItemPedido(j)
  }
}
