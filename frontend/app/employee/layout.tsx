import { AuthGuard } from "@/components/AuthGuard";
import { PortalHeaderActions } from "@/components/PortalHeaderActions";
import { EmployeeSidebar } from "@/components/EmployeeSidebar";
import { PortalBannerStack } from "@/components/PortalBannerStack";
import { PresenceTracker } from "@/components/PresenceTracker";
import { PushSurfaces } from "@/components/PushSurfaces";
import { EMPLOYEE_ROUTES, RouteWarmup } from "@/components/RouteWarmup";
import { ActionToast } from "@/components/ActionToast";
import { ViewMemory } from "@/components/ViewMemory";
export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard role="employee">
      <RouteWarmup routes={EMPLOYEE_ROUTES} />
      <div className="flex min-h-screen flex-col lg:h-screen lg:overflow-hidden">
        <EmployeeSidebar />
        <div data-portal-scroll className="relative flex min-h-0 min-w-0 flex-1 flex-col lg:ml-64 lg:overflow-y-auto">
          <ViewMemory />
          <div className="sticky top-0 z-40 hidden h-16 shrink-0 items-center justify-end px-4 pt-[env(safe-area-inset-top)] lg:flex lg:px-12">
            <PortalHeaderActions chatHref="/employee/chat" notificationsHref="/employee/notifications" />
          </div>
          <PortalBannerStack profile tracking />
          <PresenceTracker />
          <PushSurfaces />
          <div className="pointer-events-none absolute inset-0 grid-lines opacity-30" />
          <main className="safe-bottom relative flex-1 overflow-x-hidden px-4 py-6 sm:px-5 sm:py-8 md:px-10 md:py-10 lg:px-12">{children}</main>
          <ActionToast />
        </div>
      </div>
    </AuthGuard>
  );
}
