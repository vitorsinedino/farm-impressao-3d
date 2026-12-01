import { TipoManutencao } from './enums.js'
import { ValidacaoError } from './erros/index.js'
import type { Impressora } from './Impressora.js'
import { exigir, exigirTexto, novoId } from './util.js'

export class Manutencao {
  readonly id: string
  readonly impressoraId: string
  readonly tipo: TipoManutencao
  private _data: string
  readonly responsavel: string
  private _horasNoMomento: number
  readonly observacao: string
  private _aplicada: boolean

  get data(): string {
    return this._data
  }

  get horasNoMomento(): number {
    return this._horasNoMomento
  }

  get aplicada(): boolean {
    return this._aplicada
  }

  constructor(d: {
    id?: string
    impressoraId: string
    tipo: TipoManutencao
    data?: string
    responsavel: string
    horasNoMomento?: number
    observacao?: string
    aplicada?: boolean
  }) {
    this.id = d.id ?? novoId()
    exigir(d.impressoraId, 'Impressora é obrigatória')
    this.impressoraId = d.impressoraId
    exigir(Object.values(TipoManutencao).includes(d.tipo), 'Tipo de manutenção inválido')
    this.tipo = d.tipo
    this._data = d.data ?? new Date().toISOString()
    this.responsavel = exigirTexto(d.responsavel, 'Responsável')
    this._horasNoMomento = d.horasNoMomento ?? 0
    this.observacao = d.observacao?.trim() ?? ''
    this._aplicada = d.aplicada ?? false
  }

  /** RN04: registra as horas do momento, zera o contador e libera a impressora. */
  aplicar(impressora: Impressora, agora = new Date()): void {
    if (this._aplicada) throw new ValidacaoError('Manutenção já aplicada')
    if (impressora.id !== this.impressoraId) throw new ValidacaoError('Manutenção de outra impressora')
    this._horasNoMomento = impressora.horasDesdeManutencao
    impressora.concluirManutencao()
    this._data = agora.toISOString()
    this._aplicada = true
  }

  toJSON() {
    return {
      id: this.id,
      impressoraId: this.impressoraId,
      tipo: this.tipo,
      data: this._data,
      responsavel: this.responsavel,
      horasNoMomento: this._horasNoMomento,
      observacao: this.observacao,
      aplicada: this._aplicada,
    }
  }

  static fromJSON(j: any): Manutencao {
    return new Manutencao(j)
  }
}
