import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { Topnav } from "./Topnav";
import { MobileBottomNav } from "./MobileBottomNav";
import { useAppStore } from "@/store";

interface AppLayoutProps { children: ReactNode }

export function AppLayout({ children }: AppLayoutProps) {
  const isSidebarCollapsed = useAppStore((s) => s.isSidebarCollapsed);

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden selection:bg-primary/30">
      {/* Sidebar — hidden on mobile, visible md+ */}
      <div className="hidden md:flex h-full">
        <Sidebar />
      </div>

      {/* Main content */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <Topnav />
        <main className="flex-1 overflow-y-auto overflow-x-hidden relative pb-16 md:pb-0">
          {/* Ambient radial gradient */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(var(--primary),0.04),transparent)] pointer-events-none -z-10" />
          <div className="p-3 md:p-5 lg:p-6 max-w-[1800px] mx-auto">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <MobileBottomNav />
    </div>
  );
}
