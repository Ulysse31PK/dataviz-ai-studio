'use client';

import { useSession } from 'next-auth/react';
import type { Role } from '@/types/auth.types';

interface UsePermissionsReturn {
  roles: Role[];
  hasRole: (role: string) => boolean;
  hasAnyRole: (roles: string[]) => boolean;
  hasAllRoles: (roles: string[]) => boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

export function usePermissions(): UsePermissionsReturn {
  const { data: session } = useSession();
  const roles = (session?.user?.roles ?? []) as Role[];

  return {
    roles,
    hasRole: (role) => roles.includes(role),
    hasAnyRole: (r) => r.some((role) => roles.includes(role)),
    hasAllRoles: (r) => r.every((role) => roles.includes(role)),
    isAdmin: roles.includes('admin'),
    isSuperAdmin: roles.includes('super_admin'),
  };
}
