"use client";

import { LayoutDashboard, Settings, User } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "@/components/common/locale-switcher";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useUIStore } from "@/stores/ui.store";

const navItems = [
  { href: "/dashboard", icon: LayoutDashboard, key: "dashboard" as const },
  { href: "/profile", icon: User, key: "profile" as const },
  { href: "/settings", icon: Settings, key: "settings" as const },
];

export function Sidebar() {
  const t = useTranslations("navigation");
  const pathname = usePathname();
  const { sidebarOpen } = useUIStore();

  return (
    <aside
      className={cn(
        "flex flex-col bg-card border-r h-screen transition-all duration-200",
        sidebarOpen ? "w-60" : "w-16",
      )}
    >
      <div className="flex items-center px-4 border-b h-14">
        <div className="flex justify-center items-center bg-primary rounded-lg w-8 h-8 font-bold text-primary-foreground shrink-0">
          N
        </div>
        {sidebarOpen && (
          <span className="ml-2 font-semibold truncate">Entreprise</span>
        )}
      </div>

      <nav className="flex-1 space-y-1 p-2">
        {navItems.map(({ href, icon: Icon, key }) => {
          const isActive = pathname.includes(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md font-medium text-sm transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {sidebarOpen && <span>{t(key)}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="p-2 border-t">{sidebarOpen && <LocaleSwitcher />}</div>
    </aside>
  );
}
