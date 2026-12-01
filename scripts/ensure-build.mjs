// Gera o build se ainda não existir, para que `npm install && npm start` funcione direto
import { existsSync } from 'node:fs'
import { execSync } from 'node:child_process'

if (!existsSync('dist/server/index.js') || !existsSync('dist/web/index.html')) {
  console.log('Build não encontrado, executando npm run build...')
  execSync('npm run build', { stdio: 'inherit' })
}
