'use client';

import { usePermissions } from '@/hooks/use-permissions';

/**
 * Gate — Protection RBAC côté client uniquement.
 *
 * IMPORTANT : Ce composant masque l'UI uniquement.
 * Il ne remplace PAS les vérifications de sécurité côté serveur.
 * Toute route ou ressource sensible doit être protégée par @Roles()
 * dans le contrôleur NestJS correspondant.
 */
interface GateProps {
  /** Single role required */
  allow?: string;
  /** Any of these roles required */
  allowAny?: string[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function Gate({
  allow,
  allowAny,
  fallback = null,
  children,
}: GateProps) {
  const { hasRole, hasAnyRole } = usePermissions();

  let hasAccess = false;

  if (allow) {
    hasAccess = hasRole(allow);
  } else if (allowAny && allowAny.length > 0) {
    hasAccess = hasAnyRole(allowAny);
  } else {
    hasAccess = true;
  }

  if (!hasAccess) return <>{fallback}</>;

  return <>{children}</>;
}
