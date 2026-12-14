import type { Pool } from 'pg'

export interface Operacao {
  sql: string
  params: unknown[]
}

/**
 * Junta todas as gravações de uma requisição e executa numa única transação.
 * Os repositórios só registram as operações; o flush acontece no fim da requisição,
 * então um caso de uso que salva trabalho, impressora e pedido grava tudo ou nada.
 */
export class UnidadeDeTrabalho {
  private pendentes: Operacao[] = []
  private fila: Promise<void> = Promise.resolve()

  constructor(
    private readonly pool: Pool,
    private readonly aoFalhar: () => Promise<void>,
  ) {}

  registrar(...ops: Operacao[]): void {
    this.pendentes.push(...ops)
  }

  temPendencias(): boolean {
    return this.pendentes.length > 0
  }

  /** Os flushes entram numa fila (promise encadeada) para manter a ordem entre requisições. */
  flush(): Promise<void> {
    const ops = this.pendentes
    this.pendentes = []
    if (ops.length === 0) return Promise.resolve()
    const execucao = this.fila.then(() => this.executar(ops))
    this.fila = execucao.catch(() => {})
    return execucao
  }

  /** Resolve quando não há mais nenhum flush em andamento (usado no desligamento). */
  ocioso(): Promise<void> {
    return this.fila
  }

  private async executar(ops: Operacao[]): Promise<void> {
    const cliente = await this.pool.connect()
    try {
      await cliente.query('BEGIN')
      for (const op of ops) await cliente.query(op.sql, op.params)
      await cliente.query('COMMIT')
    } catch (e) {
      await cliente.query('ROLLBACK').catch(() => {})
      // O cache em memória ficou à frente do banco: recarrega tudo para voltarem a ser iguais.
      await this.aoFalhar().catch((erro) => console.error('[pg] falha ao recarregar o cache:', erro))
      throw e
    } finally {
      cliente.release()
    }
  }
}
