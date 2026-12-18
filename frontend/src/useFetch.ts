import { useEffect, useState } from 'react'
import { api } from './api'

/** Haalt één keer gegevens op voor een overzicht (bijv. kerncijfers); null tot het antwoord binnen is. */
export function useFetch<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    api<T>(path, { signal: controller.signal }).then(setData, () => {
      // Kerncijfers zijn een extraatje: bij een fout blijft de rij gewoon weg.
    })
    return () => controller.abort()
  }, [path])
  return data
}
