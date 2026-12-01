import { TransicaoInvalidaError } from './erros/index.js'
import type { Peca } from './Peca.js'
import { exigir, exigirInteiro, novoId } from './util.js'

/** Parte de um Pedido (composição): uma peça do catálogo e a quantidade pedida. */
export class ItemPedido {
  readonly id: string
  readonly pecaId: string
  readonly nomePeca: string
  private _quantidade: number
  private _concluidas: number
  /** Preço congelado no momento do pedido, em centavos. */
  readonly precoUnitarioCentavos: number

  get quantidade(): number {
    return this._quantidade
  }

  get concluidas(): number {
    return this._concluidas
  }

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
    this._quantidade = exigirInteiro(d.quantidade, 'Quantidade', 1)
    this._concluidas = exigirInteiro(d.concluidas ?? 0, 'Concluídas')
    exigir(this._concluidas <= this._quantidade, 'Concluídas não pode passar da quantidade')
    this.precoUnitarioCentavos = exigirInteiro(d.precoUnitarioCentavos, 'Preço unitário')
  }

  static dePeca(peca: Peca, quantidade: number): ItemPedido {
    return new ItemPedido({ pecaId: peca.id, nomePeca: peca.nome, quantidade, precoUnitarioCentavos: peca.precoCentavos })
  }

  aumentarQuantidade(quantidade: number): void {
    this._quantidade += exigirInteiro(quantidade, 'Quantidade', 1)
  }

  registrarConclusao(): void {
    if (this._concluidas >= this._quantidade) {
      throw new TransicaoInvalidaError(`O item ${this.nomePeca} já tem todas as ${this._quantidade} unidades concluídas`)
    }
    this._concluidas++
  }

  pendentes(): number {
    return this._quantidade - this._concluidas
  }

  estaCompleto(): boolean {
    return this._concluidas >= this._quantidade
  }

  /** Quantos trabalhos ainda precisam ser gerados, descontando os que já estão em andamento. */
  quantidadeAGerar(trabalhosEmAndamento: number): number {
    return Math.max(0, this.pendentes() - trabalhosEmAndamento)
  }

  subtotal(): number {
    return this._quantidade * this.precoUnitarioCentavos
  }

  toJSON() {
    return {
      id: this.id,
      pecaId: this.pecaId,
      nomePeca: this.nomePeca,
      quantidade: this._quantidade,
      concluidas: this._concluidas,
      precoUnitarioCentavos: this.precoUnitarioCentavos,
    }
  }

  static fromJSON(j: any): ItemPedido {
    return new ItemPedido(j)
  }
}
