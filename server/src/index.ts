import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { criarApp } from './app.js'

const aqui = dirname(fileURLToPath(import.meta.url))
const dataDir = resolve(process.env.DATA_DIR ?? './data')
// Em produção roda de dist/server, então o build do front fica em dist/web
const webDir = process.env.WEB_DIR ?? join(aqui, '..', 'web')
const porta = Number(process.env.PORT ?? 3000)

const { app } = criarApp({ dataDir, webDir })
app.listen(porta, () => {
  console.log(`Farm 3D no ar em http://localhost:${porta} (dados em ${dataDir})`)
})
