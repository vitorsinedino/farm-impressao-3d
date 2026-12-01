import { Router, type NextFunction, type Request, type Response } from 'express'
import { exigir, type Autenticacao } from '../auth/index.js'
import { Acao, ErroDeDominio } from '../domain/index.js'
import type { Repositorios } from '../repositories/index.js'
import type { Servicos } from '../services/index.js'
import * as s from './schemas.js'

const u = (req: Request) => req.usuario!
const id = (req: Request) => String(req.params.id)

export function criarRotas(r: Repositorios, sv: Servicos, auth: Autenticacao): Router {
  const api = Router()

  // ---------- Sessão (F07) ----------
  api.post('/auth/login', (req, res) => {
    const { email, senha } = s.validar(s.loginSchema, req.body)
    const { usuario, token } = auth.login(email, senha)
    auth.definirCookie(res, token)
    res.json(usuario.toPublico())
  })
  api.post('/auth/logout', (_req, res) => {
    auth.limparCookie(res)
    res.status(204).end()
  })

  api.use(auth.exigirLogin)
  api.get('/auth/me', (req, res) => {
    res.json(u(req).toPublico())
  })

  api.get('/painel', (req, res) => {
    res.json(sv.relatorios.painel(u(req)))
  })

  // ---------- Impressoras (F01, F18) ----------
  api.get('/impressoras', (_req, res) => {
    res.json(r.impressoras.listar().map((i) => ({ ...i.toJSON(), precisaManutencao: i.precisaManutencao() })))
  })
  api.get('/impressoras/:id', (req, res) => {
    const i = r.impressoras.buscar(id(req))
    res.json({ ...i.toJSON(), precisaManutencao: i.precisaManutencao(), manutencoes: sv.cadastros.historicoManutencao(i.id) })
  })
  api.post('/impressoras', exigir(Acao.GERENCIAR_IMPRESSORAS), (req, res) => {
    res.status(201).json(sv.cadastros.criarImpressora(u(req), s.validar(s.impressoraCriarSchema, req.body)))
  })
  api.put('/impressoras/:id', exigir(Acao.GERENCIAR_IMPRESSORAS), (req, res) => {
    res.json(sv.cadastros.atualizarImpressora(u(req), id(req), s.validar(s.impressoraAtualizarSchema, req.body)))
  })
  api.delete('/impressoras/:id', exigir(Acao.GERENCIAR_IMPRESSORAS), (req, res) => {
    sv.cadastros.removerImpressora(u(req), id(req))
    res.status(204).end()
  })
  api.get('/impressoras/:id/manutencoes', (req, res) => {
    r.impressoras.buscar(id(req))
    res.json(sv.cadastros.historicoManutencao(id(req)))
  })
  api.post('/impressoras/:id/manutencoes', exigir(Acao.REGISTRAR_MANUTENCAO), (req, res) => {
    const { manutencao, impressora } = sv.cadastros.registrarManutencao(u(req), id(req), s.validar(s.manutencaoSchema, req.body))
    res.status(201).json({ manutencao, impressora })
  })

  // ---------- Filamentos (F02, F19) ----------
  api.get('/filamentos', (_req, res) => {
    res.json(r.filamentos.listar().map((f) => ({ ...f.toJSON(), material: f.material, descricao: f.descricao })))
  })
  api.get('/filamentos/:id', (req, res) => {
    const f = r.filamentos.buscar(id(req))
    res.json({ ...f.toJSON(), material: f.material, descricao: f.descricao })
  })
  api.post('/filamentos', exigir(Acao.GERENCIAR_FILAMENTOS), (req, res) => {
    res.status(201).json(sv.cadastros.criarFilamento(u(req), s.validar(s.filamentoCriarSchema, req.body)))
  })
  api.put('/filamentos/:id', exigir(Acao.GERENCIAR_FILAMENTOS), (req, res) => {
    res.json(sv.cadastros.atualizarFilamento(u(req), id(req), s.validar(s.filamentoAtualizarSchema, req.body)))
  })
  api.delete('/filamentos/:id', exigir(Acao.GERENCIAR_FILAMENTOS), (req, res) => {
    sv.cadastros.removerFilamento(u(req), id(req))
    res.status(204).end()
  })
  api.post('/filamentos/:id/secagem', exigir(Acao.REGISTRAR_SECAGEM), (req, res) => {
    res.json(sv.cadastros.registrarSecagem(u(req), id(req)))
  })

  // ---------- Peças (F03) ----------
  api.get('/pecas', (_req, res) => {
    res.json(r.pecas.listar().map((p) => ({ ...p.toJSON(), totalGramas: p.totalGramas() })))
  })
  api.get('/pecas/:id', (req, res) => {
    res.json(r.pecas.buscar(id(req)))
  })
  api.post('/pecas', exigir(Acao.GERENCIAR_PECAS), (req, res) => {
    res.status(201).json(sv.cadastros.criarPeca(u(req), s.validar(s.pecaSchema, req.body)))
  })
  api.put('/pecas/:id', exigir(Acao.GERENCIAR_PECAS), (req, res) => {
    res.json(sv.cadastros.atualizarPeca(u(req), id(req), s.validar(s.pecaAtualizarSchema, req.body)))
  })
  api.delete('/pecas/:id', exigir(Acao.GERENCIAR_PECAS), (req, res) => {
    sv.cadastros.removerPeca(u(req), id(req))
    res.status(204).end()
  })

  // ---------- Clientes (F04) ----------
  api.get('/clientes', (_req, res) => {
    res.json(r.clientes.listar())
  })
  api.get('/clientes/:id', (req, res) => {
    res.json(r.clientes.buscar(id(req)))
  })
  api.post('/clientes', exigir(Acao.GERENCIAR_CLIENTES), (req, res) => {
    res.status(201).json(sv.cadastros.criarCliente(u(req), s.validar(s.clienteSchema, req.body)))
  })
  api.put('/clientes/:id', exigir(Acao.GERENCIAR_CLIENTES), (req, res) => {
    res.json(sv.cadastros.atualizarCliente(u(req), id(req), s.validar(s.clienteAtualizarSchema, req.body)))
  })
  api.delete('/clientes/:id', exigir(Acao.GERENCIAR_CLIENTES), (req, res) => {
    sv.cadastros.removerCliente(u(req), id(req))
    res.status(204).end()
  })

  // ---------- Pedidos (F05, F08, F15, F16, F17) ----------
  api.get('/pedidos', (_req, res) => {
    res.json(sv.pedidos.listar())
  })
  api.get('/pedidos/:id', (req, res) => {
    res.json(sv.pedidos.detalhar(r.pedidos.buscar(id(req))))
  })
  api.post('/pedidos', exigir(Acao.GERENCIAR_PEDIDOS), (req, res) => {
    const p = sv.pedidos.criar(u(req), s.validar(s.pedidoCriarSchema, req.body))
    res.status(201).json(sv.pedidos.detalhar(p))
  })
  api.put('/pedidos/:id', exigir(Acao.GERENCIAR_PEDIDOS), (req, res) => {
    res.json(sv.pedidos.detalhar(sv.pedidos.atualizar(u(req), id(req), s.validar(s.pedidoAtualizarSchema, req.body))))
  })
  api.delete('/pedidos/:id', exigir(Acao.GERENCIAR_PEDIDOS), (req, res) => {
    sv.pedidos.remover(u(req), id(req))
    res.status(204).end()
  })
  api.post('/pedidos/:id/itens', exigir(Acao.GERENCIAR_PEDIDOS), (req, res) => {
    res.json(sv.pedidos.detalhar(sv.pedidos.adicionarItem(u(req), id(req), s.validar(s.itemSchema, req.body))))
  })
  api.delete('/pedidos/:id/itens/:itemId', exigir(Acao.GERENCIAR_PEDIDOS), (req, res) => {
    res.json(sv.pedidos.detalhar(sv.pedidos.removerItem(u(req), id(req), String(req.params.itemId))))
  })
  api.post('/pedidos/:id/gerar-trabalhos', exigir(Acao.GERAR_TRABALHOS), (req, res) => {
    const novos = sv.pedidos.gerarTrabalhos(u(req), id(req))
    res.status(201).json({ gerados: novos.length, trabalhos: novos })
  })
  api.post('/pedidos/:id/desconto', exigir(Acao.APLICAR_DESCONTO), (req, res) => {
    const { pct } = s.validar(s.descontoSchema, req.body)
    res.json(sv.pedidos.detalhar(sv.pedidos.aplicarDesconto(u(req), id(req), pct)))
  })
  api.post('/pedidos/:id/cancelar', exigir(Acao.GERENCIAR_PEDIDOS), (req, res) => {
    res.json(sv.pedidos.detalhar(sv.pedidos.cancelar(u(req), id(req))))
  })
  api.post('/pedidos/:id/entregar', exigir(Acao.ENTREGAR_PEDIDO), (req, res) => {
    res.json(sv.pedidos.detalhar(sv.pedidos.entregar(u(req), id(req))))
  })

  // ---------- Trabalhos (F09 a F14) ----------
  api.get('/trabalhos/fila', (req, res) => {
    res.json(sv.trabalhos.fila(u(req)))
  })
  api.get('/trabalhos/:id/opcoes', (req, res) => {
    res.json(sv.trabalhos.opcoes(u(req), id(req)))
  })
  api.post('/trabalhos/:id/iniciar', exigir(Acao.INICIAR_TRABALHO), (req, res) => {
    res.json(sv.trabalhos.iniciar(u(req), id(req), s.validar(s.iniciarSchema, req.body)))
  })
  api.post('/trabalhos/:id/concluir-impressao', exigir(Acao.CONCLUIR_TRABALHO), (req, res) => {
    res.json(sv.trabalhos.concluirImpressao(u(req), id(req)))
  })
  api.post('/trabalhos/:id/finalizar', exigir(Acao.CONCLUIR_TRABALHO), (req, res) => {
    res.json(sv.trabalhos.finalizar(u(req), id(req)))
  })
  api.post('/trabalhos/:id/falhar', exigir(Acao.REGISTRAR_FALHA), (req, res) => {
    res.json(sv.trabalhos.falhar(u(req), id(req), s.validar(s.falharSchema, req.body)))
  })
  api.post('/trabalhos/:id/reenfileirar', exigir(Acao.REGISTRAR_FALHA), (req, res) => {
    res.json(sv.trabalhos.reenfileirar(u(req), id(req)))
  })
  api.post('/trabalhos/:id/cancelar', exigir(Acao.CANCELAR_TRABALHO), (req, res) => {
    res.json(sv.trabalhos.cancelar(u(req), id(req)))
  })

  // ---------- Usuários (F06) ----------
  api.get('/usuarios', exigir(Acao.GERENCIAR_USUARIOS), (_req, res) => {
    res.json(r.usuarios.listar().map((x) => x.toPublico()))
  })
  api.get('/usuarios/:id', exigir(Acao.GERENCIAR_USUARIOS), (req, res) => {
    res.json(r.usuarios.buscar(id(req)).toPublico())
  })
  api.post('/usuarios', exigir(Acao.GERENCIAR_USUARIOS), (req, res) => {
    res.status(201).json(sv.cadastros.criarUsuario(u(req), s.validar(s.usuarioCriarSchema, req.body)).toPublico())
  })
  api.put('/usuarios/:id', exigir(Acao.GERENCIAR_USUARIOS), (req, res) => {
    res.json(sv.cadastros.atualizarUsuario(u(req), id(req), s.validar(s.usuarioAtualizarSchema, req.body)).toPublico())
  })
  api.delete('/usuarios/:id', exigir(Acao.GERENCIAR_USUARIOS), (req, res) => {
    sv.cadastros.removerUsuario(u(req), id(req))
    res.status(204).end()
  })

  // ---------- Relatórios (F20, F21) ----------
  api.get('/relatorios/consumo', exigir(Acao.VER_RELATORIOS), (req, res) => {
    res.json(sv.relatorios.consumo(u(req)))
  })
  api.get('/relatorios/falhas', exigir(Acao.VER_RELATORIOS), (req, res) => {
    res.json(sv.relatorios.falhas(u(req)))
  })
  api.get('/relatorios/estoque-baixo', exigir(Acao.VER_RELATORIOS), (_req, res) => {
    res.json(sv.relatorios.estoqueBaixo())
  })

  api.use((_req, res) => {
    res.status(404).json({ erro: { codigo: 'ROTA_NAO_ENCONTRADA', mensagem: 'Rota não encontrada' } })
  })
  return api
}

/** Middleware único que converte as exceções de domínio em JSON. */
export function tratarErros(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ErroDeDominio) {
    res.status(err.statusHttp).json({ erro: { codigo: err.codigo, tipo: err.name, mensagem: err.message } })
    return
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ erro: { codigo: 'JSON_INVALIDO', tipo: 'ValidacaoError', mensagem: 'Corpo da requisição não é um JSON válido' } })
    return
  }
  console.error(err)
  res.status(500).json({ erro: { codigo: 'ERRO_INTERNO', tipo: 'Error', mensagem: 'Erro inesperado no servidor' } })
}
