// Django zet deze cookie via /api/auth/csrf/; elke schrijfactie stuurt hem terug als header.
function csrfToken() {
  return document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)?.[1] ?? ''
}

export class ApiError extends Error {
  status: number
  fieldErrors: Record<string, string[]>

  constructor(status: number, message: string, fieldErrors: Record<string, string[]> = {}) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

function parseErrorResponse(data: unknown): { message: string; fieldErrors: Record<string, string[]> } {
  if (!data || typeof data !== 'object') {
    return { message: 'Er ging iets mis.', fieldErrors: {} }
  }
  const record = data as Record<string, unknown>
  const fieldErrors: Record<string, string[]> = {}
  for (const [key, value] of Object.entries(record)) {
    if (key === 'detail') continue
    if (Array.isArray(value)) {
      fieldErrors[key] = value.map(String)
    } else if (typeof value === 'string') {
      fieldErrors[key] = [value]
    }
  }
  const firstFieldError = Object.values(fieldErrors)[0]?.[0]
  const detail = typeof record.detail === 'string' ? record.detail : undefined
  return {
    message: detail ?? firstFieldError ?? 'Er ging iets mis.',
    fieldErrors,
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const method = options.method ?? 'GET'
  const response = await fetch(`/api${path}`, {
    method,
    signal: options.signal,
    headers: {
      'Content-Type': 'application/json',
      ...(method !== 'GET' && { 'X-CSRFToken': decodeURIComponent(csrfToken()) }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    const { message, fieldErrors } = parseErrorResponse(data)
    throw new ApiError(response.status, message, fieldErrors)
  }
  return response.status === 204 ? (undefined as T) : response.json()
}
