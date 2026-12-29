import type { Metadata } from "next";
import { loadStudioInitialData } from "../_lib/load-studio-initial-data";
import { StudioWorkbench } from "@/components/studio/studio-workbench";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ key: string[] }>;
}): Promise<Metadata> {
  const { key } = await params;
  const templateKey = key.map((seg) => decodeURIComponent(seg)).join("/");
  return {
    title: templateKey ? `${templateKey} — Email studio` : "Email studio",
  };
}

export default async function StudioTemplatePage({
  params,
}: {
  params: Promise<{ key: string[] }>;
}) {
  const { key } = await params;
  const templateKey = key
    .map((seg) => decodeURIComponent(seg).trim())
    .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..")
    .join("/")
    .replace(/\.(html|txt|email\.json)$/i, "");

  const initialData = await loadStudioInitialData(templateKey || undefined);
  return <StudioWorkbench initialData={initialData} />;
}
