import type { Pool } from 'pg'
import { EntidadeNaoEncontradaError } from '../../domain/erros/index.js'
import type { Entidade, Repositorio } from '../JsonRepositorio.js'
import { deLinhas, paraLinhas, type Linha, type Tabela } from './mapeamento.js'
import type { Operacao, UnidadeDeTrabalho } from './UnidadeDeTrabalho.js'

const marcadores = (n: number, inicio = 1) => Array.from({ length: n }, (_, i) => `$${inicio + i}`).join(', ')

function inserir(tabela: string, linhas: Linha[], conflito?: string): Operacao {
  const colunas = Object.keys(linhas[0])
  const valores = linhas.map((_, i) => `(${marcadores(colunas.length, i * colunas.length + 1)})`).join(', ')
  const atualiza = conflito
    ? ` ON CONFLICT (${conflito}) DO UPDATE SET ${colunas
        .filter((c) => c !== conflito)
        .map((c) => `${c} = EXCLUDED.${c}`)
        .join(', ')}`
    : ''
  return {
    sql: `INSERT INTO ${tabela} (${colunas.join(', ')}) VALUES ${valores}${atualiza}`,
    params: linhas.flatMap((l) => colunas.map((c) => l[c])),
  }
}

/** Upsert da raiz, upsert dos filhos presentes e remoção dos filhos que saíram. */
export function operacoesDeSalvar(tabela: Tabela, json: any): Operacao[] {
  const { raiz, filhos } = paraLinhas(tabela, json)
  const ops: Operacao[] = [inserir(tabela.nome, [raiz], 'id')]
  for (const f of tabela.filhos ?? []) {
    const linhas = filhos[f.tabela]
    if (f.temId) {
      ops.push({
        sql: `DELETE FROM ${f.tabela} WHERE ${f.fk} = $1 AND NOT (id = ANY($2::uuid[]))`,
        params: [json.id, linhas.map((l) => l.id)],
      })
      if (linhas.length) ops.push(inserir(f.tabela, linhas, 'id'))
    } else {
      ops.push({ sql: `DELETE FROM ${f.tabela} WHERE ${f.fk} = $1`, params: [json.id] })
      if (linhas.length) ops.push(inserir(f.tabela, linhas))
    }
  }
  return ops
}

/**
 * Mesmo contrato síncrono do JsonRepositorio: as leituras saem de um cache em memória
 * (carregado do banco na subida) e as escritas atualizam o cache e entram na unidade de trabalho,
 * que grava tudo numa transação no fim da requisição. Assume uma única instância da aplicação.
 */
export class PgRepositorio<T extends Entidade> implements Repositorio<T> {
  private dados = new Map<string, object>()

  constructor(
    private readonly pool: Pool,
    private readonly uow: UnidadeDeTrabalho,
    private readonly tabela: Tabela,
    private readonly nomeEntidade: string,
    private readonly fabrica: (json: any) => T,
  ) {}

  async carregar(): Promise<void> {
    const raizes = (await this.pool.query(`SELECT * FROM ${this.tabela.nome}`)).rows as Linha[]
    const filhos = new Map<string, Map<string, Linha[]>>()
    for (const f of this.tabela.filhos ?? []) {
      const porPai = new Map<string, Linha[]>()
      for (const l of (await this.pool.query(`SELECT * FROM ${f.tabela}`)).rows as Linha[]) {
        const pai = String(l[f.fk])
        porPai.set(pai, [...(porPai.get(pai) ?? []), l])
      }
      filhos.set(f.tabela, porPai)
    }
    // Cliente.pedidos não tem coluna: é derivado de pedido.id_cliente.
    const pedidosPorCliente = new Map<string, string[]>()
    if (this.tabela.nome === 'cliente') {
      const { rows } = await this.pool.query('SELECT id, id_cliente FROM pedido ORDER BY numero')
      for (const p of rows) pedidosPorCliente.set(p.id_cliente, [...(pedidosPorCliente.get(p.id_cliente) ?? []), p.id])
    }

    const novo = new Map<string, object>()
    for (const raiz of raizes) {
      const id = String(raiz.id)
      const doPai: Record<string, Linha[]> = {}
      for (const [nome, porPai] of filhos) doPai[nome] = porPai.get(id) ?? []
      const json = deLinhas(this.tabela, { raiz, filhos: doPai })
      if (this.tabela.nome === 'cliente') json.pedidos = pedidosPorCliente.get(id) ?? []
      // Passa pela entidade para o cache ficar idêntico ao que o toJSON() produz.
      novo.set(id, JSON.parse(JSON.stringify(this.fabrica(json).toJSON())))
    }
    this.dados = novo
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
    for (const e of entidades) {
      const json = JSON.parse(JSON.stringify(e.toJSON()))
      this.dados.set(e.id, json)
      this.uow.registrar(...operacoesDeSalvar(this.tabela, json))
    }
  }

  remover(id: string): void {
    if (!this.dados.delete(id)) throw new EntidadeNaoEncontradaError(this.nomeEntidade, id)
    this.uow.registrar({ sql: `DELETE FROM ${this.tabela.nome} WHERE id = $1`, params: [id] })
  }

  vazio(): boolean {
    return this.dados.size === 0
  }
}
