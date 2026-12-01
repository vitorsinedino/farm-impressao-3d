import { join } from 'node:path'
import {
  Cliente,
  Filamento,
  Impressora,
  Manutencao,
  Peca,
  Pedido,
  RegistroFalha,
  TrabalhoImpressao,
  Usuario,
} from '../domain/index.js'
import { JsonRepositorio } from './JsonRepositorio.js'

export * from './JsonRepositorio.js'

export function criarRepositorios(dataDir: string) {
  const arq = (nome: string) => join(dataDir, `${nome}.json`)
  return {
    usuarios: new JsonRepositorio<Usuario>(arq('usuarios'), 'Usuário', Usuario.fromJSON),
    impressoras: new JsonRepositorio<Impressora>(arq('impressoras'), 'Impressora', Impressora.fromJSON),
    filamentos: new JsonRepositorio<Filamento>(arq('filamentos'), 'Filamento', Filamento.fromJSON),
    pecas: new JsonRepositorio<Peca>(arq('pecas'), 'Peça', Peca.fromJSON),
    clientes: new JsonRepositorio<Cliente>(arq('clientes'), 'Cliente', Cliente.fromJSON),
    pedidos: new JsonRepositorio<Pedido>(arq('pedidos'), 'Pedido', Pedido.fromJSON),
    trabalhos: new JsonRepositorio<TrabalhoImpressao>(arq('trabalhos'), 'Trabalho', TrabalhoImpressao.fromJSON),
    manutencoes: new JsonRepositorio<Manutencao>(arq('manutencoes'), 'Manutenção', Manutencao.fromJSON),
    falhas: new JsonRepositorio<RegistroFalha>(arq('falhas'), 'Registro de falha', RegistroFalha.fromJSON),
  }
}

export type Repositorios = ReturnType<typeof criarRepositorios>
