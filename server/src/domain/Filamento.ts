import { Material } from './enums.js'
import {
  FilamentoInsuficienteError,
  FilamentoUmidoError,
  MaterialIncompativelError,
  ValidacaoError,
} from './erros/index.js'
import type { Impressora } from './Impressora.js'
import { exigir, exigirInteiro, exigirTexto, horasEntre, novoId } from './util.js'

interface DadosFilamento {
  id?: string
  numero?: number
  marca: string
  cor: string
  pesoRestanteG: number
  custoKgCentavos: number
  abertoEm?: string | null
  ultimaSecagem?: string | null
}

export abstract class Filamento {
  readonly id: string
  /** Número curto para a tela (F-021). */
  readonly numero: number
  readonly marca: string
  readonly cor: string
  private _pesoRestanteG: number
  readonly custoKgCentavos: number
  private _abertoEm: string | null
  private _ultimaSecagem: string | null
  abstract readonly material: Material

  get pesoRestanteG(): number {
    return this._pesoRestanteG
  }

  get abertoEm(): string | null {
    return this._abertoEm
  }

  get ultimaSecagem(): string | null {
    return this._ultimaSecagem
  }

  constructor(d: DadosFilamento) {
    this.id = d.id ?? novoId()
    this.numero = d.numero ?? 0
    this.marca = exigirTexto(d.marca, 'Marca')
    this.cor = exigirTexto(d.cor, 'Cor')
    this._pesoRestanteG = exigirInteiro(d.pesoRestanteG, 'Peso restante (g)')
    this.custoKgCentavos = exigirInteiro(d.custoKgCentavos, 'Custo por kg (centavos)')
    this._abertoEm = d.abertoEm ?? null
    this._ultimaSecagem = d.ultimaSecagem ?? null
  }

  get descricao(): string {
    return `${this.material} ${this.cor} (${this.marca})`
  }

  /** RN02 e RN03: cada material tem a sua regra de compatibilidade e umidade. */
  abstract validarUso(impressora: Impressora, agora?: Date): void

  /** Multiplicador do tempo de impressão. */
  fatorTempo(): number {
    return 1
  }

  garantirSaldo(gramas: number): void {
    if (gramas > this._pesoRestanteG) {
      throw new FilamentoInsuficienteError(
        `${this.descricao} tem ${this._pesoRestanteG} g e o trabalho precisa de ${gramas} g`,
      )
    }
  }

  /** Debita gramas inteiras. O primeiro uso marca o carretel como aberto. */
  debitar(gramas: number, agora = new Date()): void {
    exigirInteiro(gramas, 'Gramas a debitar')
    this.garantirSaldo(gramas)
    this._pesoRestanteG -= gramas
    if (!this._abertoEm && gramas > 0) this._abertoEm = agora.toISOString()
  }

  /** Abre um carretel lacrado (o primeiro débito também abre). */
  abrir(agora = new Date()): void {
    if (!this._abertoEm) this._abertoEm = agora.toISOString()
  }

  /** Ajuste de inventário por pesagem (situação de risco 5), só Administrador chega aqui. */
  ajustarPeso(pesoMedidoG: number): void {
    this._pesoRestanteG = exigirInteiro(pesoMedidoG, 'Peso medido (g)')
  }

  custo(gramas: number): number {
    return Math.round((gramas * this.custoKgCentavos) / 1000)
  }

  registrarSecagem(agora = new Date()): void {
    this._ultimaSecagem = agora.toISOString()
  }

  protected horasDesdeSecagem(agora: Date): number | null {
    return this._ultimaSecagem ? horasEntre(this._ultimaSecagem, agora) : null
  }

  toJSON(): Record<string, unknown> {
    return {
      tipo: this.material,
      id: this.id,
      numero: this.numero,
      marca: this.marca,
      cor: this.cor,
      pesoRestanteG: this._pesoRestanteG,
      custoKgCentavos: this.custoKgCentavos,
      abertoEm: this._abertoEm,
      ultimaSecagem: this._ultimaSecagem,
    }
  }

  static fromJSON(j: any): Filamento {
    switch (j.tipo) {
      case Material.PLA:
        return new FilamentoPLA(j)
      case Material.PETG:
        return new FilamentoPETG(j)
      case Material.TPU:
        return new FilamentoTPU(j)
      default:
        throw new ValidacaoError(`Tipo de filamento desconhecido: ${j.tipo}`)
    }
  }
}

