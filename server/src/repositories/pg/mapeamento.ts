/**
 * Mapa declarativo entre o JSON das entidades (toJSON) e as tabelas do PostgreSQL.
 * As funções paraLinhas e deLinhas são puras: não tocam no banco, só convertem.
 */

/** [coluna, caminho no JSON, 'ts' para data, 'opt' para coluna que só existe em uma subclasse] */
export type Coluna = [coluna: string, caminho: string, ...marcas: Array<'ts' | 'opt'>]

export interface Filho {
  tabela: string
  fk: string
  /** Chave do JSON que guarda a lista de filhos. */
  campo: string
  colunas: Coluna[]
  /** Lista de valores simples (ex.: ids) guardada numa única coluna. */
  escalar?: string
  /** Filho com id próprio: faz upsert em vez de apagar e reinserir, porque outra tabela aponta para ele. */
  temId?: boolean
  /** Só existe para um tipo da hierarquia (ex.: impressoras atribuídas do Operador). */
  quando?: (json: any) => boolean
}

export interface Tabela {
  nome: string
  colunas: Coluna[]
  filhos?: Filho[]
}

export type Linha = Record<string, unknown>
export interface Linhas {
  raiz: Linha
  filhos: Record<string, Linha[]>
}

const ler = (obj: any, caminho: string): unknown => caminho.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)

function gravar(obj: any, caminho: string, valor: unknown): void {
  const partes = caminho.split('.')
  const ultima = partes.pop()!
  let alvo = obj
  for (const p of partes) alvo = alvo[p] ??= {}
  alvo[ultima] = valor
}

const paraColuna = (v: unknown): unknown => (v === undefined ? null : v)

function deColuna(v: unknown, marcas: string[]): unknown {
  if (v instanceof Date) return v.toISOString()
  if (marcas.includes('ts') && typeof v === 'string') return new Date(v).toISOString()
  return v
}

function linhaDe(colunas: Coluna[], json: any): Linha {
  const linha: Linha = {}
  for (const [coluna, caminho] of colunas) linha[coluna] = paraColuna(ler(json, caminho))
  return linha
}

function jsonDe(colunas: Coluna[], linha: Linha): any {
  const json: any = {}
  for (const [coluna, caminho, ...marcas] of colunas) {
    const v = linha[coluna]
    if ((v === null || v === undefined) && marcas.includes('opt')) continue
    gravar(json, caminho, deColuna(v ?? null, marcas))
  }
  return json
}

export function paraLinhas(t: Tabela, json: any): Linhas {
  const filhos: Record<string, Linha[]> = {}
  for (const f of t.filhos ?? []) {
    const lista: any[] = json[f.campo] ?? []
    filhos[f.tabela] = lista.map((item, posicao) => ({
      [f.fk]: json.id,
      ...(f.escalar ? { [f.escalar]: item } : linhaDe(f.colunas, item)),
      posicao,
    }))
  }
  return { raiz: linhaDe(t.colunas, json), filhos }
}

export function deLinhas(t: Tabela, linhas: Linhas): any {
  const json = jsonDe(t.colunas, linhas.raiz)
  for (const f of t.filhos ?? []) {
    if (f.quando && !f.quando(json)) continue
    const lista = [...(linhas.filhos[f.tabela] ?? [])].sort((a, b) => Number(a.posicao) - Number(b.posicao))
    json[f.campo] = lista.map((l) => (f.escalar ? l[f.escalar] : jsonDe(f.colunas, l)))
  }
  return json
}

