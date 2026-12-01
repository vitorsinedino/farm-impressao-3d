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

  /** Progresso estimado de um trabalho imprimindo, pelo tempo decorrido. */
  static progresso(t: { status: StatusTrabalho; inicio: string | null; tempoEstimadoMin: number | null }, agora = Date.now()): number {
    if (t.status !== StatusTrabalho.IMPRIMINDO || !t.inicio || !t.tempoEstimadoMin) return 0
    const pct = ((agora - new Date(t.inicio).getTime()) / (t.tempoEstimadoMin * 60_000)) * 100
    return Math.max(0, Math.min(99, Math.round(pct)))
  }

  /** RN13: fila ordenada pelo prazo do pedido. Os finalizados vêm depois, só para consulta. */
  fila(usuario: Usuario) {
    const pedidos = new Map(this.r.pedidos.listar().map((p) => [p.id, p]))
    const clientes = new Map(this.r.clientes.listar().map((c) => [c.id, c]))
    const pecas = new Map(this.r.pecas.listar().map((p) => [p.id, p]))
    const impressoras = this.r.impressoras.listar()
    const usuarios = new Map(this.r.usuarios.listar().map((u) => [u.id, u]))
    const falhas = this.r.falhas.listar()
    const todos = this.r.trabalhos.listar()
    const ativos = (t: { status: StatusTrabalho }) => STATUS_NA_FILA.includes(t.status)

    return todos
      .filter((t) => ativos(t) || t.status === StatusTrabalho.CONCLUIDO || t.status === StatusTrabalho.CANCELADO)
      .sort((a, b) => {
        if (ativos(a) !== ativos(b)) return ativos(a) ? -1 : 1
        const pa = pedidos.get(a.pedidoId)?.prazo ?? ''
        const pb = pedidos.get(b.pedidoId)?.prazo ?? ''
        return pa.localeCompare(pb) || a.numero - b.numero
      })
      .map((t, posicao) => {
        const pedido = pedidos.get(t.pedidoId)
        const peca = pecas.get(t.pecaId)
        const item = pedido?.itens.find((i) => i.id === t.itemId)
        const irmaos = todos.filter((x) => x.itemId === t.itemId).sort((a, b) => a.numero - b.numero)
        const impressora = impressoras.find((i) => i.id === t.impressoraId)
        const minhasFalhas = falhas.filter((f) => f.trabalhoId === t.id).sort((a, b) => b.data.localeCompare(a.data))
        const compativeis = peca
          ? impressoras.filter((i) => i.status !== StatusImpressora.DESATIVADA && i.aceita(peca))
          : []
        return {
          ...t.toJSON(),
          posicao: posicao + 1,
          unidade: `${irmaos.indexOf(t) + 1}/${item?.quantidade ?? irmaos.length}`,
          prazo: pedido?.prazo ?? null,
          pedidoNumero: pedido?.numero ?? 0,
          clienteNome: pedido ? clientes.get(pedido.clienteId)?.nome ?? '' : '',
          pedidoStatus: pedido?.status ?? null,
          peca: peca?.toJSON() ?? null,
          impressoraNome: impressora?.nome ?? null,
          impressoraModelo: impressora?.modelo ?? null,
          operadorNome: t.operadorId ? usuarios.get(t.operadorId)?.nome ?? null : null,
          progressoPct: TrabalhoService.progresso(t),
          gramasConsumidas: t.gramasConsumidas(),
          ultimaFalha: minhasFalhas[0]?.toJSON() ?? null,
          falhas: minhasFalhas.length,
          compativeis: {
            total: compativeis.length,
            livres: compativeis.filter((i) => i.status === StatusImpressora.DISPONIVEL && !i.precisaManutencao()).length,
            minhasLivres: compativeis.filter((i) => i.status === StatusImpressora.DISPONIVEL && !i.precisaManutencao() && usuario.podeOperar(i)).length,
            modelos: [...new Set(compativeis.map((i) => i.modelo || i.tipo))],
          },
        }
      })
  }

  /** Opções para a tela Iniciar trabalho: impressoras com o motivo de bloqueio e carretéis com o estado. */
  opcoes(usuario: Usuario, id: string) {
    const t = this.r.trabalhos.buscar(id)
    const peca = this.r.pecas.buscar(t.pecaId)
    const item = this.fila(usuario).find((x) => x.id === id)
    const filamentos = this.r.filamentos.listar()
    // Impressora "ideal" só para separar o problema de umidade do problema de compatibilidade
    const ideal = { tempMaxBico: 999, extrusoraDireta: true, nome: '' } as never
    const impressoras = this.r.impressoras.listar().map((i) => {
      let motivo: string | null = i.motivoRecusa(peca)
      let regra = motivo ? 'PecaIncompativelError' : null
      if (!motivo && i.status === StatusImpressora.DESATIVADA) [motivo, regra] = ['Desativada', 'ImpressoraIndisponivelError']
      if (!motivo && i.precisaManutencao()) [motivo, regra] = [`Manutenção pendente, ${Math.round(i.horasDesdeManutencao)} de ${i.limiteHorasManutencao} h (RN04)`, 'ManutencaoPendenteError']
      if (!motivo && i.status !== StatusImpressora.DISPONIVEL) [motivo, regra] = [i.status === StatusImpressora.IMPRIMINDO ? 'Imprimindo outro trabalho (RN05)' : 'Em manutenção', 'ImpressoraIndisponivelError']
      return {
        id: i.id,
        nome: i.nome,
        modelo: i.modelo,
        tipo: i.tipo,
        status: i.status,
        atribuida: usuario.podeOperar(i),
        motivo,
        regra,
        recusa: !i.aceita(peca),
        desperdicioG: i.aceita(peca) ? i.calcularDesperdicio(peca) : 0,
        tempoEstimadoMin: i.aceita(peca) ? i.estimarTempo(peca) : null,
        slots: i.tipo === 'MULTICOR' ? (i as unknown as { numeroSlots: number }).numeroSlots : 1,
        purgaPorTrocaG: i.tipo === 'MULTICOR' ? (i as unknown as { purgaPorTrocaG: number }).purgaPorTrocaG : 0,
      }
    })
    const cores = peca.gramasPorCor.map((g) => ({
      cor: g.cor,
      gramas: g.gramas,
      carreteis: filamentos
        .filter((f) => f.cor.toLowerCase() === g.cor.toLowerCase() && f.pesoRestanteG > 0)
        .map((f) => {
          let problema: string | null = null
          let regra: string | null = null
          if (f.material !== peca.materialExigido) [problema, regra] = [`É ${f.material} e a peça exige ${peca.materialExigido}`, 'MaterialIncompativelError']
          else {
            try {
              f.validarUso(ideal)
            } catch (e) {
              ;[problema, regra] = [(e as Error).message, (e as Error).name]
            }
          }
          return {
            id: f.id,
            numero: f.numero,
            material: f.material,
            descricao: f.descricao,
            marca: f.marca,
            pesoRestanteG: f.pesoRestanteG,
            abertoEm: f.abertoEm,
            ultimaSecagem: f.ultimaSecagem,
            problema,
            regra,
          }
        })
        .sort((a, b) => Number(!!a.problema) - Number(!!b.problema) || Number(!a.abertoEm) - Number(!b.abertoEm) || a.numero - b.numero),
    }))
    return { trabalho: item, peca: peca.toJSON(), impressoras, cores }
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
