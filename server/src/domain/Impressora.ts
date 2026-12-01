import { StatusImpressora } from './enums.js'
import {
  ImpressoraIndisponivelError,
  ManutencaoPendenteError,
  PecaIncompativelError,
  TransicaoInvalidaError,
  ValidacaoError,
} from './erros/index.js'
import type { Filamento } from './Filamento.js'
import type { Peca } from './Peca.js'
import { exigir, exigirInteiro, exigirTexto, exigirVolume, novoId, type Volume } from './util.js'

export type TipoImpressora = 'MONOCROMATICA' | 'MULTICOR'

interface DadosImpressora {
  id?: string
  nome: string
  modelo?: string
  volume: Volume
  tempMaxBico: number
  extrusoraDireta: boolean
  horasDesdeManutencao?: number
  limiteHorasManutencao: number
  status?: StatusImpressora
  trabalhoAtualId?: string | null
}

export abstract class Impressora {
  readonly id: string
  readonly nome: string
  /** Modelo comercial (ex.: Anycubic Kobra X), usado na foto e no filtro do painel. */
  readonly modelo: string
  readonly volume: Volume
  readonly tempMaxBico: number
  readonly extrusoraDireta: boolean
  private _horasDesdeManutencao: number
  readonly limiteHorasManutencao: number
  private _status: StatusImpressora
  private _trabalhoAtualId: string | null
  abstract readonly tipo: TipoImpressora

  get horasDesdeManutencao(): number {
    return this._horasDesdeManutencao
  }

  get status(): StatusImpressora {
    return this._status
  }

  get trabalhoAtualId(): string | null {
    return this._trabalhoAtualId
  }

  constructor(d: DadosImpressora) {
    this.id = d.id ?? novoId()
    this.nome = exigirTexto(d.nome, 'Nome da impressora')
    this.modelo = d.modelo?.trim() ?? ''
    this.volume = exigirVolume(d.volume, 'Volume de impressão')
    this.tempMaxBico = exigirInteiro(d.tempMaxBico, 'Temperatura máxima do bico', 150)
    this.extrusoraDireta = Boolean(d.extrusoraDireta)
    this._horasDesdeManutencao = d.horasDesdeManutencao ?? 0
    exigir(this._horasDesdeManutencao >= 0, 'Horas desde a manutenção não podem ser negativas')
    this.limiteHorasManutencao = exigirInteiro(d.limiteHorasManutencao, 'Limite de horas para manutenção', 1)
    this._status = d.status ?? StatusImpressora.DISPONIVEL
    this._trabalhoAtualId = d.trabalhoAtualId ?? null
  }

  /** Motivo pelo qual a máquina recusa a peça, ou null se aceita. Subclasses somam suas regras. */
  motivoRecusa(peca: Peca): string | null {
    if (!peca.cabeEm(this.volume)) {
      const v = this.volume
      return `A peça ${peca.nome} não cabe no volume ${v.x}x${v.y}x${v.z} mm de ${this.nome}` // RN07
    }
    return null
  }

  aceita(peca: Peca): boolean {
    return this.motivoRecusa(peca) === null
  }

  garantirAceite(peca: Peca): void {
    const motivo = this.motivoRecusa(peca)
    if (motivo) throw new PecaIncompativelError(motivo)
  }

  /** Tempo estimado em minutos: tempo base x pior fator de material + extra da máquina. */
  estimarTempo(peca: Peca, filamentos: Filamento[] = []): number {
    const fator = Math.max(1, ...filamentos.map((f) => f.fatorTempo()))
    return Math.ceil(peca.tempoBaseMin * fator) + this.tempoExtraMin(peca)
  }

  protected abstract tempoExtraMin(peca: Peca): number

  /** Gramas gastas além da peça (purga, linha de limpeza). */
  abstract calcularDesperdicio(peca: Peca): number

  precisaManutencao(): boolean {
    return this._horasDesdeManutencao >= this.limiteHorasManutencao
  }

  /** RN04 e RN05: só aceita trabalho novo se está livre e com a manutenção em dia. */
  garantirDisponivel(): void {
    if (this.precisaManutencao()) {
      throw new ManutencaoPendenteError(
        `${this.nome} atingiu ${this._horasDesdeManutencao.toFixed(1)} h de ${this.limiteHorasManutencao} h e precisa de manutenção`,
      )
    }
    if (this._status !== StatusImpressora.DISPONIVEL) {
      throw new ImpressoraIndisponivelError(`${this.nome} está ${this._status}`)
    }
  }

  ocupar(trabalhoId: string): void {
    this.garantirDisponivel()
    this._status = StatusImpressora.IMPRIMINDO
    this._trabalhoAtualId = trabalhoId
  }

