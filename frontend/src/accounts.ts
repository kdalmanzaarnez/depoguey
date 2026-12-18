import type { Role, User } from './auth'

export type Account = User & { is_active: boolean }

export const ROLE_LABELS: Record<Role, string> = { employee: 'Medewerker', admin: 'Admin' }
