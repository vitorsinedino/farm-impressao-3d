import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import cookieParser from 'cookie-parser'
import express from 'express'
import { Autenticacao, carregarSegredo } from './auth/index.js'
import { criarRotas, tratarErros } from './controllers/rotas.js'
import { criarRepositorios } from './repositories/index.js'
import { garantirAdminInicial, semearDemo } from './seed.js'
import { criarServicos } from './services/index.js'

export function criarApp(opcoes: { dataDir: string; webDir?: string }) {
  const repos = criarRepositorios(opcoes.dataDir)
  const servicos = criarServicos(repos)
  semearDemo(repos, servicos)
  garantirAdminInicial(repos)
  const liberadas = servicos.trabalhos.reconciliar()
  if (liberadas) console.warn(`[reconciliacao] ${liberadas} impressora(s) presa(s) em IMPRIMINDO liberada(s)`)

  const auth = new Autenticacao(repos, carregarSegredo(opcoes.dataDir))
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())

  app.get('/health', (_req, res) => {
    res.json({ ok: true, horario: new Date().toISOString() })
  })
  app.use('/api', criarRotas(repos, servicos, auth))

  const webDir = opcoes.webDir ? resolve(opcoes.webDir) : null
  if (webDir && existsSync(join(webDir, 'index.html'))) {
    app.use(express.static(webDir, { index: false, maxAge: '1h' }))
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(join(webDir, 'index.html'))
    })
  }

  app.use(tratarErros)
  return { app, repos, servicos }
}
