import { AlocacaoFilamento } from './AlocacaoFilamento.js'
import { Acao, MotivoFalha, StatusTrabalho } from './enums.js'
import {
  AcessoNegadoError,
  LimiteTentativasError,
  MaterialIncompativelError,
  TransicaoInvalidaError,
  ValidacaoError,
} from './erros/index.js'
import type { Filamento } from './Filamento.js'
import type { Impressora } from './Impressora.js'
import type { Peca } from './Peca.js'
import type { Pedido } from './Pedido.js'
import { RegistroFalha, type PerdaFilamento } from './RegistroFalha.js'
import type { Usuario } from './Usuario.js'
import { exigir, exigirInteiro, novoId } from './util.js'

export const MAX_TENTATIVAS = 3

/** As 9 transições do diagrama de estados. Qualquer outra lança TransicaoInvalidaError (RN08). */
export const TRANSICOES_TRABALHO: Record<StatusTrabalho, StatusTrabalho[]> = {
  [StatusTrabalho.NA_FILA]: [StatusTrabalho.IMPRIMINDO, StatusTrabalho.CANCELADO],
  [StatusTrabalho.IMPRIMINDO]: [StatusTrabalho.POS_PROCESSAMENTO, StatusTrabalho.FALHOU, StatusTrabalho.CANCELADO],
  [StatusTrabalho.POS_PROCESSAMENTO]: [StatusTrabalho.CONCLUIDO, StatusTrabalho.FALHOU],
  [StatusTrabalho.FALHOU]: [StatusTrabalho.NA_FILA, StatusTrabalho.CANCELADO],
  [StatusTrabalho.CONCLUIDO]: [],
  [StatusTrabalho.CANCELADO]: [],
}

export interface CarretelEscolhido {
  cor: string
  filamento: Filamento
}

export interface ContextoInicio {
  usuario: Usuario
  impressora: Impressora
  peca: Peca
  pedido: Pedido
  carreteis: CarretelEscolhido[]
  agora?: Date
}

export class TrabalhoImpressao {
  readonly id: string
  /** Número curto para a tela (T-0181). */
  readonly numero: number
  readonly pedidoId: string
  readonly itemId: string
  readonly pecaId: string
  private _impressoraId: string | null
  private _alocacoes: AlocacaoFilamento[]
  private _operadorId: string | null
  private _status: StatusTrabalho
  private _tentativa: number
  private _inicio: string | null
  private _fim: string | null
  private _tempoEstimadoMin: number | null
  readonly criadoEm: string

  get impressoraId(): string | null {
    return this._impressoraId
  }

  get alocacoes(): AlocacaoFilamento[] {
    return [...this._alocacoes]
  }

  get operadorId(): string | null {
    return this._operadorId
  }

  get status(): StatusTrabalho {
    return this._status
  }

  get tentativa(): number {
    return this._tentativa
  }

  get inicio(): string | null {
    return this._inicio
  }

  get fim(): string | null {
    return this._fim
  }

  get tempoEstimadoMin(): number | null {
    return this._tempoEstimadoMin
  }

  constructor(d: {
    id?: string
    numero?: number
    pedidoId: string
    itemId: string
    pecaId: string
    impressoraId?: string | null
    alocacoes?: any[]
    operadorId?: string | null
    status?: StatusTrabalho
    tentativa?: number
    inicio?: string | null
    fim?: string | null
    tempoEstimadoMin?: number | null
    criadoEm?: string
  }) {
    this.id = d.id ?? novoId()
    this.numero = d.numero ?? 0
    exigir(d.pedidoId && d.itemId && d.pecaId, 'Trabalho precisa de pedido, item e peça')
    this.pedidoId = d.pedidoId
    this.itemId = d.itemId
    this.pecaId = d.pecaId
    this._impressoraId = d.impressoraId ?? null
    this._alocacoes = (d.alocacoes ?? []).map((a) => (a instanceof AlocacaoFilamento ? a : AlocacaoFilamento.fromJSON(a)))
    this._operadorId = d.operadorId ?? null
    this._status = d.status ?? StatusTrabalho.NA_FILA
    this._tentativa = exigirInteiro(d.tentativa ?? 1, 'Tentativa', 1)
    this._inicio = d.inicio ?? null
    this._fim = d.fim ?? null
    this._tempoEstimadoMin = d.tempoEstimadoMin ?? null
    this.criadoEm = d.criadoEm ?? new Date().toISOString()
  }

  podeIrPara(para: StatusTrabalho): boolean {
    return TRANSICOES_TRABALHO[this._status].includes(para)
  }

  private garantirTransicao(para: StatusTrabalho): void {
    if (!this.podeIrPara(para)) {
      throw new TransicaoInvalidaError(`Trabalho não pode ir de ${this._status} para ${para}`)
    }
  }

