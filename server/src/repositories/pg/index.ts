import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import {
  Cliente,
  Filamento,
  Impressora,
  Manutencao,
  Peca,
  Pedido,
  RegistroFalha,
  TrabalhoImpressao,
  Usuario,
} from '../../domain/index.js'
import { criarRepositoriosJson, type Repositorios } from '../index.js'
import { TABELAS } from './mapeamento.js'
import { PgRepositorio } from './PgRepositorio.js'
import { UnidadeDeTrabalho } from './UnidadeDeTrabalho.js'

export { PgRepositorio, UnidadeDeTrabalho }

/** A importação dos JSON falhou num banco ainda vazio: dá para seguir com os arquivos. */
export class ImportacaoFalhouError extends Error {}

function pastaDeMigracoes(): string {
  const aqui = dirname(fileURLToPath(import.meta.url))
  const candidatas = [
    process.env.MIGRATIONS_DIR,
    resolve(process.cwd(), 'db/migrations'),
    join(aqui, '../../../../db/migrations'),
    join(aqui, '../../../../../db/migrations'),
  ].filter((c): c is string => Boolean(c))
  const achada = candidatas.find((c) => existsSync(c))
  if (!achada) throw new Error(`Pasta de migrações não encontrada (tentei ${candidatas.join(', ')})`)
  return achada
}

/** Aplica, em ordem, os arquivos de db/migrations que ainda não estão em schema_migrations. */
export async function migrar(pool: pg.Pool): Promise<string[]> {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (nome TEXT PRIMARY KEY, aplicada_em TIMESTAMPTZ NOT NULL DEFAULT now())')
  const feitas = new Set((await pool.query('SELECT nome FROM schema_migrations')).rows.map((r) => r.nome))
  const pasta = pastaDeMigracoes()
  const aplicadas: string[] = []
  for (const arquivo of readdirSync(pasta).filter((a) => a.endsWith('.sql')).sort()) {
    if (feitas.has(arquivo)) continue
    const cliente = await pool.connect()
    try {
      await cliente.query('BEGIN')
      await cliente.query(readFileSync(join(pasta, arquivo), 'utf8'))
      await cliente.query('INSERT INTO schema_migrations (nome) VALUES ($1)', [arquivo])
      await cliente.query('COMMIT')
      aplicadas.push(arquivo)
    } catch (e) {
      await cliente.query('ROLLBACK').catch(() => {})
      throw e
    } finally {
      cliente.release()
    }
  }
  return aplicadas
}

export async function criarRepositoriosPg(databaseUrl: string, dataDir: string) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 5 })
  pool.on('error', (e) => console.error('[pg] erro em conexão ociosa:', e.message))

  const aplicadas = await migrar(pool)
  if (aplicadas.length) console.log(`[pg] migrações aplicadas: ${aplicadas.join(', ')}`)

  const lista: PgRepositorio<any>[] = []
  const uow = new UnidadeDeTrabalho(pool, async () => {
    for (const r of lista) await r.carregar()
  })
  const novo = <T extends { id: string; toJSON(): object }>(tabela: keyof typeof TABELAS, nome: string, fabrica: (j: any) => T) => {
    const r = new PgRepositorio<T>(pool, uow, TABELAS[tabela], nome, fabrica)
    lista.push(r)
    return r
  }
  const repos: Repositorios = {
    usuarios: novo<Usuario>('usuarios', 'Usuário', Usuario.fromJSON),
    impressoras: novo<Impressora>('impressoras', 'Impressora', Impressora.fromJSON),
    filamentos: novo<Filamento>('filamentos', 'Filamento', Filamento.fromJSON),
    pecas: novo<Peca>('pecas', 'Peça', Peca.fromJSON),
    clientes: novo<Cliente>('clientes', 'Cliente', Cliente.fromJSON),
    pedidos: novo<Pedido>('pedidos', 'Pedido', Pedido.fromJSON),
    trabalhos: novo<TrabalhoImpressao>('trabalhos', 'Trabalho', TrabalhoImpressao.fromJSON),
    manutencoes: novo<Manutencao>('manutencoes', 'Manutenção', Manutencao.fromJSON),
    falhas: novo<RegistroFalha>('falhas', 'Registro de falha', RegistroFalha.fromJSON),
  }
  for (const r of lista) await r.carregar()

  // Primeira subida com banco vazio: traz o que já existe nos arquivos JSON, sem apagar os arquivos.
  if (repos.usuarios.vazio()) {
    const json = criarRepositoriosJson(dataDir)
    if (!json.usuarios.vazio()) {
      try {
        const contagem: string[] = []
        for (const nome of Object.keys(repos) as (keyof Repositorios)[]) {
          const entidades = (json[nome] as any).listar()
          ;(repos[nome] as any).salvar(...entidades)
          contagem.push(`${nome}=${entidades.length}`)
        }
        await uow.flush()
        console.log(`[pg] dados importados dos arquivos JSON: ${contagem.join(', ')}`)
      } catch (e) {
        await pool.end().catch(() => {})
        throw new ImportacaoFalhouError(`importação dos JSON falhou: ${(e as Error).message}`)
      }
    }
  }

  return {
    repos,
    uow,
    async fechar() {
      await uow.ocioso()
      await pool.end()
    },
  }
}
