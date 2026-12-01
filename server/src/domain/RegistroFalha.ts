import { MotivoFalha } from './enums.js'
import { exigir, exigirInteiro, novoId } from './util.js'

export interface PerdaFilamento {
  filamentoId: string
  gramas: number
  custoCentavos: number
}

export class RegistroFalha {
  readonly id: string
  readonly trabalhoId: string
  readonly impressoraId: string | null
  readonly pedidoId: string
  readonly motivo: MotivoFalha
  readonly progressoPct: number
  readonly tentativa: number
  readonly perdas: PerdaFilamento[]
  readonly data: string
  readonly registradoPor: string

  constructor(d: {
    id?: string
    trabalhoId: string
    impressoraId: string | null
    pedidoId: string
    motivo: MotivoFalha
    progressoPct: number
    tentativa: number
    perdas: PerdaFilamento[]
    data?: string
    registradoPor: string
  }) {
    this.id = d.id ?? novoId()
    this.trabalhoId = d.trabalhoId
    this.impressoraId = d.impressoraId
    this.pedidoId = d.pedidoId
    exigir(Object.values(MotivoFalha).includes(d.motivo), 'Motivo de falha inválido')
    this.motivo = d.motivo
    this.progressoPct = exigirInteiro(d.progressoPct, 'Progresso (%)')
    exigir(this.progressoPct <= 100, 'Progresso não pode passar de 100%')
    this.tentativa = d.tentativa
    this.perdas = d.perdas.map((p) => ({ ...p }))
    this.data = d.data ?? new Date().toISOString()
    this.registradoPor = d.registradoPor
  }

  get gramasPerdidas(): number {
    return this.perdas.reduce((s, p) => s + p.gramas, 0)
  }

  /** Custo do material jogado fora, em centavos. */
  custoPerdido(): number {
    return this.perdas.reduce((s, p) => s + p.custoCentavos, 0)
  }

  toJSON() {
    return {
      id: this.id,
      trabalhoId: this.trabalhoId,
      impressoraId: this.impressoraId,
      pedidoId: this.pedidoId,
      motivo: this.motivo,
      progressoPct: this.progressoPct,
      tentativa: this.tentativa,
      perdas: this.perdas,
      gramasPerdidas: this.gramasPerdidas,
      custoPerdidoCentavos: this.custoPerdido(),
      data: this.data,
      registradoPor: this.registradoPor,
    }
  }

  static fromJSON(j: any): RegistroFalha {
    return new RegistroFalha(j)
  }
}