  private transicionar(para: StatusTrabalho): void {
    this.garantirTransicao(para)
    this._status = para
  }

  estaAtivo(): boolean {
    return this._status !== StatusTrabalho.CONCLUIDO && this._status !== StatusTrabalho.CANCELADO
  }

  /**
   * NA_FILA → IMPRIMINDO. Valida operador (RN14), impressora (RN04, RN05, RN06, RN07)
   * e cada carretel (RN01, RN02, RN03). Só muda estado se tudo passar.
   */
  iniciar(ctx: ContextoInicio): void {
    const { usuario, impressora, peca, pedido, carreteis } = ctx
    const agora = ctx.agora ?? new Date()
    this.garantirTransicao(StatusTrabalho.IMPRIMINDO)
    usuario.garantir(Acao.INICIAR_TRABALHO)
    if (!usuario.podeOperar(impressora)) {
      throw new AcessoNegadoError(`${usuario.nome} não está atribuído(a) à impressora ${impressora.nome}`)
    }
    if (peca.id !== this.pecaId || pedido.id !== this.pedidoId) throw new ValidacaoError('Peça ou pedido não conferem com o trabalho')
    impressora.garantirDisponivel()
    impressora.garantirAceite(peca)

    const ids = carreteis.map((c) => c.filamento.id)
    if (new Set(ids).size !== ids.length) throw new MaterialIncompativelError('Cada cor precisa de um carretel diferente')
    const desperdicio = impressora.calcularDesperdicio(peca)
    const extraPorCor = Math.ceil(desperdicio / peca.numeroCores())

    const alocacoes = peca.gramasPorCor.map((g) => {
      const escolhido = carreteis.find((c) => c.cor.toLowerCase() === g.cor.toLowerCase())
      if (!escolhido) throw new ValidacaoError(`Escolha um carretel para a cor ${g.cor}`)
      const alocacao = new AlocacaoFilamento({
        filamentoId: escolhido.filamento.id,
        cor: g.cor,
        gramasPrevistas: g.gramas + extraPorCor,
        custoKgCentavos: escolhido.filamento.custoKgCentavos,
      })
      alocacao.validar(escolhido.filamento, impressora, peca.materialExigido, agora)
      return alocacao
    })

    pedido.iniciarProducao()
    impressora.ocupar(this.id)
    this._alocacoes = alocacoes
    this._impressoraId = impressora.id
    this._operadorId = usuario.id
    this._tempoEstimadoMin = impressora.estimarTempo(peca, carreteis.map((c) => c.filamento))
    this._inicio = agora.toISOString()
    this._fim = null
    this._status = StatusTrabalho.IMPRIMINDO
  }

  private filamentoDa(alocacao: AlocacaoFilamento, filamentos: Filamento[]): Filamento {
    const f = filamentos.find((x) => x.id === alocacao.filamentoId)
    if (!f) throw new ValidacaoError(`Carretel ${alocacao.filamentoId} não informado`)
    return f
  }

  private garantirImpressora(impressora: Impressora | undefined): Impressora {
    if (!impressora || impressora.id !== this._impressoraId) throw new ValidacaoError('Impressora do trabalho não informada')
    return impressora
  }

  /** IMPRIMINDO → POS_PROCESSAMENTO: debita o filamento e soma as horas na impressora. */
  concluirImpressao(usuario: Usuario, impressora: Impressora | undefined, filamentos: Filamento[], agora = new Date()): void {
    usuario.garantir(Acao.CONCLUIR_TRABALHO)
    this.garantirTransicao(StatusTrabalho.POS_PROCESSAMENTO)
    const imp = this.garantirImpressora(impressora)
    for (const a of this._alocacoes) a.consumir(100, this.filamentoDa(a, filamentos), agora)
    imp.registrarHoras((this._tempoEstimadoMin ?? 0) / 60)
    imp.liberar()
    this._status = StatusTrabalho.POS_PROCESSAMENTO
  }

  /** POS_PROCESSAMENTO → CONCLUIDO: peça aprovada na inspeção conta no item do pedido. */
  finalizar(usuario: Usuario, pedido: Pedido, agora = new Date()): void {
    usuario.garantir(Acao.CONCLUIR_TRABALHO)
    this.garantirTransicao(StatusTrabalho.CONCLUIDO)
    if (pedido.id !== this.pedidoId) throw new ValidacaoError('Pedido não confere com o trabalho')
    pedido.registrarConclusao(this.itemId)
    this._fim = agora.toISOString()
    this._status = StatusTrabalho.CONCLUIDO
  }

