import { AdminCharacterStudioWorkspace } from "@/components/gorilai/AdminCharacterStudioWorkspace";

export default async function AdminCharacterStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const params = await searchParams;
  return <AdminCharacterStudioWorkspace requestedRoleId={params.role} />;
}
