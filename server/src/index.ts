import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { criarApp } from './app.js'

const aqui = dirname(fileURLToPath(import.meta.url))
const dataDir = resolve(process.env.DATA_DIR ?? './data')
// Em produção roda de dist/server, então o build do front fica em dist/web
const webDir = process.env.WEB_DIR ?? join(aqui, '..', 'web')
const porta = Number(process.env.PORT ?? 3000)

const { app, fechar } = await criarApp({ dataDir, webDir, databaseUrl: process.env.DATABASE_URL })
const servidor = app.listen(porta, () => {
  console.log(`Farm 3D no ar em http://localhost:${porta} (dados em ${dataDir})`)
})

/**
 * Desligamento limpo: o Railway manda SIGTERM ao trocar de versão. Sem isso o processo
 * morria pelo sinal e a plataforma registrava a versão antiga como "crashed".
 * As gravações em arquivo são síncronas; com PostgreSQL, espera o flush pendente e fecha o pool.
 */
function desligar(sinal: string) {
  console.log(`[servidor] ${sinal} recebido, encerrando`)
  servidor.close(() => {
    fechar()
      .catch((e) => console.error('[servidor] erro ao fechar o banco:', e))
      .finally(() => process.exit(0))
  })
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on('SIGTERM', () => desligar('SIGTERM'))
process.on('SIGINT', () => desligar('SIGINT'))
