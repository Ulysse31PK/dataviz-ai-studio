import { Header } from '@/components/layouts/header';
import { Sidebar } from '@/components/layouts/sidebar';
import { SocketInitializer } from '@/components/layouts/socket-initializer';
import { TenantBranding } from '@/components/layouts/tenant-branding';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-screen overflow-hidden">
      {/* Client-side initializers (invisible) */}
      <SocketInitializer />
      <TenantBranding />
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
