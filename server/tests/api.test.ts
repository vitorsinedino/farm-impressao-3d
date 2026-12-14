import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { criarApp } from '../src/app.js'
import { DEMO_ADMIN, DEMO_OPERADOR } from '../src/seed.js'

let dir: string
let app: Awaited<ReturnType<typeof criarApp>>['app']
let admin: ReturnType<typeof request.agent>
let operador: ReturnType<typeof request.agent>

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'farm3d-'))
  app = (await criarApp({ dataDir: dir })).app
  admin = request.agent(app)
  operador = request.agent(app)
  await admin.post('/api/auth/login').send({ email: DEMO_ADMIN.email, senha: DEMO_ADMIN.senha }).expect(200)
  await operador.post('/api/auth/login').send({ email: DEMO_OPERADOR.email, senha: DEMO_OPERADOR.senha }).expect(200)
})

afterAll(() => rmSync(dir, { recursive: true, force: true }))

const fila = async (agent = admin) => (await agent.get('/api/trabalhos/fila').expect(200)).body as any[]

describe('API', () => {
  it('exige login e recusa senha errada', async () => {
    await request(app).get('/api/painel').expect(401)
    const r = await request(app).post('/api/auth/login').send({ email: DEMO_ADMIN.email, senha: 'x' }).expect(401)
    expect(r.body.erro.tipo).toBe('CredenciaisInvalidasError')
  })

  it('RN13: fila vem ordenada pelo prazo do pedido', async () => {
    const f = (await fila()).filter((t) => !['CONCLUIDO', 'CANCELADO'].includes(t.status))
    const prazos = f.map((t) => t.prazo)
    expect(prazos).toEqual([...prazos].sort())
    expect(f.length).toBeGreaterThan(0)
  })

  it('PETG sem secagem devolve FilamentoUmidoError com a mensagem da regra', async () => {
    const t = (await fila()).find((x) => x.peca.nome === 'Engrenagem PETG' && x.status === 'NA_FILA')
    const op = (await admin.get(`/api/trabalhos/${t.id}/opcoes`).expect(200)).body
    const livre = op.impressoras.find((i: any) => !i.motivo)
    const petg = op.cores[0].carreteis.find((f: any) => f.material === 'PETG' && f.regra === 'FilamentoUmidoError')
    const corpo = { impressoraId: livre.id, carreteis: [{ cor: 'Cinza', filamentoId: petg.id }] }
    const r = await admin.post(`/api/trabalhos/${t.id}/iniciar`).send(corpo).expect(422)
    expect(r.body.erro.tipo).toBe('FilamentoUmidoError')
    await admin.post(`/api/filamentos/${petg.id}/secagem`).expect(200)
    await admin.post(`/api/trabalhos/${t.id}/iniciar`).send(corpo).expect(200)
  })

  it('RN14: operador não inicia em impressora não atribuída; RN05 impressora ocupada', async () => {
    const t = (await fila(operador)).find((x) => x.peca.nome === 'Polvo articulado' && x.status === 'NA_FILA')
    const op = (await operador.get(`/api/trabalhos/${t.id}/opcoes`).expect(200)).body
    const carreteis = op.cores.map((c: any) => ({ cor: c.cor, filamentoId: c.carreteis[0].id }))
    const naoMinha = op.impressoras.find((i: any) => !i.motivo && !i.atribuida)
    const r = await operador.post(`/api/trabalhos/${t.id}/iniciar`).send({ impressoraId: naoMinha.id, carreteis }).expect(403)
    expect(r.body.erro.tipo).toBe('AcessoNegadoError')
    const ocupada = op.impressoras.find((i: any) => i.atribuida && i.status === 'IMPRIMINDO')
    const r2 = await operador.post(`/api/trabalhos/${t.id}/iniciar`).send({ impressoraId: ocupada.id, carreteis }).expect(409)
    expect(r2.body.erro.tipo).toBe('ImpressoraIndisponivelError')
  })

  it('a frota real vem no seed', async () => {
    const imps = (await admin.get('/api/impressoras').expect(200)).body
    const por = (m: string) => imps.filter((i: any) => i.modelo.includes(m)).length
    expect([por('Kobra X'), por('A1 + AMS'), por('A1 mini'), por('Creator 5')]).toEqual([14, 5, 4, 2])
    const fil = (await admin.get('/api/filamentos').expect(200)).body
    expect(fil.filter((f: any) => f.material === 'PLA').length).toBe(56)
    expect(fil.filter((f: any) => f.material === 'PETG').length).toBe(110)
  })

  it('perfil: operador não acessa relatórios, usuários nem desconto', async () => {
    await operador.get('/api/relatorios/consumo').expect(403)
    await operador.get('/api/usuarios').expect(403)
    const pedidos = (await operador.get('/api/pedidos').expect(200)).body
    await operador.post(`/api/pedidos/${pedidos[0].id}/desconto`).send({ pct: 5 }).expect(403)
  })

  it('RN16: cliente com pedido ativo não pode ser removido', async () => {
    const pedidos = (await admin.get('/api/pedidos').expect(200)).body
    const ativo = pedidos.find((p: any) => p.status === 'ABERTO')
    const r = await admin.delete(`/api/clientes/${ativo.clienteId}`).expect(409)
    expect(r.body.erro.tipo).toBe('EntidadeEmUsoError')
  })

  it('validação de formato devolve 400 antes do domínio', async () => {
    const r = await admin.post('/api/clientes').send({ nome: '' }).expect(400)
    expect(r.body.erro.tipo).toBe('ValidacaoError')
  })

  it('ciclo completo pela API: concluir, finalizar e relatório de consumo', async () => {
    const t = (await fila()).find((x) => x.status === 'IMPRIMINDO')
    await admin.post(`/api/trabalhos/${t.id}/concluir-impressao`).expect(200)
    await admin.post(`/api/trabalhos/${t.id}/finalizar`).expect(200)
    const consumo = (await admin.get('/api/relatorios/consumo').expect(200)).body
    expect(consumo.some((c: any) => c.gramasProducao > 0)).toBe(true)
    const falhas = (await admin.get('/api/relatorios/falhas').expect(200)).body
    expect(falhas.porImpressora[0].quantidade).toBeGreaterThan(0)
  })

  it('usuário desativado perde o acesso mesmo com token válido (risco 4)', async () => {
    const usuarios = (await admin.get('/api/usuarios').expect(200)).body
    const op = usuarios.find((x: any) => x.tipo === 'OPERADOR')
    await admin.put(`/api/usuarios/${op.id}`).send({ ativo: false }).expect(200)
    await operador.get('/api/painel').expect(401)
    await admin.put(`/api/usuarios/${op.id}`).send({ ativo: true }).expect(200)
  })

  it('persistência: JSON corrompido é recuperado do backup (risco 3)', async () => {
    const arquivo = join(dir, 'pedidos.json')
    const antes = JSON.parse(readFileSync(arquivo, 'utf8')).length
    writeFileSync(arquivo, '[{"id": "corrompido"')
    const { repos } = await criarApp({ dataDir: dir })
    expect(repos.pedidos.listar().length).toBe(antes)
  })
})
