import {
  Acao,
  Administrador,
  Cliente,
  EntidadeEmUsoError,
  Filamento,
  Impressora,
  Manutencao,
  Operador,
  Peca,
  TipoManutencao,
  Usuario,
  ValidacaoError,
  proximoNumero,
  type Material,
} from '../domain/index.js'
import type { Repositorios } from '../repositories/index.js'

/**
 * Cadastros (F01 a F06) e as regras de remoção da RN16: nada que tenha
 * trabalho ou pedido ativo vinculado pode ser removido.
 */
export class CadastroService {
  constructor(private readonly r: Repositorios) {}

  private trabalhosAtivos() {
    return this.r.trabalhos.listar().filter((t) => t.estaAtivo())
  }

  // ---------- Impressoras (F01, F18) ----------
  criarImpressora(usuario: Usuario, dados: any): Impressora {
    usuario.garantir(Acao.GERENCIAR_IMPRESSORAS)
    const i = Impressora.fromJSON({ ...dados, id: undefined, status: undefined, trabalhoAtualId: null })
    this.r.impressoras.salvar(i)
    return i
  }

  atualizarImpressora(usuario: Usuario, id: string, dados: any): Impressora {
    usuario.garantir(Acao.GERENCIAR_IMPRESSORAS)
    const atual = this.r.impressoras.buscar(id)
    const { ativa, ...resto } = dados
    const i = Impressora.fromJSON({
      ...atual.toJSON(),
      ...resto,
      id,
      tipo: atual.tipo,
      status: atual.status,
      trabalhoAtualId: atual.trabalhoAtualId,
    })
    if (ativa === false) i.desativar()
    if (ativa === true) i.reativar()
    this.r.impressoras.salvar(i)
    return i
  }

  removerImpressora(usuario: Usuario, id: string): void {
    usuario.garantir(Acao.GERENCIAR_IMPRESSORAS)
    const i = this.r.impressoras.buscar(id)
    if (i.trabalhoAtualId || this.trabalhosAtivos().some((t) => t.impressoraId === id)) {
      throw new EntidadeEmUsoError(`${i.nome} tem trabalho ativo vinculado`)
    }
    this.r.impressoras.remover(id)
    const operadores = this.r.usuarios.listar().filter((u): u is Operador => u instanceof Operador && u.impressorasAtribuidas.includes(id))
    operadores.forEach((o) => o.desatribuirImpressora(id))
    if (operadores.length) this.r.usuarios.salvar(...operadores)
  }

  registrarManutencao(usuario: Usuario, impressoraId: string, dados: { tipo: TipoManutencao; observacao?: string }) {
    usuario.garantir(Acao.REGISTRAR_MANUTENCAO)
    const impressora = this.r.impressoras.buscar(impressoraId)
    const m = new Manutencao({ impressoraId, tipo: dados.tipo, observacao: dados.observacao, responsavel: usuario.nome })
    m.aplicar(impressora)
    this.r.impressoras.salvar(impressora)
    this.r.manutencoes.salvar(m)
    return { manutencao: m, impressora }
  }

  historicoManutencao(impressoraId: string) {
    return this.r.manutencoes
      .listar()
      .filter((m) => m.impressoraId === impressoraId)
      .sort((a, b) => b.data.localeCompare(a.data))
  }

  // ---------- Filamentos (F02, F19) ----------
  criarFilamento(usuario: Usuario, dados: any): Filamento {
    usuario.garantir(Acao.GERENCIAR_FILAMENTOS)
    const f = Filamento.fromJSON({ ...dados, tipo: dados.material, id: undefined, numero: proximoNumero(this.r.filamentos.listar()) })
    this.r.filamentos.salvar(f)
    return f
  }

  /** Inclui o ajuste de inventário por pesagem (situação de risco 5): rota só de Administrador. */
  atualizarFilamento(usuario: Usuario, id: string, dados: any): Filamento {
    usuario.garantir(Acao.GERENCIAR_FILAMENTOS)
    const atual = this.r.filamentos.buscar(id)
    const f = Filamento.fromJSON({ ...atual.toJSON(), ...dados, id, tipo: atual.material })
    this.r.filamentos.salvar(f)
    return f
  }

  removerFilamento(usuario: Usuario, id: string): void {
    usuario.garantir(Acao.GERENCIAR_FILAMENTOS)
    const f = this.r.filamentos.buscar(id)
    if (this.trabalhosAtivos().some((t) => t.alocacoes.some((a) => a.filamentoId === id))) {
      throw new EntidadeEmUsoError(`${f.descricao} está alocado a um trabalho ativo`)
    }
    this.r.filamentos.remover(id)
  }

  registrarSecagem(usuario: Usuario, id: string): Filamento {
    usuario.garantir(Acao.REGISTRAR_SECAGEM)
    const f = this.r.filamentos.buscar(id)
    f.registrarSecagem()
    this.r.filamentos.salvar(f)
    return f
  }

  // ---------- Peças (F03) ----------
  criarPeca(usuario: Usuario, dados: any): Peca {
    usuario.garantir(Acao.GERENCIAR_PECAS)
    const p = new Peca({ ...dados, id: undefined })
    this.r.pecas.salvar(p)
    return p
  }

