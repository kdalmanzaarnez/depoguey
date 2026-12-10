import type { Role } from './auth'

// Eén lijst voor menu én routes, zodat ze niet uit de pas lopen. Django controleert de rechten opnieuw.
export const PAGES: { path: string; label: string; roles: Role[] }[] = [
  { path: '/', label: 'Dashboard', roles: ['employee', 'admin'] },
  { path: '/products', label: 'Producten', roles: ['employee', 'admin'] },
  { path: '/orders', label: 'Orders', roles: ['employee', 'admin'] },
  { path: '/customers', label: 'Klanten', roles: ['employee', 'admin'] },
  { path: '/reports', label: 'Rapporten', roles: ['admin'] },
  { path: '/settings', label: 'Instellingen', roles: ['admin'] },
]
