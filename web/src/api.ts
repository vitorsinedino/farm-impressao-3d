export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly tipo: string,
    mensagem: string,
  ) {
    super(mensagem)
  }
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE'

let aoExpirar: (() => void) | null = null
export function definirAoExpirar(fn: () => void) {
  aoExpirar = fn
}

export async function api<T = any>(caminho: string, metodo: Metodo = 'GET', corpo?: unknown): Promise<T> {
  const res = await fetch(`/api${caminho}`, {
    method: metodo,
    credentials: 'same-origin',
    headers: corpo !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  })
  if (res.status === 204) return undefined as T
  const dados = await res.json().catch(() => null)
  if (!res.ok) {
    const erro = dados?.erro
    if (res.status === 401 && !caminho.startsWith('/auth/login')) aoExpirar?.()
    throw new ApiError(res.status, erro?.tipo ?? 'Erro', erro?.mensagem ?? `Erro ${res.status}`)
  }
  return dados as T
}

export const get = <T = any>(c: string) => api<T>(c)
export const post = <T = any>(c: string, corpo: unknown = {}) => api<T>(c, 'POST', corpo)
export const put = <T = any>(c: string, corpo: unknown) => api<T>(c, 'PUT', corpo)
export const del = (c: string) => api(c, 'DELETE')
