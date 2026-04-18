'use client';

import {
  LayoutDashboard,
  MessageSquare,
  Package,
  Users,
  ArrowDownUp,
  FileText,
  Settings,
  Building2,
  Activity,
  CreditCard,
  ChevronDown,
} from 'lucide-react';

import { Link } from '@/i18n/navigation';
import { LocaleSwitcher } from '@/components/common/locale-switcher';
import { Gate } from '@/components/common/gate';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';
import { useUIStore } from '@/stores/ui.store';
import { useState } from 'react';

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  children?: { href: string; label: string }[];
}

const mainNav: NavItem[] = [
  { href: '/dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { href: '/chat', label: 'Assistant IA', icon: MessageSquare },
  { href: '/products', label: 'Produits', icon: Package },
  { href: '/customers', label: 'Clients', icon: Users },
  { href: '/transactions', label: 'Transactions', icon: ArrowDownUp },
  { href: '/reports', label: 'Rapports', icon: FileText },
];

const settingsNav: NavItem[] = [
  {
    href: '/settings',
    label: 'Paramètres',
    icon: Settings,
    children: [
      { href: '/settings', label: 'Profil' },
      { href: '/settings/tenant', label: 'Organisation' },
      { href: '/settings/subscription', label: 'Abonnement' },
      { href: '/settings/sheets', label: 'Google Sheets' },
    ],
  },
];

const superNav: NavItem[] = [
  { href: '/super/tenants', label: 'Tenants', icon: Building2 },
  { href: '/super/subscriptions', label: 'Abonnements', icon: CreditCard },
  { href: '/super/usage', label: 'Consommation', icon: Activity },
];

function NavGroup({ item, sidebarOpen }: { item: NavItem; sidebarOpen: boolean }) {
  const pathname = usePathname();
  const isActive = pathname.includes(item.href);
  const [open, setOpen] = useState(isActive);
  const Icon = item.icon;

  if (!item.children) {
    return (
      <Link
        href={item.href}
        className={cn(
          'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
          isActive
            ? 'bg-primary text-primary-foreground'
            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {sidebarOpen && <span>{item.label}</span>}
      </Link>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
          isActive
            ? 'text-foreground'
            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {sidebarOpen && (
          <>
            <span className="flex-1 text-left">{item.label}</span>
            <ChevronDown className={cn('h-3 w-3 transition-transform', open && 'rotate-180')} />
          </>
        )}
      </button>
      {open && sidebarOpen && (
        <div className="ml-7 mt-1 space-y-1 border-l pl-3">
          {item.children.map((child) => {
            const childActive = pathname.endsWith(child.href);
            return (
              <Link
                key={child.href}
                href={child.href}
                className={cn(
                  'block rounded-md px-2 py-1.5 text-xs font-medium transition-colors',
                  childActive
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {child.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Sidebar() {
  const { sidebarOpen } = useUIStore();

  return (
    <aside
      className={cn(
        'flex h-screen flex-col border-r bg-card transition-all duration-200',
        sidebarOpen ? 'w-60' : 'w-16',
      )}
    >
      {/* Logo */}
      <div className="flex h-14 items-center border-b px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">
          D
        </div>
        {sidebarOpen && (
          <span className="ml-2 truncate font-semibold">DataViz Studio</span>
        )}
      </div>

      {/* Main nav */}
      <nav className="flex-1 space-y-1 overflow-y-auto p-2">
        {mainNav.map((item) => (
          <NavGroup key={item.href} item={item} sidebarOpen={sidebarOpen} />
        ))}

        {/* Settings */}
        <div className="pt-4">
          {sidebarOpen && (
            <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Compte
            </p>
          )}
          {settingsNav.map((item) => (
            <NavGroup key={item.href} item={item} sidebarOpen={sidebarOpen} />
          ))}
        </div>

        {/* Super-admin */}
        <Gate allow="SUPER_ADMIN">
          <div className="pt-4">
            {sidebarOpen && (
              <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Super Admin
              </p>
            )}
            {superNav.map((item) => (
              <NavGroup key={item.href} item={item} sidebarOpen={sidebarOpen} />
            ))}
          </div>
        </Gate>
      </nav>

      <div className="border-t p-2">{sidebarOpen && <LocaleSwitcher />}</div>
    </aside>
  );
}