  /** Libera a máquina; se passou do limite de horas, ela fica bloqueada em manutenção. */
  liberar(): void {
    this._trabalhoAtualId = null
    this._status = this.precisaManutencao() ? StatusImpressora.EM_MANUTENCAO : StatusImpressora.DISPONIVEL
  }

  registrarHoras(h: number): void {
    if (h < 0) throw new ValidacaoError('Horas não podem ser negativas')
    this._horasDesdeManutencao = Math.round((this._horasDesdeManutencao + h) * 100) / 100
  }

  /** Chamado por Manutencao.aplicar(). */
  concluirManutencao(): void {
    if (this._status === StatusImpressora.IMPRIMINDO) {
      throw new ImpressoraIndisponivelError(`${this.nome} está imprimindo; conclua ou cancele o trabalho antes da manutenção`)
    }
    this._horasDesdeManutencao = 0
    if (this._status !== StatusImpressora.DESATIVADA) this._status = StatusImpressora.DISPONIVEL
  }

  desativar(): void {
    if (this._status === StatusImpressora.IMPRIMINDO) {
      throw new TransicaoInvalidaError(`${this.nome} está imprimindo e não pode ser desativada`)
    }
    this._status = StatusImpressora.DESATIVADA
  }

  reativar(): void {
    if (this._status !== StatusImpressora.DESATIVADA) return
    this._status = this.precisaManutencao() ? StatusImpressora.EM_MANUTENCAO : StatusImpressora.DISPONIVEL
  }

  toJSON(): Record<string, unknown> {
    return {
      tipo: this.tipo,
      id: this.id,
      nome: this.nome,
      modelo: this.modelo,
      volume: this.volume,
      tempMaxBico: this.tempMaxBico,
      extrusoraDireta: this.extrusoraDireta,
      horasDesdeManutencao: this._horasDesdeManutencao,
      limiteHorasManutencao: this.limiteHorasManutencao,
      status: this._status,
      trabalhoAtualId: this._trabalhoAtualId,
    }
  }

  static fromJSON(j: any): Impressora {
    switch (j.tipo) {
      case 'MONOCROMATICA':
        return new ImpressoraMonocromatica(j)
      case 'MULTICOR':
        return new ImpressoraMulticor(j)
      default:
        throw new ValidacaoError(`Tipo de impressora desconhecido: ${j.tipo}`)
    }
  }
}

export class ImpressoraMonocromatica extends Impressora {
  readonly tipo = 'MONOCROMATICA' as const
  readonly tempoTrocaManualMin: number

  constructor(d: DadosImpressora & { tempoTrocaManualMin: number }) {
    super(d)
    this.tempoTrocaManualMin = exigirInteiro(d.tempoTrocaManualMin, 'Tempo de troca manual')
  }

  /** RN06: monocromática só aceita peça de uma cor. */
  override motivoRecusa(peca: Peca): string | null {
    if (peca.numeroCores() > 1) {
      return `${this.nome} é monocromática e a peça ${peca.nome} tem ${peca.numeroCores()} cores`
    }
    return super.motivoRecusa(peca)
  }

  /** Operador troca o carretel à mão antes de começar. */
  protected tempoExtraMin(_peca: Peca): number {
    return this.tempoTrocaManualMin
  }

  calcularDesperdicio(_peca: Peca): number {
    return 0
  }

  override toJSON() {
    return { ...super.toJSON(), tempoTrocaManualMin: this.tempoTrocaManualMin }
  }
}

export const MINUTOS_POR_TROCA_AUTOMATICA = 1

export class ImpressoraMulticor extends Impressora {
  readonly tipo = 'MULTICOR' as const
  readonly numeroSlots: number
  readonly purgaPorTrocaG: number

  constructor(d: DadosImpressora & { numeroSlots: number; purgaPorTrocaG: number }) {
    super(d)
    this.numeroSlots = exigirInteiro(d.numeroSlots, 'Número de slots', 2)
    this.purgaPorTrocaG = exigirInteiro(d.purgaPorTrocaG, 'Purga por troca (g)')
  }

  /** RN06: aceita até N cores, uma por slot. */
  override motivoRecusa(peca: Peca): string | null {
    if (peca.numeroCores() > this.numeroSlots) {
      return `${this.nome} tem ${this.numeroSlots} slots e a peça ${peca.nome} usa ${peca.numeroCores()} cores`
    }
    return super.motivoRecusa(peca)
  }

  protected tempoExtraMin(peca: Peca): number {
    return peca.trocasDeCor * MINUTOS_POR_TROCA_AUTOMATICA
  }

  /** Desperdício = trocas de cor x purga por troca. */
  calcularDesperdicio(peca: Peca): number {
    return peca.trocasDeCor * this.purgaPorTrocaG
  }

  override toJSON() {
    return { ...super.toJSON(), numeroSlots: this.numeroSlots, purgaPorTrocaG: this.purgaPorTrocaG }
  }
}