  /**
   * IMPRIMINDO ou POS_PROCESSAMENTO → FALHOU (RN09). Debita o filamento proporcional
   * ao progresso e gera o RegistroFalha. Na terceira falha cancela e sinaliza o pedido (RN10).
   */
  falhar(
    usuario: Usuario,
    motivo: MotivoFalha,
    progressoPct: number,
    ctx: { impressora?: Impressora; filamentos: Filamento[]; pedido: Pedido; agora?: Date },
  ): RegistroFalha {
    usuario.garantir(Acao.REGISTRAR_FALHA)
    this.garantirTransicao(StatusTrabalho.FALHOU)
    exigirInteiro(progressoPct, 'Progresso (%)')
    exigir(progressoPct <= 100, 'Progresso não pode passar de 100%')
    const agora = ctx.agora ?? new Date()
    const estavaImprimindo = this._status === StatusTrabalho.IMPRIMINDO
    const pct = estavaImprimindo ? progressoPct : 100

    const perdas: PerdaFilamento[] = this._alocacoes.map((a) => {
      const f = this.filamentoDa(a, ctx.filamentos)
      if (estavaImprimindo) a.consumir(pct, f, agora)
      return { filamentoId: f.id, gramas: a.gramasConsumidas, custoCentavos: f.custo(a.gramasConsumidas) }
    })
    if (estavaImprimindo) {
      const imp = this.garantirImpressora(ctx.impressora)
      imp.registrarHoras(((this._tempoEstimadoMin ?? 0) / 60) * (pct / 100))
      imp.liberar()
    }

    const registro = new RegistroFalha({
      trabalhoId: this.id,
      impressoraId: this._impressoraId,
      pedidoId: this.pedidoId,
      motivo,
      progressoPct: pct,
      tentativa: this._tentativa,
      perdas,
      data: agora.toISOString(),
      registradoPor: usuario.nome,
    })
    this._status = StatusTrabalho.FALHOU
    this._fim = agora.toISOString()

    if (this._tentativa >= MAX_TENTATIVAS) {
      this.transicionar(StatusTrabalho.CANCELADO)
      ctx.pedido.sinalizarRevisao(`Trabalho T-${String(this.numero).padStart(4, '0')} cancelado após ${MAX_TENTATIVAS} falhas`)
    }
    return registro
  }

  /** FALHOU → NA_FILA, enquanto houver tentativas (RN09 e RN10). */
  reenfileirar(usuario: Usuario): void {
    usuario.garantir(Acao.REGISTRAR_FALHA)
    const jaFalhou = this._status === StatusTrabalho.FALHOU || this._status === StatusTrabalho.CANCELADO
    if (jaFalhou && this._tentativa >= MAX_TENTATIVAS) {
      throw new LimiteTentativasError(`O trabalho já falhou ${MAX_TENTATIVAS} vezes e não pode voltar para a fila`)
    }
    this.transicionar(StatusTrabalho.NA_FILA)
    this._tentativa++
    this._impressoraId = null
    this._alocacoes = []
    this._operadorId = null
    this._inicio = null
    this._fim = null
    this._tempoEstimadoMin = null
  }

  /** NA_FILA ou FALHOU → CANCELADO por qualquer perfil; IMPRIMINDO → CANCELADO só Administrador. */
  cancelar(usuario: Usuario, impressora?: Impressora): void {
    this.garantirTransicao(StatusTrabalho.CANCELADO)
    if (this._status === StatusTrabalho.IMPRIMINDO) {
      if (!usuario.podeExecutar(Acao.CANCELAR_TRABALHO_IMPRIMINDO)) {
        throw new AcessoNegadoError('Só um Administrador cancela um trabalho que está imprimindo')
      }
      usuario.garantir(Acao.CANCELAR_TRABALHO_IMPRIMINDO)
      this.garantirImpressora(impressora).liberar()
    } else {
      usuario.garantir(Acao.CANCELAR_TRABALHO)
    }
    this._status = StatusTrabalho.CANCELADO
    this._fim = new Date().toISOString()
  }

  /** Gramas consumidas nesta tentativa (falhas anteriores ficam nos RegistroFalha). */
  gramasConsumidas(): number {
    return this._alocacoes.reduce((s, a) => s + a.gramasConsumidas, 0)
  }

  toJSON() {
    return {
      id: this.id,
      numero: this.numero,
      pedidoId: this.pedidoId,
      itemId: this.itemId,
      pecaId: this.pecaId,
      impressoraId: this._impressoraId,
      alocacoes: this._alocacoes.map((a) => a.toJSON()),
      operadorId: this._operadorId,
      status: this._status,
      tentativa: this._tentativa,
      inicio: this._inicio,
      fim: this._fim,
      tempoEstimadoMin: this._tempoEstimadoMin,
      criadoEm: this.criadoEm,
    }
  }

  static fromJSON(j: any): TrabalhoImpressao {
    return new TrabalhoImpressao(j)
  }
}
