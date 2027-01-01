import type { Metadata } from "next";
import { AssistantDiscovery } from "@/components/gorilai/AssistantDiscovery";

export const metadata: Metadata = { title: "انتخاب دستیار هوشمند" };

export default function AssistantsPage() {
  return <AssistantDiscovery />;
}
