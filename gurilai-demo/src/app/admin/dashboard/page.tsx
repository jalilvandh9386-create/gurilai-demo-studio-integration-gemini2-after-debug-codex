import type { Metadata } from "next";
import { AdminDashboardWorkspace } from "@/components/gorilai/AdminDashboardWorkspace";

export const metadata: Metadata = {
  title: "پنل مدیریت جامع | گوریلای",
};

export default function AdminDashboardPage() {
  return <AdminDashboardWorkspace />;
}
