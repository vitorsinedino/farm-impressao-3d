import { Material } from './enums.js'
import { exigir, exigirInteiro, exigirTexto, exigirVolume, novoId, type Volume } from './util.js'

export interface GramasPorCor {
  cor: string
  gramas: number
}

export interface DadosPeca {
  id?: string
  nome: string
  dimensoes: Volume
  tempoBaseMin: number
  materialExigido: Material
  gramasPorCor: GramasPorCor[]
  trocasDeCor?: number
  precoCentavos: number
}

/** Item do catálogo: o que pode ser impresso. */
export class Peca {
  readonly id: string
  readonly nome: string
  readonly dimensoes: Volume
  readonly tempoBaseMin: number
  readonly materialExigido: Material
  readonly gramasPorCor: ReadonlyArray<Readonly<GramasPorCor>>
  readonly trocasDeCor: number
  readonly precoCentavos: number

  constructor(d: DadosPeca) {
    this.id = d.id ?? novoId()
    this.nome = exigirTexto(d.nome, 'Nome da peça')
    this.dimensoes = exigirVolume(d.dimensoes, 'Dimensões')
    this.tempoBaseMin = exigirInteiro(d.tempoBaseMin, 'Tempo base (min)', 1)
    exigir(Object.values(Material).includes(d.materialExigido), 'Material exigido inválido')
    this.materialExigido = d.materialExigido
    exigir(Array.isArray(d.gramasPorCor) && d.gramasPorCor.length > 0, 'A peça precisa de pelo menos uma cor')
    this.gramasPorCor = d.gramasPorCor.map((g) => ({
      cor: exigirTexto(g.cor, 'Cor'),
      gramas: exigirInteiro(g.gramas, `Gramas da cor ${g.cor}`, 1),
    }))
    const cores = new Set(this.gramasPorCor.map((g) => g.cor.toLowerCase()))
    exigir(cores.size === this.gramasPorCor.length, 'Cada cor deve aparecer uma vez só')
    this.trocasDeCor = exigirInteiro(d.trocasDeCor ?? this.numeroCores() - 1, 'Trocas de cor')
    exigir(
      this.numeroCores() === 1 ? this.trocasDeCor === 0 : this.trocasDeCor >= this.numeroCores() - 1,
      'Trocas de cor incompatíveis com o número de cores',
    )
    this.precoCentavos = exigirInteiro(d.precoCentavos, 'Preço (centavos)')
  }

  /** RN07: confere se a peça cabe no volume, permitindo girar a peça na mesa. */
  cabeEm(volume: Volume): boolean {
    const p = [this.dimensoes.x, this.dimensoes.y, this.dimensoes.z].sort((a, b) => a - b)
    const v = [volume.x, volume.y, volume.z].sort((a, b) => a - b)
    return p.every((d, i) => d <= v[i])
  }

  totalGramas(): number {
    return this.gramasPorCor.reduce((s, g) => s + g.gramas, 0)
  }

  numeroCores(): number {
    return this.gramasPorCor.length
  }

  toJSON() {
    return {
      id: this.id,
      nome: this.nome,
      dimensoes: this.dimensoes,
      tempoBaseMin: this.tempoBaseMin,
      materialExigido: this.materialExigido,
      gramasPorCor: this.gramasPorCor,
      trocasDeCor: this.trocasDeCor,
      precoCentavos: this.precoCentavos,
    }
  }

  static fromJSON(j: any): Peca {
    return new Peca(j)
  }
}