export const TABELAS = {
  usuarios: {
    nome: 'usuario',
    colunas: [
      ['id', 'id'],
      ['tipo', 'tipo'],
      ['nome', 'nome'],
      ['email', 'email'],
      ['senha_hash', 'senhaHash'],
      ['ativo', 'ativo'],
      ['turno', 'turno', 'opt'],
      ['limite_desconto_pct', 'limiteDescontoPct', 'opt'],
    ],
    filhos: [
      {
        tabela: 'operador_impressora',
        fk: 'id_usuario',
        campo: 'impressorasAtribuidas',
        colunas: [],
        escalar: 'id_impressora',
        quando: (j) => j.tipo === 'OPERADOR',
      },
    ],
  },
  impressoras: {
    nome: 'impressora',
    colunas: [
      ['id', 'id'],
      ['tipo', 'tipo'],
      ['nome', 'nome'],
      ['modelo', 'modelo'],
      ['volume_x_mm', 'volume.x'],
      ['volume_y_mm', 'volume.y'],
      ['volume_z_mm', 'volume.z'],
      ['temp_max_bico', 'tempMaxBico'],
      ['extrusora_direta', 'extrusoraDireta'],
      ['horas_desde_manutencao', 'horasDesdeManutencao'],
      ['limite_horas_manutencao', 'limiteHorasManutencao'],
      ['status', 'status'],
      ['id_trabalho_atual', 'trabalhoAtualId'],
      ['tempo_troca_manual_min', 'tempoTrocaManualMin', 'opt'],
      ['numero_slots', 'numeroSlots', 'opt'],
      ['purga_por_troca_g', 'purgaPorTrocaG', 'opt'],
    ],
  },
  filamentos: {
    nome: 'filamento',
    colunas: [
      ['id', 'id'],
      ['tipo', 'tipo'],
      ['numero', 'numero'],
      ['marca', 'marca'],
      ['cor', 'cor'],
      ['peso_restante_g', 'pesoRestanteG'],
      ['custo_kg_centavos', 'custoKgCentavos'],
      ['aberto_em', 'abertoEm', 'ts'],
      ['ultima_secagem', 'ultimaSecagem', 'ts'],
      ['dias_max_aberto', 'diasMaxAberto', 'opt'],
      ['horas_validade_secagem', 'horasValidadeSecagem', 'opt'],
      ['temp_bico_min', 'tempBicoMin', 'opt'],
      ['dureza_shore', 'durezaShore', 'opt'],
      ['fator_velocidade', 'fatorVelocidade', 'opt'],
    ],
  },
  pecas: {
    nome: 'produto',
    colunas: [
      ['id', 'id'],
      ['nome', 'nome'],
      ['dim_x_mm', 'dimensoes.x'],
      ['dim_y_mm', 'dimensoes.y'],
      ['dim_z_mm', 'dimensoes.z'],
      ['tempo_base_min', 'tempoBaseMin'],
      ['material_exigido', 'materialExigido'],
      ['trocas_de_cor', 'trocasDeCor'],
      ['preco_centavos', 'precoCentavos'],
    ],
    filhos: [
      {
        tabela: 'produto_cor',
        fk: 'id_produto',
        campo: 'gramasPorCor',
        colunas: [
          ['cor', 'cor'],
          ['gramas', 'gramas'],
        ],
      },
    ],
  },
  clientes: {
    nome: 'cliente',
    colunas: [
      ['id', 'id'],
      ['nome', 'nome'],
      ['contato', 'contato'],
    ],
  },
  pedidos: {
    nome: 'pedido',
    colunas: [
      ['id', 'id'],
      ['numero', 'numero'],
      ['id_cliente', 'clienteId'],
      ['prazo', 'prazo', 'ts'],
      ['desconto_pct', 'descontoPct'],
      ['status', 'status'],
      ['criado_em', 'criadoEm', 'ts'],
      ['precisa_revisao', 'precisaRevisao'],
      ['observacao_revisao', 'observacaoRevisao'],
    ],
    filhos: [
      {
        tabela: 'item_pedido',
        fk: 'id_pedido',
        campo: 'itens',
        temId: true,
        colunas: [
          ['id', 'id'],
          ['id_produto', 'pecaId'],
          ['nome_peca', 'nomePeca'],
          ['quantidade', 'quantidade'],
          ['concluidas', 'concluidas'],
          ['preco_unitario_centavos', 'precoUnitarioCentavos'],
        ],
      },
    ],
  },
  trabalhos: {
    nome: 'tarefa_impressao',
    colunas: [
      ['id', 'id'],
      ['numero', 'numero'],
      ['id_pedido', 'pedidoId'],
      ['id_item_pedido', 'itemId'],
      ['id_produto', 'pecaId'],
      ['id_impressora', 'impressoraId'],
      ['id_operador', 'operadorId'],
      ['status', 'status'],
      ['tentativa', 'tentativa'],
      ['inicio', 'inicio', 'ts'],
      ['fim', 'fim', 'ts'],
      ['tempo_estimado_min', 'tempoEstimadoMin'],
      ['criado_em', 'criadoEm', 'ts'],
    ],
    filhos: [
      {
        tabela: 'alocacao_filamento',
        fk: 'id_tarefa',
        campo: 'alocacoes',
        colunas: [
          ['id_filamento', 'filamentoId'],
          ['cor', 'cor'],
          ['gramas_previstas', 'gramasPrevistas'],
          ['gramas_consumidas', 'gramasConsumidas'],
          ['custo_kg_centavos', 'custoKgCentavos'],
        ],
      },
    ],
  },
  manutencoes: {
    nome: 'manutencao',
    colunas: [
      ['id', 'id'],
      ['id_impressora', 'impressoraId'],
      ['tipo', 'tipo'],
      ['data', 'data', 'ts'],
      ['responsavel', 'responsavel'],
      ['horas_no_momento', 'horasNoMomento'],
      ['observacao', 'observacao'],
      ['aplicada', 'aplicada'],
    ],
  },
  falhas: {
    nome: 'registro_falha',
    colunas: [
      ['id', 'id'],
      ['id_tarefa', 'trabalhoId'],
      ['id_impressora', 'impressoraId'],
      ['id_pedido', 'pedidoId'],
      ['motivo', 'motivo'],
      ['progresso_pct', 'progressoPct'],
      ['tentativa', 'tentativa'],
      ['data', 'data', 'ts'],
      ['registrado_por', 'registradoPor'],
    ],
    filhos: [
      {
        tabela: 'registro_falha_perda',
        fk: 'id_registro_falha',
        campo: 'perdas',
        colunas: [
          ['id_filamento', 'filamentoId'],
          ['gramas', 'gramas'],
          ['custo_centavos', 'custoCentavos'],
        ],
      },
    ],
  },
} satisfies Record<string, Tabela>

export type NomeRepositorio = keyof typeof TABELAS
