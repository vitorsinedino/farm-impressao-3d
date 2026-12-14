-- Esquema relacional do Farm 3D. Cada campo do toJSON() das entidades tem uma coluna.
-- Dinheiro em centavos, datas em TIMESTAMPTZ, enums em VARCHAR com CHECK.
-- As chaves estrangeiras são DEFERRABLE porque um caso de uso salva em ordem arbitrária
-- e tudo é conferido só no COMMIT. Referências entre agregados (ex.: tarefa -> impressora)
-- ficam sem FK porque o domínio permite excluir um cadastro que ainda aparece no histórico.

CREATE TABLE usuario (
  id UUID PRIMARY KEY,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('OPERADOR', 'ADMINISTRADOR')),
  nome VARCHAR(200) NOT NULL,
  email VARCHAR(200) NOT NULL UNIQUE,
  senha_hash VARCHAR(200) NOT NULL,
  ativo BOOLEAN NOT NULL,
  turno VARCHAR(10) CHECK (turno IN ('MANHA', 'TARDE', 'NOITE')),
  limite_desconto_pct DOUBLE PRECISION
);

CREATE TABLE operador_impressora (
  id_usuario UUID NOT NULL REFERENCES usuario (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  id_impressora UUID NOT NULL,
  posicao INTEGER NOT NULL,
  PRIMARY KEY (id_usuario, id_impressora)
);

CREATE TABLE impressora (
  id UUID PRIMARY KEY,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('MONOCROMATICA', 'MULTICOR')),
  nome VARCHAR(200) NOT NULL,
  modelo VARCHAR(200),
  volume_x_mm DOUBLE PRECISION NOT NULL,
  volume_y_mm DOUBLE PRECISION NOT NULL,
  volume_z_mm DOUBLE PRECISION NOT NULL,
  temp_max_bico DOUBLE PRECISION NOT NULL,
  extrusora_direta BOOLEAN NOT NULL,
  horas_desde_manutencao DOUBLE PRECISION NOT NULL,
  limite_horas_manutencao DOUBLE PRECISION NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('DISPONIVEL', 'IMPRIMINDO', 'EM_MANUTENCAO', 'DESATIVADA')),
  id_trabalho_atual UUID,
  tempo_troca_manual_min DOUBLE PRECISION,
  numero_slots INTEGER,
  purga_por_troca_g DOUBLE PRECISION
);

CREATE TABLE filamento (
  id UUID PRIMARY KEY,
  tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('PLA', 'PETG', 'TPU')),
  numero INTEGER NOT NULL,
  marca VARCHAR(200) NOT NULL,
  cor VARCHAR(100) NOT NULL,
  peso_restante_g DOUBLE PRECISION NOT NULL CHECK (peso_restante_g >= 0),
  custo_kg_centavos INTEGER NOT NULL,
  aberto_em TIMESTAMPTZ,
  ultima_secagem TIMESTAMPTZ,
  dias_max_aberto DOUBLE PRECISION,
  horas_validade_secagem DOUBLE PRECISION,
  temp_bico_min DOUBLE PRECISION,
  dureza_shore DOUBLE PRECISION,
  fator_velocidade DOUBLE PRECISION
);

CREATE TABLE produto (
  id UUID PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  dim_x_mm DOUBLE PRECISION NOT NULL,
  dim_y_mm DOUBLE PRECISION NOT NULL,
  dim_z_mm DOUBLE PRECISION NOT NULL,
  tempo_base_min DOUBLE PRECISION NOT NULL,
  material_exigido VARCHAR(10) NOT NULL CHECK (material_exigido IN ('PLA', 'PETG', 'TPU')),
  trocas_de_cor INTEGER NOT NULL,
  preco_centavos INTEGER NOT NULL
);

