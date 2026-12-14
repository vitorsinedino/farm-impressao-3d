import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { criarApp } from '../src/app.js'
import { Cliente, Filamento, Impressora, Manutencao, Peca, Pedido, RegistroFalha, TrabalhoImpressao, Usuario } from '../src/domain/index.js'
import { deLinhas, paraLinhas, TABELAS, type Coluna, type Linha } from '../src/repositories/pg/mapeamento.js'
import { operacoesDeSalvar } from '../src/repositories/pg/PgRepositorio.js'

const FABRICAS = {
  usuarios: Usuario.fromJSON,
  impressoras: Impressora.fromJSON,
  filamentos: Filamento.fromJSON,
  pecas: Peca.fromJSON,
  clientes: Cliente.fromJSON,
  pedidos: Pedido.fromJSON,
  trabalhos: TrabalhoImpressao.fromJSON,
  manutencoes: Manutencao.fromJSON,
  falhas: RegistroFalha.fromJSON,
} as const

/** Imita o driver do PostgreSQL: TIMESTAMPTZ volta como Date. */
function comoOBancoDevolve(colunas: Coluna[], linha: Linha): Linha {
  const copia = { ...linha }
  for (const [coluna, , ...marcas] of colunas) {
    if (marcas.includes('ts') && typeof copia[coluna] === 'string') copia[coluna] = new Date(copia[coluna] as string)
  }
  return copia
}

describe('mapeamento PostgreSQL (sem banco)', async () => {
  const { repos } = await criarApp({ dataDir: mkdtempSync(join(tmpdir(), 'farm3d-map-')) })

  for (const nome of Object.keys(TABELAS) as (keyof typeof TABELAS)[]) {
    it(`${nome}: toJSON -> linhas -> fromJSON devolve o mesmo JSON`, () => {
      const tabela = TABELAS[nome]
      const entidades = (repos[nome] as any).listar() as { toJSON(): object }[]
      if (nome !== 'manutencoes') expect(entidades.length).toBeGreaterThan(0)
      for (const e of entidades) {
        const original = JSON.parse(JSON.stringify(e.toJSON()))
        const linhas = paraLinhas(tabela, original)
        const doBanco = {
          raiz: comoOBancoDevolve(tabela.colunas, linhas.raiz),
          filhos: Object.fromEntries(
            ('filhos' in tabela ? tabela.filhos : []).map((f) => [f.tabela, linhas.filhos[f.tabela].map((l) => comoOBancoDevolve(f.colunas as Coluna[], l))]),
          ),
        }
        const json = deLinhas(tabela, doBanco)
        if (nome === 'clientes') json.pedidos = original.pedidos // derivado de pedido.id_cliente na carga
        const devolta = JSON.parse(JSON.stringify(FABRICAS[nome](json).toJSON()))
        expect(devolta).toEqual(original)
      }
    })
  }

  it('cada subclasse aparece nos dados usados no teste', () => {
    expect(new Set(repos.usuarios.listar().map((u) => u.tipo))).toEqual(new Set(['ADMINISTRADOR', 'OPERADOR']))
    expect(new Set(repos.impressoras.listar().map((i) => i.tipo))).toEqual(new Set(['MONOCROMATICA', 'MULTICOR']))
    expect(new Set(repos.filamentos.listar().map((f) => f.material)).size).toBeGreaterThanOrEqual(2)
  })

  it('salvar um pedido faz upsert dos itens em vez de apagar e reinserir', () => {
    const pedido = repos.pedidos.listar()[0]
    const ops = operacoesDeSalvar(TABELAS.pedidos, pedido.toJSON())
    expect(ops[0].sql).toMatch(/^INSERT INTO pedido .* ON CONFLICT \(id\) DO UPDATE/)
    expect(ops[1].sql).toMatch(/^DELETE FROM item_pedido WHERE id_pedido = \$1 AND NOT/)
    expect(ops[2].sql).toMatch(/^INSERT INTO item_pedido .* ON CONFLICT \(id\) DO UPDATE/)
  })
})
