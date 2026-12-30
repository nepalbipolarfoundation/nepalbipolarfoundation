// ============================================================
// roles.ts — Who is allowed to administer the foundation.
//
// A user's roles live in the users table as a JSON array.
//   SUPER_ADMIN  — approves member applications, manages users
//   ADMIN        — manages users
//   'admin'      kept so an account made before roles were
//                named this way still works
// ============================================================

export const SUPER_ADMIN = 'SUPER_ADMIN'
export const ADMIN = 'ADMIN'

const rolesOf = (user: unknown): string[] => {
  const roles = (user as { roles?: unknown } | null | undefined)?.roles
  return Array.isArray(roles) ? roles.map(String) : []
}

export const isSuperAdmin = (user: unknown): boolean => rolesOf(user).includes(SUPER_ADMIN)

export const isAdmin = (user: unknown): boolean => {
  const roles = rolesOf(user)
  return roles.includes(SUPER_ADMIN) || roles.includes(ADMIN) || roles.includes('admin')
}
