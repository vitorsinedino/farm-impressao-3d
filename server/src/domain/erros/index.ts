/**
 * Exceções de domínio. Todas herdam de ErroDeDominio, que carrega um código estável
 * e o status HTTP. O middleware de erros do Express converte cada uma em JSON.
 */
export abstract class ErroDeDominio extends Error {
  abstract readonly codigo: string
  abstract readonly statusHttp: number

  constructor(mensagem: string) {
    super(mensagem)
    this.name = new.target.name
  }
}

export class ValidacaoError extends ErroDeDominio {
  readonly codigo = 'VALIDACAO'
  readonly statusHttp = 400
  constructor(mensagem: string, readonly detalhes?: unknown) {
    super(mensagem)
  }
}

export class CredenciaisInvalidasError extends ErroDeDominio {
  readonly codigo = 'CREDENCIAIS_INVALIDAS'
  readonly statusHttp = 401
  constructor(mensagem = 'E-mail ou senha inválidos, ou usuário inativo') {
    super(mensagem)
  }
}

export class AcessoNegadoError extends ErroDeDominio {
  readonly codigo = 'ACESSO_NEGADO'
  readonly statusHttp = 403
}

export class EntidadeNaoEncontradaError extends ErroDeDominio {
  readonly codigo = 'NAO_ENCONTRADO'
  readonly statusHttp = 404
  constructor(entidade: string, id: string) {
    super(`${entidade} ${id} não encontrado(a)`)
  }
}

export class TransicaoInvalidaError extends ErroDeDominio {
  readonly codigo = 'TRANSICAO_INVALIDA'
  readonly statusHttp = 409
}

export class ImpressoraIndisponivelError extends ErroDeDominio {
  readonly codigo = 'IMPRESSORA_INDISPONIVEL'
  readonly statusHttp = 409
}

export class ManutencaoPendenteError extends ErroDeDominio {
  readonly codigo = 'MANUTENCAO_PENDENTE'
  readonly statusHttp = 409
}

export class FilamentoInsuficienteError extends ErroDeDominio {
  readonly codigo = 'FILAMENTO_INSUFICIENTE'
  readonly statusHttp = 422
}

export class MaterialIncompativelError extends ErroDeDominio {
  readonly codigo = 'MATERIAL_INCOMPATIVEL'
  readonly statusHttp = 422
}

export class FilamentoUmidoError extends ErroDeDominio {
  readonly codigo = 'FILAMENTO_UMIDO'
  readonly statusHttp = 422
}

export class PecaIncompativelError extends ErroDeDominio {
  readonly codigo = 'PECA_INCOMPATIVEL'
  readonly statusHttp = 422
}

export class LimiteTentativasError extends ErroDeDominio {
  readonly codigo = 'LIMITE_TENTATIVAS'
  readonly statusHttp = 422
}

export class DescontoNaoAutorizadoError extends ErroDeDominio {
  readonly codigo = 'DESCONTO_NAO_AUTORIZADO'
  readonly statusHttp = 422
}

export class EntidadeEmUsoError extends ErroDeDominio {
  readonly codigo = 'ENTIDADE_EM_USO'
  readonly statusHttp = 409
}
