import { ChatWorkspace } from "@/components/gorilai/ChatWorkspace";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const params = await searchParams;
  return <ChatWorkspace requestedRoleId={params.role} />;
}
