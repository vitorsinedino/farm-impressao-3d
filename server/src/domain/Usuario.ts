import bcrypt from 'bcryptjs'
import { Acao, Turno } from './enums.js'
import {
  AcessoNegadoError,
  CredenciaisInvalidasError,
  DescontoNaoAutorizadoError,
  ValidacaoError,
} from './erros/index.js'
import type { Impressora } from './Impressora.js'
import { exigir, exigirInteiro, exigirTexto, novoId } from './util.js'

export type TipoUsuario = 'OPERADOR' | 'ADMINISTRADOR'

interface DadosUsuario {
  id?: string
  nome: string
  email: string
  senhaHash: string
  ativo?: boolean
}

export abstract class Usuario {
  readonly id: string
  readonly nome: string
  readonly email: string
  private _senhaHash: string
  private _ativo: boolean
  abstract readonly tipo: TipoUsuario

  get senhaHash(): string {
    return this._senhaHash
  }

  get ativo(): boolean {
    return this._ativo
  }

  constructor(d: DadosUsuario) {
    this.id = d.id ?? novoId()
    this.nome = exigirTexto(d.nome, 'Nome')
    this.email = Usuario.normalizarEmail(d.email)
    exigir(d.senhaHash, 'Senha é obrigatória')
    this._senhaHash = d.senhaHash
    this._ativo = d.ativo ?? true
  }

  /** O login é um e-mail ou um nome de usuário simples (ex.: professor). */
  static normalizarEmail(email: string): string {
    const e = exigirTexto(email, 'Login').toLowerCase()
    exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || /^[a-z0-9._-]{3,40}$/.test(e), 'Login inválido: use um e-mail ou um nome de usuário')
    return e
  }

  static gerarHash(senha: string): string {
    if (!senha || senha.length < 6) throw new ValidacaoError('A senha precisa ter pelo menos 6 caracteres')
    return bcrypt.hashSync(senha, 10)
  }

  desativar(): void {
    this._ativo = false
  }

  reativar(): void {
    this._ativo = true
  }

  definirSenha(senha: string): void {
    this._senhaHash = Usuario.gerarHash(senha)
  }

  /** Confere a senha e se o usuário está ativo. */
  autenticar(senha: string): void {
    if (!this._ativo || !bcrypt.compareSync(senha, this._senhaHash)) {
      throw new CredenciaisInvalidasError()
    }
  }

  abstract podeExecutar(acao: Acao): boolean
  abstract podeOperar(impressora: Impressora): boolean
  abstract autorizarDesconto(pct: number): void

  /** Lança AcessoNegadoError se o perfil não pode executar a ação. */
  garantir(acao: Acao): void {
    if (!this._ativo) throw new AcessoNegadoError('Usuário inativo')
    if (!this.podeExecutar(acao)) {
      throw new AcessoNegadoError(`O perfil ${this.tipo} não pode executar ${acao}`)
    }
  }

  toJSON(): Record<string, unknown> {
    return { tipo: this.tipo, id: this.id, nome: this.nome, email: this.email, senhaHash: this._senhaHash, ativo: this._ativo }
  }

  /** Versão segura para enviar ao front (sem o hash). */
  toPublico(): Record<string, unknown> {
    const { senhaHash: _omitido, ...resto } = this.toJSON()
    return resto
  }

  static fromJSON(j: any): Usuario {
    switch (j.tipo) {
      case 'OPERADOR':
        return new Operador(j)
      case 'ADMINISTRADOR':
        return new Administrador(j)
      default:
        throw new ValidacaoError(`Tipo de usuário desconhecido: ${j.tipo}`)
    }
  }
}

const ACOES_OPERADOR = new Set<Acao>([
  Acao.GERENCIAR_CLIENTES,
  Acao.GERENCIAR_PEDIDOS,
  Acao.GERAR_TRABALHOS,
  Acao.INICIAR_TRABALHO,
  Acao.CONCLUIR_TRABALHO,
  Acao.REGISTRAR_FALHA,
  Acao.CANCELAR_TRABALHO,
  Acao.ENTREGAR_PEDIDO,
  Acao.REGISTRAR_SECAGEM,
])

export class Operador extends Usuario {
  readonly tipo = 'OPERADOR' as const
  readonly turno: Turno
  private _impressorasAtribuidas: string[]

  get impressorasAtribuidas(): string[] {
    return [...this._impressorasAtribuidas]
  }

  constructor(d: DadosUsuario & { turno: Turno; impressorasAtribuidas?: string[] }) {
    super(d)
    exigir(Object.values(Turno).includes(d.turno), 'Turno inválido')
    this.turno = d.turno
    this._impressorasAtribuidas = [...new Set(d.impressorasAtribuidas ?? [])]
  }

  podeExecutar(acao: Acao): boolean {
    return ACOES_OPERADOR.has(acao)
  }

  /** RN14: operador só opera as impressoras atribuídas a ele. */
  podeOperar(impressora: Impressora): boolean {
    return this._impressorasAtribuidas.includes(impressora.id)
  }

  autorizarDesconto(_pct: number): void {
    throw new DescontoNaoAutorizadoError('Somente um Administrador pode aplicar desconto')
  }

  atribuirImpressoras(ids: string[]): void {
    this._impressorasAtribuidas = [...new Set(ids)]
  }

  desatribuirImpressora(id: string): void {
    this._impressorasAtribuidas = this._impressorasAtribuidas.filter((i) => i !== id)
  }

  override toJSON() {
    return { ...super.toJSON(), turno: this.turno, impressorasAtribuidas: this._impressorasAtribuidas }
  }
}

export class Administrador extends Usuario {
  readonly tipo = 'ADMINISTRADOR' as const
  readonly limiteDescontoPct: number

  constructor(d: DadosUsuario & { limiteDescontoPct: number }) {
    super(d)
    this.limiteDescontoPct = exigirInteiro(d.limiteDescontoPct, 'Limite de desconto')
    exigir(this.limiteDescontoPct <= 100, 'Limite de desconto não pode passar de 100%')
  }

  podeExecutar(_acao: Acao): boolean {
    return true
  }

  podeOperar(_impressora: Impressora): boolean {
    return true
  }

  /** RN15: o desconto só vale até o limite deste administrador. */
  autorizarDesconto(pct: number): void {
    if (pct > this.limiteDescontoPct) {
      throw new DescontoNaoAutorizadoError(
        `Desconto de ${pct}% acima do limite de ${this.limiteDescontoPct}% de ${this.nome}`,
      )
    }
  }

  override toJSON() {
    return { ...super.toJSON(), limiteDescontoPct: this.limiteDescontoPct }
  }
}
