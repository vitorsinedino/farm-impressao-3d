# Roteiro da apresentação

Gestão de Farm de Impressão 3D · Vitor Sinedino · matrícula 20260040758

A ordem segue a pedida na atividade: **diagrama, sistema funcionando, situações de risco e código**. O tempo sugerido é de uns 18 minutos, mais as perguntas.

O professor avalia quatro coisas, e cada bloco abaixo diz qual delas está sendo mostrada:

| Critério de avaliação | Onde aparece no roteiro |
| --- | --- |
| Domínio dos conceitos de POO (classes, encapsulamento, herança, polimorfismo, composição, exceções) | Blocos 1 e 4 |
| Capacidade de explicar e justificar as decisões de modelagem e implementação | Todos os blocos, mais a seção "Perguntas prováveis" |
| Aplicação correta dos conteúdos da disciplina (requisitos 1.a a 1.l) | Bloco 2, com a regra de cada passo indicada |
| Clareza da apresentação | Ordem fixa, uma ideia por passo, frases sugeridas |

> **Lembrete:** se o sistema não estiver rodando na hora, a nota é zero. Deixe o site aberto e o plano B local pronto antes de começar (veja a preparação no fim).

---

## 1. Diagrama (3 min)

Abra `docs/uml.png` e depois `docs/estados.png`.

**O que mostrar**

1. **As 18 classes de domínio** e as **3 hierarquias**, todas com classe mãe abstrata:
   - `Usuario` com `Operador` e `Administrador`
   - `Impressora` com `ImpressoraMonocromatica` e `ImpressoraMulticor`
   - `Filamento` com `FilamentoPLA`, `FilamentoPETG` e `FilamentoTPU`
2. **Toda classe filha tem membros próprios** (observação 3 da atividade): por exemplo, `ImpressoraMulticor` tem `numeroSlots` e `purgaPorTrocaG`, e `FilamentoPETG` tem `horasValidadeSecagem` e `tempBicoMin`.
3. **As composições** (losango cheio): `Pedido ◆ ItemPedido` e `TrabalhoImpressao ◆ AlocacaoFilamento`. O item e a alocação só existem dentro do dono.
4. **As multiplicidades** principais: Cliente 1 → 0..\* Pedido; ItemPedido 1 → 0..\* TrabalhoImpressao; Operador 0..\* — 0..\* Impressora (atribuição).
5. **A visibilidade**: o sinal `-` marca o estado privado (status, peso, horas), que só muda pelos métodos da própria classe (requisito 1.a).
6. **O diagrama de estados** do `TrabalhoImpressao`: 6 estados e 9 transições. CONCLUIDO e CANCELADO são finais.

**Frase sugerida:** "Os enums, serviços, controllers e repositórios ficaram de fora da contagem, como pede a atividade. Sobram 18 classes de domínio, e as regras estão dentro delas, não nos serviços."

---

## 2. Sistema funcionando (9 min)

Entre em https://farm-impressao-3d-production.up.railway.app como **Administrador** (`admin@farm3d.dev` / `admin123`). Em cada passo, diga em voz alta a regra (RN) que está sendo mostrada.

### 2.1 Painel (1 min) · requisitos 2.b e 1.i

- Mostre as **25 impressoras** da frota real, com estado, progresso e cores carregadas.
- Mostre os **alertas**:
  - KX-03 a 91% das horas até a manutenção
  - KX-11 passou de 500 h e está bloqueada (**RN04**)
  - Pedido #1005 sinalizado para revisão porque um trabalho falhou 3 vezes (**RN10**)

### 2.2 Exceção de regra ao vivo: PETG sem secagem (1,5 min) · RN03, requisito 1.f

