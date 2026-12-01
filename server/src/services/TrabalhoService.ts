import {
  MotivoFalha,
  StatusImpressora,
  StatusTrabalho,
  type Filamento,
  type Usuario,
} from '../domain/index.js'
import type { Repositorios } from '../repositories/index.js'

const STATUS_NA_FILA = [StatusTrabalho.NA_FILA, StatusTrabalho.IMPRIMINDO, StatusTrabalho.POS_PROCESSAMENTO, StatusTrabalho.FALHOU]

/** Fila e ações do TrabalhoImpressao: F09 a F14. O service busca, chama a entidade e salva. */
export class TrabalhoService {
  constructor(private readonly r: Repositorios) {}

  /** RN13: fila ordenada pelo prazo do pedido, com impressoras e carretéis candidatos. */
  fila(usuario: Usuario) {
    const pedidos = new Map(this.r.pedidos.listar().map((p) => [p.id, p]))
    const clientes = new Map(this.r.clientes.listar().map((c) => [c.id, c]))
    const pecas = new Map(this.r.pecas.listar().map((p) => [p.id, p]))
    const impressoras = this.r.impressoras.listar()
    const filamentos = this.r.filamentos.listar()
    const usuarios = new Map(this.r.usuarios.listar().map((u) => [u.id, u]))

    return this.r.trabalhos
      .listar()
      .filter((t) => STATUS_NA_FILA.includes(t.status))
      .sort((a, b) => {
        const pa = pedidos.get(a.pedidoId)?.prazo ?? ''
        const pb = pedidos.get(b.pedidoId)?.prazo ?? ''
        return pa.localeCompare(pb) || a.criadoEm.localeCompare(b.criadoEm)
      })
      .map((t, posicao) => {
        const pedido = pedidos.get(t.pedidoId)
        const peca = pecas.get(t.pecaId)
        const impressora = impressoras.find((i) => i.id === t.impressoraId)
        return {
          ...t.toJSON(),
          posicao: posicao + 1,
          prazo: pedido?.prazo ?? null,
          clienteNome: pedido ? clientes.get(pedido.clienteId)?.nome ?? '' : '',
          pedidoStatus: pedido?.status ?? null,
          peca: peca?.toJSON() ?? null,
          impressoraNome: impressora?.nome ?? null,
          operadorNome: t.operadorId ? usuarios.get(t.operadorId)?.nome ?? null : null,
          impressorasCompativeis: peca
            ? impressoras
                .filter((i) => i.status !== StatusImpressora.DESATIVADA && i.aceita(peca))
                .map((i) => ({
                  id: i.id,
                  nome: i.nome,
                  tipo: i.tipo,
                  status: i.status,
                  disponivel: i.status === StatusImpressora.DISPONIVEL && !i.precisaManutencao(),
                  atribuida: usuario.podeOperar(i),
                  tempoEstimadoMin: i.estimarTempo(peca),
                }))
            : [],
          carreteisPorCor: peca
            ? peca.gramasPorCor.map((g) => ({
                cor: g.cor,
                gramas: g.gramas,
                carreteis: filamentos
                  .filter((f) => f.material === peca.materialExigido && f.cor.toLowerCase() === g.cor.toLowerCase())
                  .map((f) => ({ id: f.id, descricao: f.descricao, pesoRestanteG: f.pesoRestanteG, ultimaSecagem: f.ultimaSecagem })),
              }))
            : [],
        }
      })
  }

  iniciar(usuario: Usuario, id: string, dados: { impressoraId: string; carreteis: { cor: string; filamentoId: string }[] }) {
    const t = this.r.trabalhos.buscar(id)
    const impressora = this.r.impressoras.buscar(dados.impressoraId)
    const peca = this.r.pecas.buscar(t.pecaId)
    const pedido = this.r.pedidos.buscar(t.pedidoId)
    const carreteis = dados.carreteis.map((c) => ({ cor: c.cor, filamento: this.r.filamentos.buscar(c.filamentoId) }))
    t.iniciar({ usuario, impressora, peca, pedido, carreteis })
    this.r.trabalhos.salvar(t)
    this.r.impressoras.salvar(impressora)
    this.r.pedidos.salvar(pedido)
    return t
  }

  private filamentosDo(t: { alocacoes: { filamentoId: string }[] }): Filamento[] {
    return t.alocacoes.map((a) => this.r.filamentos.buscar(a.filamentoId))
  }

  concluirImpressao(usuario: Usuario, id: string) {
    const t = this.r.trabalhos.buscar(id)
    const impressora = t.impressoraId ? this.r.impressoras.buscar(t.impressoraId) : undefined
    const filamentos = this.filamentosDo(t)
    t.concluirImpressao(usuario, impressora, filamentos)
    this.r.trabalhos.salvar(t)
    if (impressora) this.r.impressoras.salvar(impressora)
    if (filamentos.length) this.r.filamentos.salvar(...filamentos)
    return t
  }

  finalizar(usuario: Usuario, id: string) {
    const t = this.r.trabalhos.buscar(id)
    const pedido = this.r.pedidos.buscar(t.pedidoId)
    t.finalizar(usuario, pedido)
    this.r.trabalhos.salvar(t)
    this.r.pedidos.salvar(pedido)
    return { trabalho: t, pedido }
  }

  falhar(usuario: Usuario, id: string, dados: { motivo: MotivoFalha; progressoPct: number }) {
    const t = this.r.trabalhos.buscar(id)
    const pedido = this.r.pedidos.buscar(t.pedidoId)
    const impressora = t.status === StatusTrabalho.IMPRIMINDO && t.impressoraId ? this.r.impressoras.buscar(t.impressoraId) : undefined
    const filamentos = this.filamentosDo(t)
    const registro = t.falhar(usuario, dados.motivo, dados.progressoPct, { impressora, filamentos, pedido })
    this.r.trabalhos.salvar(t)
    if (impressora) this.r.impressoras.salvar(impressora)
    if (filamentos.length) this.r.filamentos.salvar(...filamentos)
    this.r.pedidos.salvar(pedido)
    this.r.falhas.salvar(registro)
    return { trabalho: t, registro }
  }

  reenfileirar(usuario: Usuario, id: string) {
    const t = this.r.trabalhos.buscar(id)
    t.reenfileirar(usuario)
    this.r.trabalhos.salvar(t)
    return t
  }

  cancelar(usuario: Usuario, id: string) {
    const t = this.r.trabalhos.buscar(id)
    const impressora = t.status === StatusTrabalho.IMPRIMINDO && t.impressoraId ? this.r.impressoras.buscar(t.impressoraId) : undefined
    t.cancelar(usuario, impressora)
    this.r.trabalhos.salvar(t)
    if (impressora) this.r.impressoras.salvar(impressora)
    return t
  }

  /**
   * Situação de risco 2: se o serviço reiniciou no meio de uma gravação, impressora
   * IMPRIMINDO sem trabalho imprimindo volta a ficar livre.
   */
  reconciliar(): number {
    const imprimindo = new Set(
      this.r.trabalhos.listar().filter((t) => t.status === StatusTrabalho.IMPRIMINDO).map((t) => t.impressoraId),
    )
    const presas = this.r.impressoras
      .listar()
      .filter((i) => i.status === StatusImpressora.IMPRIMINDO && !imprimindo.has(i.id))
    presas.forEach((i) => i.liberar())
    if (presas.length) this.r.impressoras.salvar(...presas)
    return presas.length
  }
}