export class FilamentoPLA extends Filamento {
  readonly material = Material.PLA
  readonly diasMaxAberto: number

  constructor(d: DadosFilamento & { diasMaxAberto: number }) {
    super(d)
    this.diasMaxAberto = exigirInteiro(d.diasMaxAberto, 'Dias máximos aberto', 1)
  }

  /** RN03: PLA aberto (ou seco) há mais dias que o limite absorveu umidade. */
  validarUso(_impressora: Impressora, agora = new Date()): void {
    if (!this.abertoEm) return
    const referencia = [this.abertoEm, this.ultimaSecagem].filter(Boolean).sort().at(-1) as string
    const dias = horasEntre(referencia, agora) / 24
    if (dias > this.diasMaxAberto) {
      throw new FilamentoUmidoError(
        `${this.descricao} está aberto há ${Math.floor(dias)} dias sem secagem (máximo ${this.diasMaxAberto}); registre uma secagem`,
      )
    }
  }

  override toJSON() {
    return { ...super.toJSON(), diasMaxAberto: this.diasMaxAberto }
  }
}

export class FilamentoPETG extends Filamento {
  readonly material = Material.PETG
  readonly horasValidadeSecagem: number
  readonly tempBicoMin: number

  constructor(d: DadosFilamento & { horasValidadeSecagem: number; tempBicoMin: number }) {
    super(d)
    this.horasValidadeSecagem = exigirInteiro(d.horasValidadeSecagem, 'Validade da secagem (h)', 1)
    this.tempBicoMin = exigirInteiro(d.tempBicoMin, 'Temperatura mínima do bico', 150)
  }

  /** RN02 (bico alcança a temperatura) e RN03 (secagem válida). */
  validarUso(impressora: Impressora, agora = new Date()): void {
    if (impressora.tempMaxBico < this.tempBicoMin) {
      throw new MaterialIncompativelError(
        `${this.descricao} exige bico a ${this.tempBicoMin} °C e ${impressora.nome} chega a ${impressora.tempMaxBico} °C`,
      )
    }
    const horas = this.horasDesdeSecagem(agora)
    if (horas === null || horas > this.horasValidadeSecagem) {
      throw new FilamentoUmidoError(
        horas === null
          ? `${this.descricao} nunca foi seco; PETG exige secagem antes de imprimir`
          : `A secagem de ${this.descricao} venceu há ${Math.floor(horas - this.horasValidadeSecagem)} h (validade ${this.horasValidadeSecagem} h)`,
      )
    }
  }

  override fatorTempo(): number {
    return 1.1
  }

  override toJSON() {
    return { ...super.toJSON(), horasValidadeSecagem: this.horasValidadeSecagem, tempBicoMin: this.tempBicoMin }
  }
}

/** TPU absorve umidade rápido; a validade da secagem é fixa. */
export const HORAS_VALIDADE_SECAGEM_TPU = 48

export class FilamentoTPU extends Filamento {
  readonly material = Material.TPU
  readonly durezaShore: number
  readonly fatorVelocidade: number

  constructor(d: DadosFilamento & { durezaShore: number; fatorVelocidade: number }) {
    super(d)
    this.durezaShore = exigirInteiro(d.durezaShore, 'Dureza Shore', 1)
    exigir(typeof d.fatorVelocidade === 'number' && d.fatorVelocidade >= 1, 'Fator de velocidade deve ser 1 ou mais')
    this.fatorVelocidade = d.fatorVelocidade
  }

  /** RN02 (extrusora direta) e RN03 (secagem válida). */
  validarUso(impressora: Impressora, agora = new Date()): void {
    if (!impressora.extrusoraDireta) {
      throw new MaterialIncompativelError(`${this.descricao} exige extrusora direta e ${impressora.nome} é bowden`)
    }
    const horas = this.horasDesdeSecagem(agora)
    if (horas === null || horas > HORAS_VALIDADE_SECAGEM_TPU) {
      throw new FilamentoUmidoError(`${this.descricao} precisa de secagem nas últimas ${HORAS_VALIDADE_SECAGEM_TPU} h`)
    }
  }

  /** TPU imprime devagar: multiplica o tempo estimado. */
  override fatorTempo(): number {
    return this.fatorVelocidade
  }

  override toJSON() {
    return { ...super.toJSON(), durezaShore: this.durezaShore, fatorVelocidade: this.fatorVelocidade }
  }
}
