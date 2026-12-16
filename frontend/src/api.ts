// Django zet deze cookie via /api/auth/csrf/; elke schrijfactie stuurt hem terug als header.
function csrfToken() {
  return document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)?.[1] ?? ''
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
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
    // DRF geeft veldfouten als {veld: [melding]}; toon dan de eerste melding.
    const fieldError = Object.values(data).flat().find((value) => typeof value === 'string')
    throw new ApiError(response.status, data.detail ?? fieldError ?? 'Er ging iets mis.')
  }
  return response.status === 204 ? (undefined as T) : response.json()
}
