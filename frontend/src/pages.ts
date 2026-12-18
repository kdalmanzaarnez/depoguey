import { BarChart3, LayoutDashboard, Package, Settings, ShoppingCart, Users, type LucideIcon } from 'lucide-react'
import type { Role } from './auth'

export type Page = { path: string; label: string; roles: Role[]; section: string; icon: LucideIcon }

// Eén lijst voor menu én routes, zodat ze niet uit de pas lopen. Django controleert de rechten opnieuw.
export const PAGES: Page[] = [
  { path: '/', label: 'Dashboard', roles: ['employee', 'admin'], section: 'Overzicht', icon: LayoutDashboard },
  { path: '/products', label: 'Producten', roles: ['employee', 'admin'], section: 'Magazijn', icon: Package },
  { path: '/orders', label: 'Orders', roles: ['employee', 'admin'], section: 'Magazijn', icon: ShoppingCart },
  { path: '/customers', label: 'Klanten', roles: ['employee', 'admin'], section: 'Magazijn', icon: Users },
  { path: '/reports', label: 'Rapporten', roles: ['admin'], section: 'Beheer', icon: BarChart3 },
  { path: '/settings', label: 'Instellingen', roles: ['admin'], section: 'Beheer', icon: Settings },
]

/** Mag deze rol dit pad openen? Subpagina's zoals /orders/5 volgen hun hoofdpagina. */
export function canOpen(role: Role | null, path: string) {
  const page = PAGES.find((item) => path === item.path || path.startsWith(`${item.path}/`))
  return role !== null && page !== undefined && page.roles.includes(role)
}
