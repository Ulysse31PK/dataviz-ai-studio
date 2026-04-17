const ADMIN_ROLES = ['admin', 'super_admin'];

/**
 * Vérifie si un utilisateur possède un rôle administrateur.
 * Source de vérité unique — utilisée par AuthService et UsersService.
 */
export function isAdmin(roles: string[]): boolean {
  return roles.some((r) => ADMIN_ROLES.includes(r));
}
