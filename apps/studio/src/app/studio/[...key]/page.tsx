import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadStudioInitialData } from "../_lib/load-studio-initial-data";
import { StudioWorkbench } from "@/components/studio/studio-workbench";
import { parseSafeTemplateKey } from "@/lib/local-templates";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ key: string[] }>;
}): Promise<Metadata> {
  const { key } = await params;
  const templateKey = parseSafeTemplateKey(key);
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
  const templateKey = parseSafeTemplateKey(key);
  if (!templateKey) {
    notFound();
  }

  const initialData = await loadStudioInitialData(templateKey);
  return <StudioWorkbench initialData={initialData} />;
}
