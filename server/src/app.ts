import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import cookieParser from 'cookie-parser'
import express from 'express'
import { Autenticacao, carregarSegredo } from './auth/index.js'
import { criarRotas, tratarErros } from './controllers/rotas.js'
import { criarRepositoriosJson, type Repositorios } from './repositories/index.js'
import { criarRepositoriosPg, ImportacaoFalhouError, type UnidadeDeTrabalho } from './repositories/pg/index.js'
import { garantirAdminInicial, semearDemo } from './seed.js'
import { criarServicos } from './services/index.js'

/**
 * Sem databaseUrl a persistência é em arquivos JSON (padrão). Com databaseUrl os repositórios
 * usam PostgreSQL, com cache em memória e uma transação por requisição.
 */
export async function criarApp(opcoes: { dataDir: string; webDir?: string; databaseUrl?: string }) {
  let repos: Repositorios
  let uow: UnidadeDeTrabalho | null = null
  let fechar = async () => {}
  if (opcoes.databaseUrl) {
    try {
      const banco = await criarRepositoriosPg(opcoes.databaseUrl, opcoes.dataDir)
      repos = banco.repos
      uow = banco.uow
      fechar = banco.fechar
      console.log('[pg] persistência em PostgreSQL')
    } catch (e) {
      if (!(e instanceof ImportacaoFalhouError)) throw e
      console.error(`[pg] ${e.message}; seguindo com os arquivos JSON`)
      repos = criarRepositoriosJson(opcoes.dataDir)
    }
  } else {
    repos = criarRepositoriosJson(opcoes.dataDir)
  }

  const servicos = criarServicos(repos)
  semearDemo(repos, servicos)
  garantirAdminInicial(repos)
  const liberadas = servicos.trabalhos.reconciliar()
  if (liberadas) console.warn(`[reconciliacao] ${liberadas} impressora(s) presa(s) em IMPRIMINDO liberada(s)`)
  await uow?.flush()

  const auth = new Autenticacao(repos, carregarSegredo(opcoes.dataDir))
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())

  app.get('/health', (_req, res) => {
    res.json({ ok: true, horario: new Date().toISOString() })
  })

  // As rotas respondem de forma síncrona. Com PostgreSQL, a resposta só sai depois do COMMIT
  // de tudo o que a requisição gravou; se a transação falhar, o cliente recebe 500.
  if (uow) {
    const unidade = uow
    app.use('/api', (_req, res, next) => {
      const enviar = res.end.bind(res) as (...args: any[]) => typeof res
      res.end = ((...args: any[]) => {
        if (!unidade.temPendencias()) return enviar(...args)
        unidade.flush().then(
          () => enviar(...args),
          (e: Error) => {
            console.error('[pg] transação desfeita:', e.message)
            const corpo = JSON.stringify({
              erro: { codigo: 'FALHA_DE_PERSISTENCIA', tipo: 'Error', mensagem: 'Não foi possível gravar os dados. Nada foi alterado, tente de novo.' },
            })
            res.status(500)
            res.removeHeader('ETag')
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.setHeader('Content-Length', Buffer.byteLength(corpo))
            enviar(corpo)
          },
        )
        return res
      }) as typeof res.end
      next()
    })
  }
  app.use('/api', criarRotas(repos, servicos, auth))

  const webDir = opcoes.webDir ? resolve(opcoes.webDir) : null
  if (webDir && existsSync(join(webDir, 'index.html'))) {
    app.use(express.static(webDir, { index: false, maxAge: '1h' }))
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(join(webDir, 'index.html'))
    })
  }

  app.use(tratarErros)
  return { app, repos, servicos, fechar }
}
