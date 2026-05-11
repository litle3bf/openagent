import { createFileRoute } from "@tanstack/react-router";
import { FilesCard } from "@/components/dashboard/DashboardWorkspace";

export const Route = createFileRoute("/dashboard/files")({
  head: () => ({
    meta: [
      { title: "Files — OpenAgent" },
      { name: "description", content: "Manage your VPS files." },
    ],
  }),
  component: FilesPage,
});

function FilesPage() {
  return (
    <div className="h-full p-4 md:p-6">
      <div className="h-full max-w-[1400px] mx-auto">
        <FilesCard expanded />
      </div>
    </div>
  );
}
