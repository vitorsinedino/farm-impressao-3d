import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { EntidadeNaoEncontradaError } from '../domain/erros/index.js'

export interface Entidade {
  id: string
  toJSON(): object
}

export interface Repositorio<T extends Entidade> {
  listar(): T[]
  buscar(id: string): T
  buscarOuNulo(id: string): T | null
  salvar(...entidades: T[]): void
  remover(id: string): void
}

/**
 * Guarda cada coleção num arquivo JSON. Em memória ficam só os objetos JSON,
 * e cada leitura reidrata uma instância nova com a fábrica fromJSON: assim uma
 * regra que falha no meio de um caso de uso não deixa estado alterado sem salvar.
 */
export class JsonRepositorio<T extends Entidade> implements Repositorio<T> {
  private dados = new Map<string, object>()

  constructor(
    private readonly arquivo: string,
    private readonly nomeEntidade: string,
    private readonly fabrica: (json: any) => T,
  ) {
    this.carregar()
  }

  private carregar(): void {
    mkdirSync(dirname(this.arquivo), { recursive: true })
    const backup = `${this.arquivo}.bak`
    for (const caminho of [this.arquivo, backup]) {
      if (!existsSync(caminho)) continue
      try {
        const lista = JSON.parse(readFileSync(caminho, 'utf8')) as any[]
        lista.forEach((j) => this.fabrica(j)) // garante que tudo reidrata antes de aceitar o arquivo
        this.dados = new Map(lista.map((j) => [j.id, j]))
        if (caminho === backup) console.warn(`[repositorio] ${this.arquivo} corrompido, carregado do backup`)
        return
      } catch (e) {
        console.error(`[repositorio] falha ao ler ${caminho}:`, (e as Error).message)
      }
    }
  }

  /** Gravação atômica: escreve num temporário e renomeia; a versão anterior vira .bak. */
  private persistir(): void {
    const tmp = `${this.arquivo}.tmp`
    writeFileSync(tmp, JSON.stringify([...this.dados.values()], null, 2))
    if (existsSync(this.arquivo)) copyFileSync(this.arquivo, `${this.arquivo}.bak`)
    renameSync(tmp, this.arquivo)
  }

  listar(): T[] {
    return [...this.dados.values()].map((j) => this.fabrica(structuredClone(j)))
  }

  buscarOuNulo(id: string): T | null {
    const j = this.dados.get(id)
    return j ? this.fabrica(structuredClone(j)) : null
  }

  buscar(id: string): T {
    const e = this.buscarOuNulo(id)
    if (!e) throw new EntidadeNaoEncontradaError(this.nomeEntidade, id)
    return e
  }

  salvar(...entidades: T[]): void {
    for (const e of entidades) this.dados.set(e.id, JSON.parse(JSON.stringify(e.toJSON())))
    this.persistir()
  }

  remover(id: string): void {
    if (!this.dados.delete(id)) throw new EntidadeNaoEncontradaError(this.nomeEntidade, id)
    this.persistir()
  }

  vazio(): boolean {
    return this.dados.size === 0
  }
}
