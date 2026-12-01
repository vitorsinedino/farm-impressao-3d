import type { Pedido } from './Pedido.js'
import { exigirTexto, novoId } from './util.js'

export class Cliente {
  readonly id: string
  nome: string
  contato: string
  pedidos: string[]

  constructor(d: { id?: string; nome: string; contato: string; pedidos?: string[] }) {
    this.id = d.id ?? novoId()
    this.nome = exigirTexto(d.nome, 'Nome do cliente')
    this.contato = exigirTexto(d.contato, 'Contato')
    this.pedidos = [...(d.pedidos ?? [])]
  }

  registrarPedido(pedidoId: string): void {
    if (!this.pedidos.includes(pedidoId)) this.pedidos.push(pedidoId)
  }

  /** Usado na RN16: cliente com pedido ativo não pode ser removido. */
  temPedidoAberto(pedidos: Pedido[]): boolean {
    return pedidos.some((p) => this.pedidos.includes(p.id) && p.estaAtivo())
  }

  toJSON() {
    return { id: this.id, nome: this.nome, contato: this.contato, pedidos: this.pedidos }
  }

  static fromJSON(j: any): Cliente {
    return new Cliente(j)
  }
}
