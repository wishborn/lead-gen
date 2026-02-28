import Sidebar from "@/components/Sidebar";
import EnrichmentInitializer from "@/components/EnrichmentInitializer";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-white dark:bg-zinc-950">
      <Sidebar />
      <main className="flex-1 overflow-auto">{children}</main>
      <EnrichmentInitializer />
    </div>
  );
}
