import type { Metadata } from "next";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata: Metadata = {
  title: "Overview",
};

export default function HomePage() {
  return <DashboardClient />;
}
