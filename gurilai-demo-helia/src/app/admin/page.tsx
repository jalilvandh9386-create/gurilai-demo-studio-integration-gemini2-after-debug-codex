import { AdminWorkspace } from "@/components/gorilai/AdminWorkspace";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const params = await searchParams;
  return <AdminWorkspace requestedRoleId={params.role} />;
}
