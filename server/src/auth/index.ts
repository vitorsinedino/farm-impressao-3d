import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { AcessoNegadoError, CredenciaisInvalidasError, Usuario, type Acao } from '../domain/index.js'
import type { Repositorios } from '../repositories/index.js'

export const COOKIE_SESSAO = 'farm3d_sessao'
/** Token curto (situação de risco 4); o usuário é reconsultado a cada requisição. */
const VALIDADE_HORAS = 8

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: Usuario
    }
  }
}

/** Usa JWT_SECRET do ambiente ou gera um e guarda no DATA_DIR para sobreviver a reinícios. */
export function carregarSegredo(dataDir: string): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET
  const arquivo = join(dataDir, '.jwt-secret')
  if (existsSync(arquivo)) return readFileSync(arquivo, 'utf8').trim()
  mkdirSync(dataDir, { recursive: true })
  const segredo = randomBytes(48).toString('hex')
  writeFileSync(arquivo, segredo)
  return segredo
}

export class Autenticacao {
  constructor(
    private readonly r: Repositorios,
    private readonly segredo: string,
  ) {}

  login(email: string, senha: string): { usuario: Usuario; token: string } {
    let normalizado: string
    try {
      normalizado = Usuario.normalizarEmail(email)
    } catch {
      throw new CredenciaisInvalidasError()
    }
    const usuario = this.r.usuarios.listar().find((u) => u.email === normalizado)
    if (!usuario) throw new CredenciaisInvalidasError()
    usuario.autenticar(senha)
    const token = jwt.sign({ sub: usuario.id }, this.segredo, { expiresIn: `${VALIDADE_HORAS}h` })
    return { usuario, token }
  }

  definirCookie(res: Response, token: string): void {
    res.cookie(COOKIE_SESSAO, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: VALIDADE_HORAS * 3_600_000,
      path: '/',
    })
  }

  limparCookie(res: Response): void {
    res.clearCookie(COOKIE_SESSAO, { path: '/' })
  }

  /** Middleware: exige sessão válida e usuário ainda ativo. */
  exigirLogin = (req: Request, _res: Response, next: NextFunction): void => {
    const token = req.cookies?.[COOKIE_SESSAO]
    if (!token) throw new CredenciaisInvalidasError('Faça login para continuar')
    let id: string
    try {
      id = (jwt.verify(token, this.segredo) as jwt.JwtPayload).sub as string
    } catch {
      throw new CredenciaisInvalidasError('Sessão expirada, faça login de novo')
    }
    const usuario = this.r.usuarios.buscarOuNulo(id)
    if (!usuario || !usuario.ativo) throw new CredenciaisInvalidasError('Usuário inativo ou removido')
    req.usuario = usuario
    next()
  }
}

/** Primeiro nível da autorização: barra a rota pelo perfil. A entidade confere de novo. */
export function exigir(...acoes: Acao[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const u = req.usuario
    if (!u) throw new CredenciaisInvalidasError('Faça login para continuar')
    const negada = acoes.find((a) => !u.podeExecutar(a))
    if (negada) throw new AcessoNegadoError(`O perfil ${u.tipo} não pode executar ${negada}`)
    next()
  }
}