1. Abra **Fila de trabalhos**. Diga que a fila está ordenada pelo prazo do pedido (**RN13**).
2. No card **Engrenagem PETG** (Pedido #1003), clique em **Iniciar**.
3. Deixe o carretel **PETG Cinza** marcado como "Úmido" e clique em **Iniciar trabalho**.
4. Aparece o aviso vermelho com **`FilamentoUmidoError · HTTP 422`**.
   - **Frase:** "Quem lançou essa exceção foi `FilamentoPETG.validarUso()`. O controller só converteu em JSON."
5. Vá em **Filamentos**, filtre **PETG** e a cor **Cinza**, e clique em **Registrar secagem** em um carretel.
6. Volte, inicie de novo e agora o trabalho entra em **IMPRIMINDO**.

### 2.3 Polimorfismo das impressoras (1 min) · RN05, RN06, RN07

1. Na fila, clique em **Iniciar** no **Polvo articulado** (3 cores).
2. Abra **Bloqueadas para este trabalho** e leia os motivos:
   - As **A1 mini** (M-01 a M-04) são monocromáticas e a peça tem 3 cores (**RN06**, `ImpressoraMonocromatica.motivoRecusa()`)
   - **KX-11** tem manutenção pendente (**RN04**)
   - As impressoras ocupadas estão imprimindo outro trabalho (**RN05**)
3. Mostre o bloco de baixo: o **desperdício de purga** muda conforme a impressora escolhida. A Kobra X purga 6 g por troca, a A1 purga 8 g e a Creator 5 não purga, porque tem 4 cabeças (`calcularDesperdicio()` é polimórfico).
4. Clique em **Voltar** sem iniciar.

### 2.4 Ciclo de vida do trabalho (1,5 min) · RN01, RN08, RN09, RN11

1. Na fila, filtre **Imprimindo**. Escolha o **Organizador de gaveta** na KX-07 (Pedido #1002) e clique em **Concluir impressão**.
   - O diálogo mostra os gramas que vão ser debitados e as horas somadas na impressora.
2. O trabalho vai para **Pós-processamento**. Clique em **Aprovar e finalizar**: o item do pedido conta mais uma unidade (**RN11**).
3. Escolha outro trabalho **Imprimindo** e clique em **Registrar falha**, com o motivo "Descolou da mesa" e progresso de 40%.
   - Mostre que o filamento perdido é proporcional ao progresso (**RN09**).
4. O trabalho fica em **Falhou**. Clique em **Reenfileirar** e ele volta como **tentativa 2 de 3**.
5. **Frase:** "Cada estado só mostra as ações que a transição permite. Um salto fora do diagrama lança `TransicaoInvalidaError` (**RN08**)."

### 2.5 Pedido, desconto e cancelamento em cascata (1,5 min) · RN12, RN15, RN16

1. Abra **Pedidos** e escolha o **#1008** (Colégio Atlântico, Aberto).
2. Clique em **Aplicar desconto** e digite **20%**. Aparece **`DescontoNaoAutorizadoError`**, porque o limite da Ana Admin é 15% (**RN15**). Depois aplique **10%** e mostre o total recalculado em centavos.
3. Clique em **Gerar trabalhos** (F08) e mostre os trabalhos novos na fila.
4. Clique em **Cancelar pedido**. O diálogo explica a cascata, e ao confirmar os trabalhos na fila são cancelados juntos (**RN12**).
5. Em **Peças e clientes**, mostre que **Remover** fica desabilitado para cliente com pedido aberto. A API responderia `EntidadeEmUsoError` (**RN16**).

### 2.6 Manutenção (0,5 min) · RN04

1. Em **Impressoras**, clique em **Manutenção** na **KX-11**.
2. Clique em **Registrar e liberar impressora**. As horas zeram, o alerta some do painel e ela volta a aceitar trabalhos.

### 2.7 Perfis e autorização (1,5 min) · requisito 1.j, RN14

1. Em **Administração**, mostre os usuários, os 2 perfis e a **atribuição de impressoras** do Otávio (KX-01 a KX-07, A1 e M-01 a M-03).
2. Abra uma **janela anônima** e entre como **Operador** (`operador@farm3d.dev` / `operador123`):
   - O menu não tem **Administração**.
   - No **Painel**, só as impressoras atribuídas a ele mostram os botões de ação.
   - Em **Iniciar trabalho**, as impressoras de KX-08 em diante aparecem como "Não atribuída a você (RN14)".
   - Em **Pedidos**, **Aplicar desconto** fica desabilitado com a explicação.
3. **Frase:** "A autorização tem dois níveis. A rota barra pelo perfil e a entidade confere de novo com `podeExecutar()` e `podeOperar()`. Então, mesmo chamando a API direto, o operador recebe `AcessoNegadoError`."

### 2.8 Relatórios (0,5 min) · F20 e F21

Em **Administração**, mostre o **consumo e custo de material por pedido**, as **falhas por impressora** com o motivo mais comum e o **estoque baixo**.

---

## 3. Situações de risco (3 min)

Use a tabela do README. Para cada uma, fale na ordem **situação, problema, impacto, mitigação e classes**. Diga também quais estão implementadas.

1. **Dois operadores no mesmo carretel.** `iniciar()` confere o peso e só depois grava. Classes: `TrabalhoImpressao`, `AlocacaoFilamento` e `Filamento`. A mitigação proposta é um controle de versão no Filamento.
2. **Reinício durante uma publicação.** A impressora fica presa em IMPRIMINDO. **Implementado:** `TrabalhoService.reconciliar()` libera a impressora quando o sistema sobe.
3. **Queda no meio da escrita do JSON.** **Implementado:** `JsonRepositorio` grava num arquivo temporário e renomeia, guardando um `.bak` para recuperar.
4. **Operador desativado com sessão aberta.** **Implementado:** a sessão recarrega o usuário a cada requisição.
   - **Demonstração ao vivo (opcional, 30 s):** com o operador logado na janela anônima, desmarque **Ativo** do Otávio em **Administração**. No próximo clique do operador, ele volta para a tela de login.
5. **Falha não registrada deixa o peso errado.** **Implementado:** ajuste de inventário por pesagem, só para o Administrador (`Filamento.ajustarPeso`).

**Frase:** "Todas as situações apontam a classe do código envolvida, como no exemplo aceito da atividade, e não são genéricas do tipo 'usar lock'."

---

## 4. Código (3 min)

Abra os arquivos nesta ordem. Mostre um trecho curto de cada e diga a frase.

| Arquivo | O que mostrar | Frase |
| --- | --- | --- |
| `server/src/domain/TrabalhoImpressao.ts` | A constante `TRANSICOES_TRABALHO` e o método `iniciar()` | "A transição é um método da própria classe. `iniciar()` valida usuário, impressora, peça e cada carretel antes de mudar qualquer coisa." |
| `server/src/domain/Filamento.ts` | `validarUso()` nas 3 subclasses | "Polimorfismo com regra de negócio: o PLA olha os dias aberto, o PETG olha a secagem e o bico, e o TPU exige extrusora direta." |
| `server/src/domain/Impressora.ts` | `motivoRecusa()` e `calcularDesperdicio()`, e os getters dos campos privados | "Encapsulamento: o `status` é privado e só muda por `ocupar()`, `liberar()`, `desativar()` e `concluirManutencao()`." |
| `server/src/domain/Usuario.ts` | `podeExecutar()` no Operador e no Administrador | "O terceiro polimorfismo é o do perfil." |
| `server/src/domain/erros/index.ts` | `ErroDeDominio` com código e status HTTP | "Uma exceção por situação real, e um tratador único transforma todas em JSON." |
| `server/src/repositories/JsonRepositorio.ts` | `persistir()` e `carregar()`, e o `fromJSON` lendo o campo `tipo` | "Salva em arquivo e carrega ao iniciar. O campo `tipo` faz cada objeto voltar como a subclasse certa." |
| `server/src/services/TrabalhoService.ts` | O método `iniciar()` do serviço | "O serviço só busca, chama a entidade e salva. A regra não mora aqui." |
| Terminal | `npm test` | "40 testes cobrindo as 16 regras e cada transição de estado." |

---

## Perguntas prováveis e respostas curtas

- **Por que a regra fica na entidade e não no serviço?** Para o objeto garantir o próprio estado. Não existe caminho para deixar um trabalho em IMPRIMINDO sem passar pelas validações de `iniciar()`.
- **Por que classes abstratas?** `Usuario`, `Impressora` e `Filamento` não existem sozinhas. Os métodos abstratos (`validarUso`, `calcularDesperdicio`, `podeExecutar`) obrigam cada filha a definir a própria regra.
- **Como o polimorfismo sobrevive ao salvar em JSON?** Cada subclasse grava o campo `tipo`, e a fábrica `fromJSON()` recria a subclasse certa na carga.
- **Composição ou agregação?** `ItemPedido` e `AlocacaoFilamento` não fazem sentido fora do dono e são gravados dentro dele, por isso é composição. `Peca` e `Filamento` existem sozinhos, então são associações.
- **Por que dinheiro em centavos e filamento em gramas inteiras?** Para não acumular erro de ponto flutuante nos totais e nos débitos.
- **Como garante o encapsulamento?** Estado em campos privados com getters, atributos de cadastro `readonly`, listas devolvidas como cópia e mudança só por métodos com regra.
- **E se dois pedidos usarem o mesmo carretel?** É a situação de risco 1. Hoje o Node processa uma requisição por vez, e a reserva de filamento está na lista de regras não implementadas.
- **Por que arquivo JSON e não banco?** O requisito pedia arquivos, e assim o sistema roda com `npm install && npm start`, sem instalar nada. O repositório é uma interface, então dá para trocar por um banco sem mexer no domínio.
- **Validação de formato conta como regra?** Não. Formato é tratado pelo Zod e pelos construtores com `ValidacaoError`, e as 16 regras são de negócio (estado, compatibilidade, permissão, limites).

---

## Preparação antes de apresentar

1. **Ensaie localmente.** As ações da demonstração mudam os dados de verdade. No local dá para recomeçar quando quiser, apagando a pasta `data/` e rodando `npm start`. No site, cada ensaio deixa os dados alterados.
2. **Abas abertas:**
   - O site, logado como Administrador
   - Uma janela anônima na tela de login
   - `docs/uml.png` e `docs/estados.png`
   - O editor com os arquivos da seção 4
   - O README na seção de situações de risco
3. **Plano B:** deixe o projeto rodando em http://localhost:3000. Se a internet cair, a demonstração segue igual.
4. **Contas:**
   - Administrador: `admin@farm3d.dev` / `admin123` (limite de desconto 15%)
   - Operador: `operador@farm3d.dev` / `operador123`
5. **Se algo do roteiro já tiver sido feito no site** (um carretel já seco, o pedido #1008 já cancelado), use outro item do mesmo tipo: outro carretel PETG sem secagem ou outro pedido aberto.
