'use client';

import { tenantService } from '@/services/tenant.service';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

/**
 * Invisible component that applies tenant branding (primary color)
 * as a CSS custom property on <html>.
 * Must be a Client Component to read session + query tenant.
 */
export function TenantBranding() {
  const { data: tenant } = useQuery({
    queryKey: ['tenant'],
    queryFn: tenantService.getMyTenant,
    staleTime: 5 * 60 * 1000, // 5 min
  });

  useEffect(() => {
    if (!tenant?.primaryColor) return;

    // Convert hex to HSL for Tailwind CSS variable compatibility
    const hex = tenant.primaryColor.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;

    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (delta !== 0) {
      s = delta / (1 - Math.abs(2 * l - 1));
      switch (max) {
        case r: h = ((g - b) / delta + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / delta + 2) / 6; break;
        case b: h = ((r - g) / delta + 4) / 6; break;
      }
    }

    const hsl = `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
    document.documentElement.style.setProperty('--primary', hsl);

    return () => {
      document.documentElement.style.removeProperty('--primary');
    };
  }, [tenant?.primaryColor]);

  return null;
}
