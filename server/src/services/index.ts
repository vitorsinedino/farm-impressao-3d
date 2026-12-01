import type { Repositorios } from '../repositories/index.js'
import { CadastroService } from './CadastroService.js'
import { PedidoService } from './PedidoService.js'
import { RelatorioService } from './RelatorioService.js'
import { TrabalhoService } from './TrabalhoService.js'

export function criarServicos(r: Repositorios) {
  return {
    cadastros: new CadastroService(r),
    pedidos: new PedidoService(r),
    trabalhos: new TrabalhoService(r),
    relatorios: new RelatorioService(r),
  }
}

export type Servicos = ReturnType<typeof criarServicos>
export { CadastroService, PedidoService, RelatorioService, TrabalhoService }
