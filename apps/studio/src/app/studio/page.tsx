import type { Metadata } from "next";
import { loadStudioInitialData } from "./_lib/load-studio-initial-data";
import { StudioWorkbench } from "@/components/studio/studio-workbench";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Email studio",
  description:
    "Design, preview, and publish React Email templates with AI and Liquid personalization.",
};

export default async function StudioPage() {
  const initialData = await loadStudioInitialData();
  return <StudioWorkbench initialData={initialData} />;
}