  atualizarPeca(usuario: Usuario, id: string, dados: any): Peca {
    usuario.garantir(Acao.GERENCIAR_PECAS)
    const atual = this.r.pecas.buscar(id)
    const emUso = this.trabalhosAtivos().some((t) => t.pecaId === id)
    if (emUso && dados.gramasPorCor && JSON.stringify(dados.gramasPorCor) !== JSON.stringify(atual.gramasPorCor)) {
      throw new EntidadeEmUsoError('Não dá para mudar as cores de uma peça com trabalho ativo')
    }
    const p = new Peca({ ...atual.toJSON(), ...dados, id, materialExigido: (dados.materialExigido ?? atual.materialExigido) as Material })
    this.r.pecas.salvar(p)
    return p
  }

  removerPeca(usuario: Usuario, id: string): void {
    usuario.garantir(Acao.GERENCIAR_PECAS)
    const p = this.r.pecas.buscar(id)
    const pedidoAtivo = this.r.pedidos.listar().some((pd) => pd.estaAtivo() && pd.itens.some((i) => i.pecaId === id))
    if (pedidoAtivo || this.trabalhosAtivos().some((t) => t.pecaId === id)) {
      throw new EntidadeEmUsoError(`A peça ${p.nome} está em pedido ou trabalho ativo`)
    }
    this.r.pecas.remover(id)
  }

  // ---------- Clientes (F04) ----------
  criarCliente(usuario: Usuario, dados: { nome: string; contato: string }): Cliente {
    usuario.garantir(Acao.GERENCIAR_CLIENTES)
    const c = new Cliente({ nome: dados.nome, contato: dados.contato })
    this.r.clientes.salvar(c)
    return c
  }

  atualizarCliente(usuario: Usuario, id: string, dados: { nome?: string; contato?: string }): Cliente {
    usuario.garantir(Acao.GERENCIAR_CLIENTES)
    const atual = this.r.clientes.buscar(id)
    const c = new Cliente({ ...atual.toJSON(), ...dados, id })
    this.r.clientes.salvar(c)
    return c
  }

  removerCliente(usuario: Usuario, id: string): void {
    usuario.garantir(Acao.GERENCIAR_CLIENTES)
    const c = this.r.clientes.buscar(id)
    if (c.temPedidoAberto(this.r.pedidos.listar())) {
      throw new EntidadeEmUsoError(`${c.nome} tem pedido ativo`)
    }
    this.r.clientes.remover(id)
  }

  // ---------- Usuários (F06) ----------
  criarUsuario(usuario: Usuario, dados: any): Usuario {
    usuario.garantir(Acao.GERENCIAR_USUARIOS)
    const email = Usuario.normalizarEmail(dados.email)
    if (this.r.usuarios.listar().some((u) => u.email === email)) throw new ValidacaoError('Já existe um usuário com esse e-mail')
    this.validarImpressoras(dados.impressorasAtribuidas)
    const novo = Usuario.fromJSON({ ...dados, id: undefined, email, senhaHash: Usuario.gerarHash(dados.senha) })
    this.r.usuarios.salvar(novo)
    return novo
  }

  atualizarUsuario(usuario: Usuario, id: string, dados: any): Usuario {
    usuario.garantir(Acao.GERENCIAR_USUARIOS)
    const atual = this.r.usuarios.buscar(id)
    if (id === usuario.id && dados.ativo === false) throw new ValidacaoError('Você não pode desativar a si mesmo')
    if (dados.email) {
      const email = Usuario.normalizarEmail(dados.email)
      if (this.r.usuarios.listar().some((u) => u.email === email && u.id !== id)) throw new ValidacaoError('Já existe um usuário com esse e-mail')
    }
    this.validarImpressoras(dados.impressorasAtribuidas)
    const { senha, ...resto } = dados
    const u = Usuario.fromJSON({ ...atual.toJSON(), ...resto, id, tipo: atual.tipo })
    if (senha) u.definirSenha(senha)
    this.r.usuarios.salvar(u)
    return u
  }

  removerUsuario(usuario: Usuario, id: string): void {
    usuario.garantir(Acao.GERENCIAR_USUARIOS)
    if (id === usuario.id) throw new ValidacaoError('Você não pode remover a si mesmo')
    const alvo = this.r.usuarios.buscar(id)
    if (this.trabalhosAtivos().some((t) => t.operadorId === id)) {
      throw new EntidadeEmUsoError(`${alvo.nome} tem trabalho ativo; desative o usuário em vez de remover`)
    }
    if (alvo instanceof Administrador && this.r.usuarios.listar().filter((u) => u instanceof Administrador && u.ativo).length <= 1) {
      throw new EntidadeEmUsoError('O sistema precisa de pelo menos um Administrador ativo')
    }
    this.r.usuarios.remover(id)
  }

  private validarImpressoras(ids?: string[]): void {
    for (const id of ids ?? []) this.r.impressoras.buscar(id)
  }
}
