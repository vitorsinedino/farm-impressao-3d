import { randomUUID } from 'node:crypto'
import { ValidacaoError } from './erros/index.js'

export const novoId = (): string => randomUUID()

export interface Volume {
  x: number
  y: number
  z: number
}

export function exigir(condicao: unknown, mensagem: string): asserts condicao {
  if (!condicao) throw new ValidacaoError(mensagem)
}

export function exigirInteiro(valor: number, campo: string, minimo = 0): number {
  exigir(Number.isInteger(valor) && valor >= minimo, `${campo} deve ser um inteiro maior ou igual a ${minimo}`)
  return valor
}

export function exigirTexto(valor: string, campo: string): string {
  exigir(typeof valor === 'string' && valor.trim().length > 0, `${campo} é obrigatório`)
  return valor.trim()
}

export function exigirVolume(v: Volume, campo: string): Volume {
  exigir(v && v.x > 0 && v.y > 0 && v.z > 0, `${campo} deve ter x, y e z positivos`)
  return { x: v.x, y: v.y, z: v.z }
}

/** Próximo número curto de uma coleção (pedidos, trabalhos, carretéis). */
export function proximoNumero(lista: { numero: number }[], inicial = 1): number {
  return Math.max(inicial - 1, ...lista.map((x) => x.numero || 0)) + 1
}

export const MS_POR_HORA = 3_600_000
export const MS_POR_DIA = 24 * MS_POR_HORA

export function horasEntre(inicioIso: string, fim: Date): number {
  return (fim.getTime() - new Date(inicioIso).getTime()) / MS_POR_HORA
}
