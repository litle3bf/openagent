import { createFileRoute } from "@tanstack/react-router";
import { DashboardWorkspace } from "@/components/dashboard/DashboardWorkspace";

export const Route = createFileRoute("/dashboard/")({ component: DashboardHome });

function DashboardHome() {
  return (
    <div className="h-full p-3 md:p-4 lg:p-5">
      <DashboardWorkspace />
    </div>
  );
}
