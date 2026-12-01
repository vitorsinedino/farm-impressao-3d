import type { Material } from './enums.js'
import { MaterialIncompativelError } from './erros/index.js'
import type { Filamento } from './Filamento.js'
import type { Impressora } from './Impressora.js'
import { exigir, exigirInteiro, exigirTexto } from './util.js'

/** Parte do TrabalhoImpressao (composição): qual carretel alimenta cada cor da peça. */
export class AlocacaoFilamento {
  readonly filamentoId: string
  readonly cor: string
  readonly gramasPrevistas: number
  private _gramasConsumidas: number
  /** Custo do carretel congelado na alocação, para o relatório de consumo. */
  readonly custoKgCentavos: number

  get gramasConsumidas(): number {
    return this._gramasConsumidas
  }

  constructor(d: {
    filamentoId: string
    cor: string
    gramasPrevistas: number
    gramasConsumidas?: number
    custoKgCentavos?: number
  }) {
    exigir(d.filamentoId, 'Carretel é obrigatório')
    this.filamentoId = d.filamentoId
    this.cor = exigirTexto(d.cor, 'Cor')
    this.gramasPrevistas = exigirInteiro(d.gramasPrevistas, 'Gramas previstas', 1)
    this._gramasConsumidas = exigirInteiro(d.gramasConsumidas ?? 0, 'Gramas consumidas')
    this.custoKgCentavos = exigirInteiro(d.custoKgCentavos ?? 0, 'Custo por kg')
  }

  custoConsumido(): number {
    return Math.round((this._gramasConsumidas * this.custoKgCentavos) / 1000)
  }

  /** RN01, RN02 e RN03 para um carretel: material, cor, umidade, impressora e saldo. */
  validar(filamento: Filamento, impressora: Impressora, materialExigido: Material, agora = new Date()): void {
    if (filamento.id !== this.filamentoId) throw new MaterialIncompativelError('Carretel diferente do alocado')
    if (filamento.material !== materialExigido) {
      throw new MaterialIncompativelError(`A peça exige ${materialExigido} e o carretel ${filamento.descricao} é ${filamento.material}`)
    }
    if (filamento.cor.toLowerCase() !== this.cor.toLowerCase()) {
      throw new MaterialIncompativelError(`A cor ${this.cor} da peça não bate com o carretel ${filamento.descricao}`)
    }
    filamento.validarUso(impressora, agora)
    filamento.garantirSaldo(this.gramasPrevistas)
  }

  /**
   * Debita do carretel o que foi gasto até pct% do previsto. Limita ao saldo real,
   * porque o plástico já saiu do bico e o registro não pode travar.
   */
  consumir(pct: number, filamento: Filamento, agora = new Date()): number {
    const alvo = Math.round((this.gramasPrevistas * Math.min(100, Math.max(0, pct))) / 100)
    const gramas = Math.min(Math.max(0, alvo - this._gramasConsumidas), filamento.pesoRestanteG)
    filamento.debitar(gramas, agora)
    this._gramasConsumidas += gramas
    return gramas
  }

  toJSON() {
    return {
      filamentoId: this.filamentoId,
      cor: this.cor,
      gramasPrevistas: this.gramasPrevistas,
      gramasConsumidas: this._gramasConsumidas,
      custoKgCentavos: this.custoKgCentavos,
    }
  }

  static fromJSON(j: any): AlocacaoFilamento {
    return new AlocacaoFilamento(j)
  }
}