CREATE TABLE produto_cor (
  id_produto UUID NOT NULL REFERENCES produto (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  cor VARCHAR(100) NOT NULL,
  gramas DOUBLE PRECISION NOT NULL,
  posicao INTEGER NOT NULL,
  PRIMARY KEY (id_produto, cor)
);

CREATE TABLE cliente (
  id UUID PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  contato VARCHAR(300) NOT NULL
);

CREATE TABLE pedido (
  id UUID PRIMARY KEY,
  numero INTEGER NOT NULL UNIQUE,
  id_cliente UUID NOT NULL,
  prazo TIMESTAMPTZ,
  desconto_pct DOUBLE PRECISION NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('ABERTO', 'EM_PRODUCAO', 'PRONTO', 'ENTREGUE', 'CANCELADO')),
  criado_em TIMESTAMPTZ NOT NULL,
  precisa_revisao BOOLEAN NOT NULL,
  observacao_revisao TEXT
);

CREATE TABLE item_pedido (
  id UUID PRIMARY KEY,
  id_pedido UUID NOT NULL REFERENCES pedido (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  id_produto UUID NOT NULL,
  nome_peca VARCHAR(200) NOT NULL,
  quantidade INTEGER NOT NULL CHECK (quantidade > 0),
  concluidas INTEGER NOT NULL,
  preco_unitario_centavos INTEGER NOT NULL,
  posicao INTEGER NOT NULL
);

CREATE TABLE tarefa_impressao (
  id UUID PRIMARY KEY,
  numero INTEGER NOT NULL,
  id_pedido UUID NOT NULL,
  id_item_pedido UUID NOT NULL,
  id_produto UUID NOT NULL,
  id_impressora UUID,
  id_operador UUID,
  status VARCHAR(20) NOT NULL CHECK (status IN ('NA_FILA', 'IMPRIMINDO', 'POS_PROCESSAMENTO', 'CONCLUIDO', 'FALHOU', 'CANCELADO')),
  tentativa INTEGER NOT NULL,
  inicio TIMESTAMPTZ,
  fim TIMESTAMPTZ,
  tempo_estimado_min DOUBLE PRECISION,
  criado_em TIMESTAMPTZ NOT NULL
);

CREATE TABLE alocacao_filamento (
  id_tarefa UUID NOT NULL REFERENCES tarefa_impressao (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  id_filamento UUID NOT NULL,
  cor VARCHAR(100) NOT NULL,
  gramas_previstas DOUBLE PRECISION NOT NULL,
  gramas_consumidas DOUBLE PRECISION NOT NULL,
  custo_kg_centavos INTEGER NOT NULL,
  posicao INTEGER NOT NULL,
  PRIMARY KEY (id_tarefa, posicao)
);

CREATE TABLE manutencao (
  id UUID PRIMARY KEY,
  id_impressora UUID NOT NULL,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('PREVENTIVA', 'CORRETIVA')),
  data TIMESTAMPTZ NOT NULL,
  responsavel VARCHAR(200),
  horas_no_momento DOUBLE PRECISION,
  observacao TEXT,
  aplicada BOOLEAN NOT NULL
);

CREATE TABLE registro_falha (
  id UUID PRIMARY KEY,
  id_tarefa UUID NOT NULL,
  id_impressora UUID,
  id_pedido UUID NOT NULL,
  motivo VARCHAR(30) NOT NULL CHECK (motivo IN ('DESCOLOU_DA_MESA', 'ENTUPIMENTO', 'FALTA_DE_FILAMENTO', 'ESPAGUETE', 'QUEDA_DE_ENERGIA', 'REPROVADA_NA_INSPECAO', 'OUTRO')),
  progresso_pct DOUBLE PRECISION NOT NULL,
  tentativa INTEGER NOT NULL,
  data TIMESTAMPTZ NOT NULL,
  registrado_por VARCHAR(200)
);

CREATE TABLE registro_falha_perda (
  id_registro_falha UUID NOT NULL REFERENCES registro_falha (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  id_filamento UUID NOT NULL,
  gramas DOUBLE PRECISION NOT NULL,
  custo_centavos DOUBLE PRECISION NOT NULL,
  posicao INTEGER NOT NULL,
  PRIMARY KEY (id_registro_falha, posicao)
);

CREATE INDEX idx_pedido_cliente ON pedido (id_cliente);
CREATE INDEX idx_tarefa_pedido ON tarefa_impressao (id_pedido);
CREATE INDEX idx_tarefa_status ON tarefa_impressao (status);
