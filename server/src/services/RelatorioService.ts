import { Acao, StatusImpressora, StatusPedido, StatusTrabalho, type Usuario } from '../domain/index.js'
import type { Repositorios } from '../repositories/index.js'

export const LIMITE_ESTOQUE_BAIXO_G = Number(process.env.LIMITE_ESTOQUE_BAIXO_G ?? 250)
/** A partir de quantos % do limite de horas o painel já avisa da manutenção. */
export const ALERTA_MANUTENCAO_PCT = 90

/** F20, F21 e o painel. */
export class RelatorioService {
  constructor(private readonly r: Repositorios) {}

  /** F20: consumo e custo de material por pedido, separando o que foi perdido em falhas. */
  consumo(usuario: Usuario) {
    usuario.garantir(Acao.VER_RELATORIOS)
    const clientes = new Map(this.r.clientes.listar().map((c) => [c.id, c.nome]))
    const trabalhos = this.r.trabalhos.listar()
    const falhas = this.r.falhas.listar()
    return this.r.pedidos
      .listar()
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
      .map((p) => {
        const meus = trabalhos.filter((t) => t.pedidoId === p.id)
        const minhasFalhas = falhas.filter((f) => f.pedidoId === p.id)
        // Trabalho que falhou e foi cancelado na 3a vez tem o consumo inteiro no RegistroFalha
        const produtivos = meus.filter((t) => t.status !== StatusTrabalho.CANCELADO && t.status !== StatusTrabalho.FALHOU)
        const gramasProducao = produtivos.reduce((s, t) => s + t.gramasConsumidas(), 0)
        const custoProducao = produtivos.reduce((s, t) => s + t.alocacoes.reduce((x, a) => x + a.custoConsumido(), 0), 0)
        const gramasPerdidas = minhasFalhas.reduce((s, f) => s + f.gramasPerdidas, 0)
        const custoPerdido = minhasFalhas.reduce((s, f) => s + f.custoPerdido(), 0)
        return {
          pedidoId: p.id,
          clienteNome: clientes.get(p.clienteId) ?? '(removido)',
          status: p.status,
          prazo: p.prazo,
          totalCentavos: p.total(),
          gramasProducao,
          custoProducaoCentavos: custoProducao,
          gramasPerdidas,
          custoPerdidoCentavos: custoPerdido,
          falhas: minhasFalhas.length,
          margemMaterialCentavos: p.total() - custoProducao - custoPerdido,
        }
      })
  }

  /** F21: falhas agrupadas por impressora e por motivo. */
  falhas(usuario: Usuario) {
    usuario.garantir(Acao.VER_RELATORIOS)
    const impressoras = new Map(this.r.impressoras.listar().map((i) => [i.id, i.nome]))
    const grupos = new Map<string, { impressoraId: string | null; impressoraNome: string; quantidade: number; gramasPerdidas: number; custoPerdidoCentavos: number; porMotivo: Record<string, number> }>()
    for (const f of this.r.falhas.listar()) {
      const chave = f.impressoraId ?? 'sem-impressora'
      const g = grupos.get(chave) ?? {
        impressoraId: f.impressoraId,
        impressoraNome: f.impressoraId ? impressoras.get(f.impressoraId) ?? '(removida)' : '—',
        quantidade: 0,
        gramasPerdidas: 0,
        custoPerdidoCentavos: 0,
        porMotivo: {},
      }
      g.quantidade++
      g.gramasPerdidas += f.gramasPerdidas
      g.custoPerdidoCentavos += f.custoPerdido()
      g.porMotivo[f.motivo] = (g.porMotivo[f.motivo] ?? 0) + 1
      grupos.set(chave, g)
    }
    return {
      porImpressora: [...grupos.values()].sort((a, b) => b.quantidade - a.quantidade),
      recentes: this.r.falhas
        .listar()
        .sort((a, b) => b.data.localeCompare(a.data))
        .slice(0, 20)
        .map((f) => ({ ...f.toJSON(), impressoraNome: f.impressoraId ? impressoras.get(f.impressoraId) ?? '(removida)' : '—' })),
    }
  }

  /** F21: carretéis abaixo do limite de estoque. */
  estoqueBaixo() {
    return {
      limiteG: LIMITE_ESTOQUE_BAIXO_G,
      filamentos: this.r.filamentos
        .listar()
        .filter((f) => f.pesoRestanteG < LIMITE_ESTOQUE_BAIXO_G)
        .sort((a, b) => a.pesoRestanteG - b.pesoRestanteG)
        .map((f) => ({ id: f.id, descricao: f.descricao, material: f.material, cor: f.cor, pesoRestanteG: f.pesoRestanteG })),
    }
  }

  painel() {
    const impressoras = this.r.impressoras.listar()
    const trabalhos = this.r.trabalhos.listar()
    const pecas = new Map(this.r.pecas.listar().map((p) => [p.id, p.nome]))
    const pedidos = this.r.pedidos.listar()
    const alertas: { tipo: string; mensagem: string }[] = []

    for (const i of impressoras) {
      const pct = (i.horasDesdeManutencao / i.limiteHorasManutencao) * 100
      if (i.precisaManutencao()) alertas.push({ tipo: 'MANUTENCAO', mensagem: `${i.nome} atingiu o limite de horas e está bloqueada até registrar manutenção` })
      else if (pct >= ALERTA_MANUTENCAO_PCT) alertas.push({ tipo: 'MANUTENCAO', mensagem: `${i.nome} está com ${Math.round(pct)}% das horas até a manutenção` })
    }
    for (const f of this.estoqueBaixo().filamentos) {
      alertas.push({ tipo: 'ESTOQUE', mensagem: `${f.descricao} com ${f.pesoRestanteG} g` })
    }
    for (const p of pedidos.filter((p) => p.precisaRevisao && p.estaAtivo())) {
      alertas.push({ tipo: 'REVISAO', mensagem: `Pedido de prazo ${p.prazo.slice(0, 10)} precisa de revisão: ${p.observacaoRevisao ?? ''}` })
    }

    const contar = (s: StatusTrabalho) => trabalhos.filter((t) => t.status === s).length
    return {
      impressoras: impressoras.map((i) => ({
        ...i.toJSON(),
        precisaManutencao: i.precisaManutencao(),
        trabalhoPeca: i.trabalhoAtualId ? pecas.get(trabalhos.find((t) => t.id === i.trabalhoAtualId)?.pecaId ?? '') ?? null : null,
      })),
      emAndamento: trabalhos
        .filter((t) => t.status === StatusTrabalho.IMPRIMINDO || t.status === StatusTrabalho.POS_PROCESSAMENTO)
        .map((t) => ({
          id: t.id,
          status: t.status,
          peca: pecas.get(t.pecaId) ?? '',
          impressora: impressoras.find((i) => i.id === t.impressoraId)?.nome ?? '',
          inicio: t.inicio,
          tempoEstimadoMin: t.tempoEstimadoMin,
        })),
      contadores: {
        naFila: contar(StatusTrabalho.NA_FILA),
        imprimindo: contar(StatusTrabalho.IMPRIMINDO),
        posProcessamento: contar(StatusTrabalho.POS_PROCESSAMENTO),
        falhou: contar(StatusTrabalho.FALHOU),
        impressorasDisponiveis: impressoras.filter((i) => i.status === StatusImpressora.DISPONIVEL).length,
        pedidosAbertos: pedidos.filter((p) => p.status === StatusPedido.ABERTO || p.status === StatusPedido.EM_PRODUCAO).length,
      },
      alertas,
    }
  }
}
