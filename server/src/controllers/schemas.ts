import { z } from 'zod'
import { Material, MotivoFalha, TipoManutencao, Turno, ValidacaoError } from '../domain/index.js'

/** Valida a entrada; erro de formato vira ValidacaoError antes de chegar ao domínio. */
export function validar<T>(schema: z.ZodType<T>, dados: unknown): T {
  const r = schema.safeParse(dados)
  if (!r.success) {
    const i = r.error.issues[0]
    const campo = i.path.join('.')
    throw new ValidacaoError(campo ? `${campo}: ${i.message}` : i.message, r.error.issues)
  }
  return r.data
}

const texto = z.string().trim().min(1, 'obrigatório')
const inteiro = (min = 0) => z.number().int('deve ser inteiro').min(min, `mínimo ${min}`)
const data = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'data inválida')
const volume = z.object({ x: z.number().positive(), y: z.number().positive(), z: z.number().positive() })

export const loginSchema = z.object({ email: z.string().trim(), senha: z.string() })

const impressoraBase = {
  nome: texto,
  modelo: z.string().trim().max(80).optional(),
  volume,
  tempMaxBico: inteiro(150),
  extrusoraDireta: z.boolean(),
  limiteHorasManutencao: inteiro(1),
  horasDesdeManutencao: z.number().min(0).optional(),
}
export const impressoraCriarSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('MONOCROMATICA'), ...impressoraBase, tempoTrocaManualMin: inteiro() }),
  z.object({ tipo: z.literal('MULTICOR'), ...impressoraBase, numeroSlots: inteiro(2), purgaPorTrocaG: inteiro() }),
])
export const impressoraAtualizarSchema = z.object({
  nome: texto.optional(),
  modelo: z.string().trim().max(80).optional(),
  volume: volume.optional(),
  tempMaxBico: inteiro(150).optional(),
  extrusoraDireta: z.boolean().optional(),
  limiteHorasManutencao: inteiro(1).optional(),
  tempoTrocaManualMin: inteiro().optional(),
  numeroSlots: inteiro(2).optional(),
  purgaPorTrocaG: inteiro().optional(),
  ativa: z.boolean().optional(),
})
export const manutencaoSchema = z.object({ tipo: z.enum(TipoManutencao), observacao: z.string().max(500).optional() })

const filamentoBase = {
  marca: texto,
  cor: texto,
  pesoRestanteG: inteiro(),
  custoKgCentavos: inteiro(),
  abertoEm: data.nullable().optional(),
  ultimaSecagem: data.nullable().optional(),
}
export const filamentoCriarSchema = z.discriminatedUnion('material', [
  z.object({ material: z.literal(Material.PLA), ...filamentoBase, diasMaxAberto: inteiro(1) }),
  z.object({ material: z.literal(Material.PETG), ...filamentoBase, horasValidadeSecagem: inteiro(1), tempBicoMin: inteiro(150) }),
  z.object({ material: z.literal(Material.TPU), ...filamentoBase, durezaShore: inteiro(1), fatorVelocidade: z.number().min(1) }),
])
export const filamentoAtualizarSchema = z.object({
  marca: texto.optional(),
  cor: texto.optional(),
  pesoRestanteG: inteiro().optional(),
  custoKgCentavos: inteiro().optional(),
  diasMaxAberto: inteiro(1).optional(),
  horasValidadeSecagem: inteiro(1).optional(),
  tempBicoMin: inteiro(150).optional(),
  durezaShore: inteiro(1).optional(),
  fatorVelocidade: z.number().min(1).optional(),
})

const gramasPorCor = z.array(z.object({ cor: texto, gramas: inteiro(1) })).min(1, 'informe ao menos uma cor')
export const pecaSchema = z.object({
  nome: texto,
  dimensoes: volume,
  tempoBaseMin: inteiro(1),
  materialExigido: z.enum(Material),
  gramasPorCor,
  trocasDeCor: inteiro().optional(),
  precoCentavos: inteiro(),
})
export const pecaAtualizarSchema = pecaSchema.partial()

export const clienteSchema = z.object({ nome: texto, contato: texto })
export const clienteAtualizarSchema = clienteSchema.partial()

const item = z.object({ pecaId: texto, quantidade: inteiro(1) })
export const pedidoCriarSchema = z.object({ clienteId: texto, prazo: data, itens: z.array(item).default([]) })
export const pedidoAtualizarSchema = z.object({ prazo: data.optional() })
export const itemSchema = item
export const descontoSchema = z.object({ pct: inteiro().max(100, 'máximo 100') })

const usuarioBase = { nome: texto, email: texto, senha: z.string().min(6, 'mínimo 6 caracteres'), ativo: z.boolean().optional() }
export const usuarioCriarSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('OPERADOR'), ...usuarioBase, turno: z.enum(Turno), impressorasAtribuidas: z.array(z.string()).default([]) }),
  z.object({ tipo: z.literal('ADMINISTRADOR'), ...usuarioBase, limiteDescontoPct: inteiro().max(100) }),
])
export const usuarioAtualizarSchema = z.object({
  nome: texto.optional(),
  email: texto.optional(),
  senha: z.string().min(6, 'mínimo 6 caracteres').optional(),
  ativo: z.boolean().optional(),
  turno: z.enum(Turno).optional(),
  impressorasAtribuidas: z.array(z.string()).optional(),
  limiteDescontoPct: inteiro().max(100).optional(),
})

export const iniciarSchema = z.object({
  impressoraId: texto,
  carreteis: z.array(z.object({ cor: texto, filamentoId: texto })).min(1, 'escolha os carretéis'),
})
export const falharSchema = z.object({ motivo: z.enum(MotivoFalha), progressoPct: inteiro().max(100, 'máximo 100') })
