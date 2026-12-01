import { TipoManutencao } from './enums.js'
import { ValidacaoError } from './erros/index.js'
import type { Impressora } from './Impressora.js'
import { exigir, exigirTexto, novoId } from './util.js'

export class Manutencao {
  readonly id: string
  readonly impressoraId: string
  readonly tipo: TipoManutencao
  data: string
  readonly responsavel: string
  horasNoMomento: number
  observacao: string
  aplicada: boolean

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
    this.data = d.data ?? new Date().toISOString()
    this.responsavel = exigirTexto(d.responsavel, 'Responsável')
    this.horasNoMomento = d.horasNoMomento ?? 0
    this.observacao = d.observacao?.trim() ?? ''
    this.aplicada = d.aplicada ?? false
  }

  /** RN04: registra as horas do momento, zera o contador e libera a impressora. */
  aplicar(impressora: Impressora, agora = new Date()): void {
    if (this.aplicada) throw new ValidacaoError('Manutenção já aplicada')
    if (impressora.id !== this.impressoraId) throw new ValidacaoError('Manutenção de outra impressora')
    this.horasNoMomento = impressora.horasDesdeManutencao
    impressora.concluirManutencao()
    this.data = agora.toISOString()
    this.aplicada = true
  }

  toJSON() {
    return {
      id: this.id,
      impressoraId: this.impressoraId,
      tipo: this.tipo,
      data: this.data,
      responsavel: this.responsavel,
      horasNoMomento: this.horasNoMomento,
      observacao: this.observacao,
      aplicada: this.aplicada,
    }
  }

  static fromJSON(j: any): Manutencao {
    return new Manutencao(j)
  }
}
