# Gestão de Farm de Impressão 3D

| Integrante | Matrícula |
| --- | --- |
| Vitor Sinedino | 20260040758 |

- Repositório: https://github.com/vitorsinedino/farm-impressao-3d
- Sistema no ar (Railway): https://farm-impressao-3d-production.up.railway.app
- Como rodar localmente: [passo a passo abaixo](#como-rodar-localmente-passo-a-passo)

Sistema para uma farm de impressão 3D controlar pedidos de clientes, a fila de trabalhos de impressão, as impressoras (com manutenção por horas de uso) e os carretéis de filamento (com regras de umidade e compatibilidade por material). As regras de negócio vivem dentro das entidades; as classes de serviço só buscam os objetos, chamam o método da entidade e salvam.

## Como rodar localmente (passo a passo)

O sistema roda com um único comando e não precisa de banco de dados: os dados ficam em arquivos JSON na pasta `data/`, criada sozinha na primeira execução.

### 1. Instalar o Node.js

Instale o **Node.js 20 ou mais novo** (versão LTS) em https://nodejs.org. Para conferir, abra o terminal (Prompt de Comando, PowerShell ou Terminal do macOS/Linux) e rode:

```bash
node -v
```

Deve aparecer `v20` ou maior.

### 2. Baixar o projeto

Use uma das duas opções:

- **Pelo zip:** descompacte `farm-impressao-3d.zip` e entre na pasta `farm-impressao-3d`.
- **Pelo GitHub:**

  ```bash
  git clone https://github.com/vitorsinedino/farm-impressao-3d.git
  cd farm-impressao-3d
  ```

### 3. Instalar e iniciar

Dentro da pasta do projeto:

```bash
npm install
npm start
```

Na primeira vez o `npm start` compila a interface e o servidor (leva alguns segundos) e depois mostra `Farm 3D no ar em http://localhost:3000`.

### 4. Abrir no navegador

Acesse **http://localhost:3000** e entre com um dos usuários de demonstração (os botões da tela de login preenchem os dados):

| Perfil | Login | Senha |
| --- | --- | --- |
| Administrador | admin@farm3d.dev | admin123 |
| Operador | operador@farm3d.dev | operador123 |

O Operador só age nas impressoras atribuídas a ele (KX-01 a KX-07, A1-01 a A1-05, M-01 a M-03), então use o Administrador para ver tudo.

### 5. Rodar os testes (opcional)

```bash
npm test
```

São 40 testes (Vitest) cobrindo as 16 regras de negócio, cada transição de estado e a API.

### Problemas comuns

- **Porta 3000 ocupada:** rode com outra porta, `PORT=3001 npm start` (no Windows PowerShell: `$env:PORT=3001; npm start`).
- **Recomeçar com os dados iniciais:** pare o servidor, apague a pasta `data/` e rode `npm start` de novo.
- **Erro de versão do Node:** confira o passo 1, versões abaixo da 20 não funcionam.

### Outros comandos

```bash
npm run dev        # API com recarga automática em :3000 e interface com Vite em :5173
npm run typecheck  # checagem de tipos do servidor e da interface
```

Variáveis de ambiente opcionais: `PORT` (3000), `DATA_DIR` (`./data`), `JWT_SECRET` (gerado e salvo em `DATA_DIR` se ausente), `ADMIN_EMAIL` + `ADMIN_PASSWORD` + `ADMIN_NOME` (cria um administrador inicial), `SEED_DEMO=false` (sobe só a frota e o estoque, sem pedidos de demonstração), `LIMITE_ESTOQUE_BAIXO_G` (250).

### Dados iniciais

- **Frota (25 impressoras):** 14 Anycubic Kobra X (KX-01 a KX-14, multicor 4 slots), 5 Bambu Lab A1 com AMS lite (A1-01 a A1-05, multicor 4 slots), 4 Bambu Lab A1 mini (M-01 a M-04, monocromática) e 2 Flashforge Creator 5 (C5-01 e C5-02, 4 cabeças, sem purga).
- **Estoque (166 carretéis de 1 kg):** 56 de PLA (verde, verde oliva, vermelho, vermelho bombeiro, prata, azul, amarelo, laranja, bege, dourado e marrom) e 110 de PETG (20 laranja, 20 amarelo, 10 verde, 20 branco, 10 preto, 10 cinza, 10 marrom e 10 caucasiano), com marca e custo por kg do histórico de compras. Carretel lacrado começa sem data de abertura e PETG começa sem secagem registrada, então precisa de secagem antes do primeiro uso (RN03).
- **Demonstração:** clientes, peças, pedidos e trabalhos em vários estados (imprimindo, em inspeção, falhou, cancelado na terceira falha), horas de uso perto do limite de manutenção em algumas máquinas, KX-10 e A1-05 em manutenção e M-04 desativada.

## Requisitos da atividade e onde estão no projeto

| Requisito (Atividade Unidade 03) | Como foi atendido | Onde ver |
| --- | --- | --- |
| 1. Mínimo de 10 classes | 18 classes de domínio, sem contar enums, serviços, controllers e repositórios | `server/src/domain/`, seção Classes |
| 1.a Encapsulamento de todas as entidades | Todo o estado das entidades é privado (`_status`, `_pesoRestanteG`, `_horasDesdeManutencao`...) e só é lido por getters; ele muda apenas por métodos que aplicam as regras (`iniciar()`, `debitar()`, `registrarHoras()`, `aplicarDesconto()`...). Atributos de cadastro são `readonly` e listas são devolvidas como cópia | `server/src/domain/*.ts`, sinal `-` no UML |
| 1.b Polimorfismo (mínimo 2) | 3 situações ligadas a regras: material, máquina e perfil | Seção Polimorfismo |
| 1.c Mínimo de 10 regras de negócio | 16 regras (RN01 a RN16), todas com teste automatizado | Seção Regras de negócio, `server/tests/regras.test.ts` |
| 1.d Regras identificadas e não implementadas | 8 regras listadas | Seção Regras identificadas e não implementadas |
| 1.e Operações entre várias classes | `TrabalhoImpressao.iniciar()` usa Usuario, Impressora, Peca, Pedido, Filamento e AlocacaoFilamento; `Pedido.cancelar()` cancela os trabalhos em cascata; `falhar()` gera um RegistroFalha e debita os carretéis | `server/src/domain/TrabalhoImpressao.ts`, `Pedido.ts` |
| 1.f.i Exceções personalizadas | 13 exceções filhas de `ErroDeDominio`, cada uma com código e status HTTP | `server/src/domain/erros/`, seção Exceções |
| 1.f.ii Validação de dados com exceções | Os construtores das entidades e os esquemas Zod lançam `ValidacaoError`, e a tela mostra a mensagem | `server/src/domain/util.ts`, `server/src/controllers/schemas.ts` |
| 1.g Diagrama de classes UML | Todas as 18 classes, relações, multiplicidades e visibilidade dos atributos | `docs/uml.png` (fonte `docs/uml.mmd`) |
| 1.h Salvar em arquivos e carregar ao iniciar | Cada coleção é gravada em `data/*.json` e carregada quando a aplicação sobe | `server/src/repositories/JsonRepositorio.ts` |
| 1.i Classe com estado dinâmico | `TrabalhoImpressao` com 6 estados e 9 transições, e salto fora do diagrama lança `TransicaoInvalidaError`. `Pedido` e `Impressora` também têm estados | Seção Estados do TrabalhoImpressao, `docs/estados.png` |
| 1.j Autenticação e autorização (2 perfis) | Login com senha (bcrypt) e sessão em cookie; perfis Administrador e Operador com permissões diferentes, conferidas na rota e na entidade | `server/src/auth/`, `server/src/domain/Usuario.ts` |
| 1.k 5 situações de risco | Situação, problema, impacto e mitigação, cada uma ligada a classes do código | Seção Situações de risco |
| 1.l Mínimo de 15 funcionalidades, 7 além do CRUD | 21 funcionalidades, 15 delas além do CRUD (F07 a F21) | Seção Funcionalidades e permissões |
| 2.a Sistema funcionando | No ar no Railway e rodando localmente com `npm install` e `npm start` | Links no topo deste arquivo |
| 2.b Interação com o usuário | Interface gráfica web com formulários, filtros e diálogos | Telas listadas na seção API |
| Obs. 1 Herança de classes próprias | As 3 hierarquias (Usuario, Impressora, Filamento) são do projeto; as exceções herdam de `Error`, mas não foram contadas | `server/src/domain/` |
| Obs. 3 Filhas com membros próprios | Toda classe filha tem atributos e comportamentos próprios | Tabela de classes |
| Obs. 4 Polimorfismo com regra de negócio | `validarUso()`, `aceita()`, `calcularDesperdicio()`, `estimarTempo()` e `podeExecutar()` decidem regras do negócio | Seção Polimorfismo |
| Obs. 5 Enums não contados | Os 8 enums ficam fora da contagem de 18 classes | `server/src/domain/enums.ts` |

## Arquitetura

Um único serviço: o Express com TypeScript serve a API em `/api` e a interface React já compilada como arquivos estáticos, então não há CORS e é uma publicação só.

| Camada | Escolha | Motivo |
| --- | --- | --- |
| Servidor | Node + TypeScript + Express 5 | Tipagem nas regras e erros assíncronos tratados pelo Express |
| Interface | React + Vite + Tailwind, servida pelo Express | Uma publicação só |
| Persistência | Arquivos JSON em `DATA_DIR` (Volume em `/data` no Railway) | Roda com `npm install && npm start`, sem banco |
| Autenticação | Token JWT em cookie httpOnly + senha com bcrypt | Suficiente para 2 perfis |
| Validação de entrada | Zod nos controllers | Erro de formato vira `ValidacaoError` antes do domínio |
| Testes | Vitest | Garante as regras antes da apresentação |
| UML | Mermaid em `docs/` + PNG exportado | Versionado junto com o código |

```
server/src/
  domain/          18 classes de domínio, enums e utilitários
  domain/erros/    exceções personalizadas (ErroDeDominio e 13 filhas)
  repositories/    Repositorio<T> e JsonRepositorio<T> (gravação atômica + backup)
  services/        casos de uso que envolvem várias classes
  controllers/     rotas HTTP, esquemas Zod e o tratador único de erros
  auth/            login, sessão e verificação de permissão nas rotas
  seed.ts          carga inicial: frota, estoque, administrador e demonstração
server/tests/      testes Vitest
web/src/           React (8 telas)
docs/              UML (classes e estados)
data/              arquivos JSON (fora do git)
```

Decisões de modelagem:

- **Regra dentro da entidade.** `trabalho.iniciar()` valida e muda o estado; o serviço só busca, chama e salva.
- **Encapsulamento.** O estado de cada entidade fica em campos privados com getters, e nenhuma classe de fora consegue alterar status, peso, horas ou itens sem passar pelo método que aplica a regra. Atributos de cadastro são `readonly`; para editar um cadastro o serviço recria a entidade pelo construtor, que valida tudo de novo.
- **Reidratação das subclasses.** Cada entidade tem `toJSON()` e `fromJSON()`. Subclasses gravam o campo `tipo`, então ao recarregar o arquivo cada objeto volta como `FilamentoPETG`, `ImpressoraMulticor`, `Operador` etc. e o polimorfismo continua funcionando.
- **Leituras isoladas.** O repositório guarda JSON e devolve uma instância nova a cada leitura. Se uma regra falha no meio de um caso de uso, nada fica alterado sem salvar.
- **Gravação atômica.** Escreve num `.tmp`, guarda a versão anterior como `.bak` e renomeia. Se o arquivo principal estiver corrompido, a carga usa o backup.
- **Inteiros.** Dinheiro em centavos e filamento em gramas inteiras.

## Diagrama UML

![Diagrama de classes](docs/uml.png)

Fonte Mermaid: [docs/uml.mmd](docs/uml.mmd). Relações e multiplicidades:

- Cliente 1 → 0..* Pedido
- Pedido 1 ◆ 1..* ItemPedido (composição)
- ItemPedido 0..* → 1 Peca
- ItemPedido 1 → 0..* TrabalhoImpressao
- TrabalhoImpressao 0..* → 1 Impressora
- TrabalhoImpressao 1 ◆ 1..* AlocacaoFilamento (composição)
- AlocacaoFilamento 0..* → 1 Filamento
- TrabalhoImpressao 1 → 0..* RegistroFalha
- Impressora 1 → 0..* Manutencao
- Operador 0..* — 0..* Impressora (atribuição)
- TrabalhoImpressao 0..* → 0..1 Operador

### Classes (18, com 3 hierarquias)

| Classe | Herda de | Comportamentos principais |
| --- | --- | --- |
| Usuario (abstrata) | | `autenticar(senha)`, `podeExecutar(acao)` abstrato |
| Operador | Usuario | `podeOperar(impressora)` só nas atribuídas |
| Administrador | Usuario | `autorizarDesconto(pct)` até o seu limite |
| Impressora (abstrata) | | `aceita(peca)`, `estimarTempo(peca)`, `calcularDesperdicio(peca)`, `registrarHoras(h)` |
| ImpressoraMonocromatica | Impressora | Aceita só peça de 1 cor; soma o tempo de troca manual |
| ImpressoraMulticor | Impressora | Aceita até N cores; desperdício = trocas de cor × purga |
| Filamento (abstrata) | | `validarUso(impressora)` abstrato, `fatorTempo()`, `debitar(g)`, `custo(g)`, `registrarSecagem()` |
| FilamentoPLA | Filamento | Bloqueia se aberto há mais dias que o limite sem secagem |
| FilamentoPETG | Filamento | Exige secagem válida e bico que alcance a temperatura |
| FilamentoTPU | Filamento | Exige extrusora direta e secagem recente; multiplica o tempo |
| Cliente | | `temPedidoAberto()` |
| Peca | | `cabeEm(volume)`, `totalGramas()`, `numeroCores()` |
| Pedido | | `adicionarItem()`, `aplicarDesconto()`, `total()`, `atualizarProgresso()`, `cancelar()`, `entregar()` |
| ItemPedido | | `registrarConclusao()`, `pendentes()` |
| TrabalhoImpressao | | `iniciar()`, `concluirImpressao()`, `finalizar()`, `falhar()`, `reenfileirar()`, `cancelar()` |
| AlocacaoFilamento | | `validar()`, `consumir(pct)` |
| Manutencao | | `aplicar()` zera as horas e libera a impressora |
| RegistroFalha | | `custoPerdido()` |

Enums (não contam como classe): `StatusTrabalho`, `StatusImpressora`, `StatusPedido`, `MotivoFalha`, `TipoManutencao`, `Turno`, `Material`, `Acao`.

### Polimorfismo ligado a regra de negócio

| Situação | Método polimórfico | O que muda em cada tipo |
| --- | --- | --- |
| Material | `Filamento.validarUso(impressora)` e `fatorTempo()` | PLA checa dias aberto; PETG checa secagem e temperatura do bico; TPU exige extrusora direta e alonga o tempo |
| Máquina | `Impressora.aceita(peca)`, `estimarTempo()` e `calcularDesperdicio()` | Monocromática recusa peça multicor e soma a troca manual; Multicor limita pelo número de slots e calcula a purga |
| Perfil | `Usuario.podeExecutar(acao)` e `podeOperar()` | Operador só age nas impressoras atribuídas; Administrador faz tudo e autoriza desconto até o seu limite |

### Estados do TrabalhoImpressao

![Estados do trabalho](docs/estados.png)

| Transição | Método | Condição |
| --- | --- | --- |
| NA_FILA → IMPRIMINDO | `iniciar(operador)` | Impressora disponível, filamento validado e suficiente, operador autorizado |
| IMPRIMINDO → POS_PROCESSAMENTO | `concluirImpressao()` | Debita filamento e soma horas na impressora |
| POS_PROCESSAMENTO → CONCLUIDO | `finalizar()` | Peça aprovada na inspeção; atualiza o item do pedido |
| IMPRIMINDO ou POS_PROCESSAMENTO → FALHOU | `falhar(motivo, progressoPct)` | Cria RegistroFalha e debita o filamento perdido |
| FALHOU → NA_FILA | `reenfileirar()` | Menos de 3 tentativas |
| FALHOU → CANCELADO | automático | Terceira falha |
| NA_FILA → CANCELADO | `cancelar(usuario)` | Operador ou Administrador |
| IMPRIMINDO → CANCELADO | `cancelar(usuario)` | Só Administrador |

Qualquer outro salto lança `TransicaoInvalidaError`. Pedido: ABERTO → EM_PRODUCAO → PRONTO → ENTREGUE, com CANCELADO possível antes de PRONTO. Impressora: DISPONIVEL, IMPRIMINDO, EM_MANUTENCAO, DESATIVADA.

## Regras de negócio implementadas (16)

| ID | Regra | Onde vive |
| --- | --- | --- |
| RN01 | Trabalho só inicia se cada carretel alocado tem gramas para a peça mais o desperdício da impressora | AlocacaoFilamento, Impressora |
| RN02 | Filamento precisa ser compatível com a impressora (temperatura do bico, extrusora direta) | Filamento e subclasses |
| RN03 | PETG e TPU exigem secagem dentro da validade; PLA bloqueia se aberto há tempo demais | Filamento e subclasses |
| RN04 | Impressora que atinge o limite de horas bloqueia novos trabalhos até registrar manutenção | Impressora, Manutencao |
| RN05 | Uma impressora executa um trabalho por vez | Impressora |
| RN06 | Peça multicor só roda em impressora multicor com slots suficientes | Impressora e subclasses |
| RN07 | Peça precisa caber no volume de impressão (pode ser girada) | Peca, Impressora |
| RN08 | Só transições de estado previstas são aceitas | TrabalhoImpressao, Pedido |
| RN09 | Falha debita o filamento proporcional ao progresso, gera RegistroFalha e permite reenfileirar | TrabalhoImpressao, RegistroFalha |
| RN10 | Na terceira falha o trabalho é cancelado e o pedido fica sinalizado para revisão | TrabalhoImpressao, Pedido |
| RN11 | Pedido vira EM_PRODUCAO no primeiro trabalho iniciado e PRONTO quando todos os itens concluem | Pedido, ItemPedido |
| RN12 | Cancelar pedido cancela em cascata os trabalhos; com trabalho imprimindo, só Administrador cancela | Pedido, TrabalhoImpressao |
| RN13 | A fila é ordenada pelo prazo do pedido | Pedido, TrabalhoService |
| RN14 | Operador só inicia trabalho em impressora atribuída a ele | Operador |
| RN15 | Desconto só por Administrador e até o limite dele; pedido em produção não aceita desconto nem novos itens | Administrador, Pedido |
| RN16 | Não remove impressora, filamento, peça, cliente ou pedido com trabalho ou pedido ativo vinculado | CadastroService, PedidoService |

### Regras identificadas e não implementadas

- Reserva de filamento para trabalhos na fila, evitando prometer o mesmo carretel duas vezes.
- Agrupar várias peças na mesma mesa de impressão.
- Custo de energia e depreciação da impressora no preço do pedido.
- Alocação automática da melhor impressora por prazo e ocupação.
- Aviso de pedido com prazo em risco.
- Retrabalho de peça devolvida pelo cliente depois de ENTREGUE.
- Leitura de umidade por sensor em vez de data de secagem.
- Compra automática quando o estoque de um material fica abaixo do mínimo.

## Exceções personalizadas

Todas herdam de `ErroDeDominio` (com `codigo` e `statusHttp`), e um tratador único de erros do Express converte cada uma em JSON `{ erro: { codigo, tipo, mensagem } }`. A interface mostra a mensagem e o nome da exceção num aviso na tela.

| Exceção | Quando | HTTP |
| --- | --- | --- |
| ValidacaoError | Dado de entrada inválido (Zod ou construtor da entidade) | 400 |
| CredenciaisInvalidasError | Login errado, sessão expirada ou usuário inativo | 401 |
| AcessoNegadoError | Perfil sem permissão para a ação | 403 |
| EntidadeNaoEncontradaError | ID inexistente | 404 |
| TransicaoInvalidaError | Salto de estado não previsto | 409 |
| ImpressoraIndisponivelError | Impressora ocupada ou desativada | 409 |
| ManutencaoPendenteError | Limite de horas atingido | 409 |
| EntidadeEmUsoError | Remoção de algo com vínculo ativo | 409 |
| FilamentoInsuficienteError | Carretel sem gramas para o trabalho | 422 |
| MaterialIncompativelError | Filamento não roda naquela impressora | 422 |
| FilamentoUmidoError | Secagem vencida ou carretel aberto há tempo demais | 422 |
| PecaIncompativelError | Peça não cabe ou tem cores demais para a impressora | 422 |
| LimiteTentativasError | Reenfileirar depois da terceira falha | 422 |
| DescontoNaoAutorizadoError | Desconto acima do limite ou em pedido já em produção | 422 |

## Funcionalidades e permissões (21)

| # | Funcionalidade | Tipo | Quem pode |
| --- | --- | --- | --- |
| F01 | CRUD de impressoras | CRUD | Administrador |
| F02 | CRUD de filamentos (carretéis) | CRUD | Administrador cria, edita e remove; Operador consulta |
| F03 | CRUD de peças do catálogo | CRUD | Administrador |
| F04 | CRUD de clientes | CRUD | Ambos |
| F05 | CRUD de pedidos e seus itens | CRUD | Ambos |
| F06 | CRUD de usuários e atribuição de impressoras | CRUD | Administrador |
| F07 | Login e logout | Regra | Ambos |
| F08 | Gerar trabalhos de impressão a partir de um pedido | Regra | Ambos |
| F09 | Fila priorizada por prazo, com impressoras compatíveis para cada trabalho | Regra | Ambos |
| F10 | Iniciar trabalho (escolhe impressora e carretéis) | Regra | Operador nas suas impressoras; Administrador em todas |
| F11 | Concluir impressão e enviar para pós-processamento | Regra | Ambos |
| F12 | Finalizar trabalho após inspeção | Regra | Ambos |
| F13 | Registrar falha e reenfileirar | Regra | Ambos |
| F14 | Cancelar trabalho | Regra | Na fila: ambos; imprimindo: Administrador |
| F15 | Cancelar pedido em cascata | Regra | Idem F14 |
| F16 | Aplicar desconto no pedido | Regra | Administrador |
| F17 | Marcar pedido como entregue | Regra | Ambos |
| F18 | Registrar manutenção e liberar a impressora | Regra | Administrador |
| F19 | Registrar secagem de filamento | Regra | Ambos |
| F20 | Relatório de consumo e custo de material por pedido | Regra | Administrador |
| F21 | Relatório de falhas por impressora e alerta de estoque baixo | Regra | Administrador |

A autorização acontece em dois níveis: a verificação `exigir(acao)` barra a rota pelo perfil, e a entidade confere de novo com `usuario.podeExecutar(acao)` e `podeOperar(impressora)`.

## API

| Rota | Função |
| --- | --- |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Sessão (F07) |
| `/api/impressoras`, `/api/filamentos`, `/api/pecas`, `/api/clientes`, `/api/pedidos`, `/api/usuarios` | CRUD (GET, POST, PUT, DELETE) |
| `POST /api/pedidos/:id/itens`, `DELETE /api/pedidos/:id/itens/:itemId` | Itens do pedido (F05) |
| `POST /api/pedidos/:id/gerar-trabalhos` | F08 |
| `POST /api/pedidos/:id/desconto` | F16 |
| `POST /api/pedidos/:id/cancelar` | F15 |
| `POST /api/pedidos/:id/entregar` | F17 |
| `GET /api/trabalhos/fila` | F09 |
| `POST /api/trabalhos/:id/iniciar` | F10 |
| `POST /api/trabalhos/:id/concluir-impressao` | F11 |
| `POST /api/trabalhos/:id/finalizar` | F12 |
| `POST /api/trabalhos/:id/falhar` e `/reenfileirar` | F13 |
| `POST /api/trabalhos/:id/cancelar` | F14 |
| `POST /api/impressoras/:id/manutencoes`, `GET /api/impressoras/:id/manutencoes` | F18 |
| `POST /api/filamentos/:id/secagem` | F19 |
| `GET /api/relatorios/consumo`, `/falhas`, `/estoque-baixo` | F20 e F21 |
| `GET /api/painel`, `GET /health` | Painel e checagem de saúde |

Telas: Login, Painel, Fila de trabalhos, Pedidos (lista e detalhe), Impressoras, Filamentos, Peças e clientes, Administração (usuários, atribuição e relatórios).

## Situações de risco

| # | Situação | Problema | Impacto | Mitigação | Classes |
| --- | --- | --- | --- | --- | --- |
| 1 | Dois operadores iniciam, ao mesmo tempo, trabalhos que usam o mesmo carretel com 300 g restantes | `iniciar()` confere o peso e só depois grava; as duas requisições passam na conferência | Dois trabalhos de 200 g rodam e um acaba sem filamento no meio da impressão | Hoje o caso de uso é síncrono num único processo Node, então as requisições são serializadas; com mais de uma instância, um campo `versao` no Filamento faz a segunda gravação ser recusada com `FilamentoInsuficienteError` (e a reserva de filamento da lista de não implementadas resolve de vez) | TrabalhoImpressao, AlocacaoFilamento, Filamento |
| 2 | O Railway reinicia o serviço durante uma publicação enquanto um trabalho está sendo concluído | O trabalho foi salvo como POS_PROCESSAMENTO, mas a impressora ainda está gravada como IMPRIMINDO | Impressora fica presa e nenhum trabalho novo inicia nela | **Implementado:** reconciliação na carga, impressora IMPRIMINDO sem trabalho imprimindo volta para DISPONIVEL (`TrabalhoService.reconciliar()`) | Impressora, TrabalhoImpressao |
| 3 | O processo cai no meio da escrita de `pedidos.json` | O arquivo fica truncado e o `fromJSON` falha ao subir | A aplicação não inicia e todos os pedidos ficam inacessíveis | **Implementado:** gravação em arquivo temporário com rename e cópia `.bak` da versão anterior, usada se o principal estiver corrompido (`JsonRepositorio`, testado em `api.test.ts`) | Pedido, ItemPedido |
| 4 | Um operador é desativado pelo administrador, mas continua com o token de sessão válido | A autorização confia só no token e não consulta o usuário | Ex-operador ainda inicia e cancela trabalhos | **Implementado:** a verificação de sessão recarrega o usuário e checa `ativo` a cada requisição, e o token vale 8 h (testado em `api.test.ts`) | Usuario, Operador |
| 5 | Uma impressão falha e o operador só troca o carretel, sem registrar a falha | O peso no sistema fica maior que o peso real | Trabalhos futuros são aceitos com filamento que não existe e falham | **Implementado:** ajuste de inventário por pesagem no cadastro do filamento, restrito ao Administrador (`Filamento.ajustarPeso` via `PUT /api/filamentos/:id`) | Filamento, RegistroFalha |

## Publicação no Railway

O serviço usa um volume montado em `/data` (sem ele o Railway apaga os arquivos JSON a cada publicação).

```bash
railway init
railway add --service farm-impressao-3d
railway volume add --mount-path /data
railway variables --set DATA_DIR=/data --set NODE_ENV=production --set JWT_SECRET=<segredo> \
  --set ADMIN_EMAIL=<email> --set ADMIN_PASSWORD=<senha> --set ADMIN_NOME="<nome>" \n  --set RAILPACK_START_CMD="node dist/server/index.js"
railway up
railway domain
```

O Railway roda `npm install` e `npm run build`, e inicia o servidor direto com `node dist/server/index.js` (variável `RAILPACK_START_CMD` e `railway.json`). Sem o `npm` no meio, o sinal SIGTERM que o Railway manda ao trocar de versão chega ao servidor, que encerra limpo; com o `npm start` a versão antiga aparecia como "crashed". Plano B na apresentação: rodar local com `npm install && npm start`.

## Roteiro da apresentação

1. **Diagrama:** mostrar `docs/uml.png` (3 hierarquias, composições e multiplicidades) e `docs/estados.png`.
2. **Sistema funcionando** (login como Administrador):
   - Painel: as 25 impressoras com foto, estado e progresso, alertas de manutenção (KX-11 passou de 500 h e está bloqueada, KX-03 a 91% do limite) e o pedido sinalizado para revisão depois da terceira falha.
   - Fila: ordenada por prazo. Iniciar a Engrenagem PETG com um carretel PETG Cinza, que nunca foi seco, e mostrar o `FilamentoUmidoError`. Ir em Filamentos, registrar a secagem e iniciar de novo.
   - Na tela Iniciar trabalho, mostrar as impressoras bloqueadas e o motivo de cada uma (A1 mini não aceita peça multicor, RN06; KX-11 com manutenção pendente, RN04).
   - Concluir impressão, registrar falha a 40% e reenfileirar; mostrar o filamento debitado e o relatório de falhas.
   - Entrar como Operador e tentar iniciar numa impressora fora das atribuídas (KX-08 em diante): `AcessoNegadoError`.
   - Como Administrador, desconto acima de 15%: `DescontoNaoAutorizadoError`. Cancelar um pedido em cascata.
   - Administração: atribuição de impressoras por operador e relatório de consumo e margem por pedido.
3. **Situações de risco:** tabela acima.
4. **Código:** `TrabalhoImpressao.iniciar()`, `Filamento.validarUso()` nas 3 subclasses, `JsonRepositorio` e os testes (`npm test`).

## Lista de verificação da entrega

- [x] README com nome, matrícula e link do repositório
- [x] Instruções para rodar localmente
- [x] Regras de negócio não implementadas
- [x] 5 situações de risco
- [x] Diagrama UML com todas as classes, relações e multiplicidades
- [x] Usuários de demonstração (um Administrador e um Operador) e dados iniciais
- [x] Sistema no ar no Railway e plano B rodando local
- [ ] Código-fonte zipado e enviado no SIGAA
- [ ] Nome registrado na planilha do professor
